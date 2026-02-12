import fs from 'fs'
import path from 'path'
import os from 'os'
import axios from 'axios'
import tar from 'tar'
import { promisify } from 'util'
import { execFile as execFileCallback } from 'child_process'
import { Version, Arch, Platform, Path, Url } from './types'

const execFile = promisify(execFileCallback)
const VERSION_INPUT_PATTERN = /^v?\d+\.\d+\.\d+$/

// Default paths
export const NVMX_HOME = process.env.NVMX_HOME || path.join(os.homedir(), '.nvmx')
export const VERSIONS_DIR = path.join(NVMX_HOME, 'versions')
export const CACHE_DIR = path.join(NVMX_HOME, 'cache')

// Ensure directories exist
export const ensureDirectories = (): void => {
  ;[NVMX_HOME, VERSIONS_DIR, CACHE_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
  })
}

// Get system architecture
export const getArch = (): Arch => {
  const arch = os.arch()
  switch (arch) {
    case 'x64':
      return 'x64'
    case 'arm64':
      return 'arm64'
    default:
      throw new Error(`Unsupported architecture: ${arch}`)
  }
}

// Get system platform
export const getPlatform = (): Platform => {
  const platform = os.platform()
  switch (platform) {
    case 'darwin':
      return 'darwin'
    case 'linux':
      return 'linux'
    default:
      throw new Error(`Unsupported platform: ${platform}`)
  }
}

// Normalize version string (add 'v' prefix if missing)
export const normalizeVersion = (version: string): Version => {
  const normalizedInput = version.trim()

  if (!VERSION_INPUT_PATTERN.test(normalizedInput)) {
    throw new Error(
      `Invalid version format: ${version}. Use a full numeric Node.js version like 20.10.0 or v20.10.0.`,
    )
  }

  return normalizedInput.startsWith('v')
    ? (normalizedInput as Version)
    : (`v${normalizedInput}` as Version)
}

type DownloadOptions = {
  timeout?: number
  proxy?: { protocol: string; host: string; port: number }
}

// Download a file
export const downloadFile = async (
  url: Url,
  destination: Path,
  options: DownloadOptions = {},
): Promise<void> => {
  const response = await axios({
    method: 'GET',
    url,
    responseType: 'stream',
    timeout: options.timeout,
    proxy: options.proxy,
  })

  const writer = fs.createWriteStream(destination)
  const responseStream = response.data as NodeJS.ReadableStream

  return new Promise((resolve, reject) => {
    let settled = false
    const cleanupDestination = (): void => {
      if (fs.existsSync(destination)) {
        fs.rmSync(destination, { force: true })
      }
    }

    const fail = (error: unknown): void => {
      if (settled) {
        return
      }
      settled = true

      responseStream.off('error', fail)
      writer.off('finish', finish)
      writer.once('close', cleanupDestination)
      writer.destroy()
      cleanupDestination()

      reject(error instanceof Error ? error : new Error(String(error)))
    }

    const finish = (): void => {
      if (settled) {
        return
      }
      settled = true

      responseStream.off('error', fail)
      writer.off('error', fail)
      writer.off('finish', finish)
      writer.off('close', cleanupDestination)
      resolve()
    }

    responseStream.on('error', fail)
    writer.on('error', fail)
    writer.on('finish', finish)
    responseStream.pipe(writer)
  })
}

// Extract a tarball
export const extractTarball = async (tarballPath: Path, destination: Path): Promise<void> => {
  await tar.extract({
    file: tarballPath,
    cwd: destination,
  })
}

// Get currently active Node.js version
export const getCurrentVersion = async (): Promise<Version | null> => {
  try {
    const { stdout } = await execFile('node', ['--version'])
    return stdout.trim() as Version
  } catch (error) {
    return null
  }
}

// Find .nvmxrc or .node-version file in current or parent directories
export const findVersionFile = (startDir: Path = process.cwd() as Path): Path | null => {
  let currentDir = startDir

  while (true) {
    const nvmxrcPath = path.join(currentDir, '.nvmxrc')
    const nodeVersionPath = path.join(currentDir, '.node-version')

    if (fs.existsSync(nvmxrcPath)) {
      return nvmxrcPath as Path
    }

    if (fs.existsSync(nodeVersionPath)) {
      return nodeVersionPath as Path
    }

    const parentDir = path.dirname(currentDir)
    if (parentDir === currentDir) {
      break
    }
    currentDir = parentDir
  }

  return null
}

// Read version from .nvmxrc or .node-version file
export const readVersionFile = (filePath: Path): string | null => {
  try {
    const lines = fs
      .readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .map(line => line.trim())
      .map(line => line.replace(/\s+#.*$/, '').trim())

    const versionOrAlias = lines.find(line => line.length > 0 && !line.startsWith('#'))
    return versionOrAlias || null
  } catch (error) {
    return null
  }
}

// Execute a shell script
export const executeShellScript = async (
  scriptPath: Path,
  args: string[] = [],
): Promise<string> => {
  const { stdout, stderr } = await execFile(scriptPath, args)

  if (stderr) {
    console.warn('Shell script stderr:', stderr)
  }

  return stdout.trim()
}
