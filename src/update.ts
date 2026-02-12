import fs from 'fs'
import os from 'os'
import path from 'path'
import axios from 'axios'
import semver from 'semver'
import { promisify } from 'util'
import { execFile as execFileCallback } from 'child_process'
import { NVMX_HOME } from './utils'
import { version as CURRENT_VERSION } from '../package.json'

const execFile = promisify(execFileCallback)

// GitHub repository information
const REPO_OWNER = 'kaushiksamanta'
const REPO_NAME = 'nvmx'
const GITHUB_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`
const UPDATE_CACHE_PATH = path.join(NVMX_HOME, 'update-cache.json')
const UPDATE_CHECK_TTL_MS = 12 * 60 * 60 * 1000
const UPDATE_REQUEST_TIMEOUT_MS = 5000

type UpdateCheckCache = {
  latestVersion: string
  checkedAt: number
}

const normalizeVersion = (version: string): string => {
  return version.startsWith('v') ? version : `v${version}`
}

const isValidVersion = (version: string): boolean => {
  return semver.valid(version.replace(/^v/, '')) !== null
}

const readUpdateCache = (): UpdateCheckCache | null => {
  try {
    if (!fs.existsSync(UPDATE_CACHE_PATH)) {
      return null
    }

    const rawCache = fs.readFileSync(UPDATE_CACHE_PATH, 'utf8')
    const parsedCache = JSON.parse(rawCache) as Partial<UpdateCheckCache>

    if (
      typeof parsedCache.latestVersion !== 'string' ||
      typeof parsedCache.checkedAt !== 'number' ||
      !isValidVersion(parsedCache.latestVersion)
    ) {
      return null
    }

    return {
      latestVersion: normalizeVersion(parsedCache.latestVersion),
      checkedAt: parsedCache.checkedAt,
    }
  } catch {
    return null
  }
}

const writeUpdateCache = (latestVersion: string): void => {
  if (!fs.existsSync(NVMX_HOME)) {
    fs.mkdirSync(NVMX_HOME, { recursive: true })
  }

  const cache: UpdateCheckCache = {
    latestVersion: normalizeVersion(latestVersion),
    checkedAt: Date.now(),
  }

  fs.writeFileSync(UPDATE_CACHE_PATH, JSON.stringify(cache, null, 2))
}

const compareVersions = (latestVersion: string): boolean => {
  return semver.gt(latestVersion.replace(/^v/, ''), CURRENT_VERSION.replace(/^v/, ''))
}

/**
 * Check if a new version is available
 */
export const checkForUpdates = async (
  options: { force?: boolean; quiet?: boolean } = {},
): Promise<{ hasUpdate: boolean; latestVersion: string }> => {
  const { force = false, quiet = true } = options

  try {
    const cachedResult = readUpdateCache()
    if (!force && cachedResult && Date.now() - cachedResult.checkedAt < UPDATE_CHECK_TTL_MS) {
      return {
        hasUpdate: compareVersions(cachedResult.latestVersion),
        latestVersion: cachedResult.latestVersion,
      }
    }

    // Fetch latest release from GitHub API
    const response = await axios.get(`${GITHUB_API_URL}/releases/latest`, {
      timeout: UPDATE_REQUEST_TIMEOUT_MS,
      headers: { Accept: 'application/vnd.github+json' },
    })
    const latestVersion = normalizeVersion(String(response.data.tag_name || ''))
    if (!isValidVersion(latestVersion)) {
      throw new Error(`Invalid release tag: ${response.data.tag_name}`)
    }

    // Compare versions
    const hasUpdate = compareVersions(latestVersion)
    writeUpdateCache(latestVersion)

    return { hasUpdate, latestVersion }
  } catch {
    const fallbackCache = readUpdateCache()
    if (fallbackCache) {
      return {
        hasUpdate: compareVersions(fallbackCache.latestVersion),
        latestVersion: fallbackCache.latestVersion,
      }
    }

    if (!quiet) {
      console.error('Unable to check for updates right now.')
    }
    return { hasUpdate: false, latestVersion: normalizeVersion(CURRENT_VERSION) }
  }
}

/**
 * Update nvmx to the latest version
 */
export const updateNvmx = async (): Promise<{ success: boolean; message: string }> => {
  let tempDir: string | null = null

  try {
    // Check if we have an update
    const { hasUpdate, latestVersion } = await checkForUpdates({ force: true, quiet: false })

    if (!hasUpdate) {
      return {
        success: true,
        message: `nvmx is already at the latest version (${normalizeVersion(CURRENT_VERSION)})`,
      }
    }

    // Download the install script
    console.log(`Updating nvmx to ${latestVersion}...`)
    const installScriptUrl = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${latestVersion}/scripts/install.sh`
    const response = await axios.get(installScriptUrl, { timeout: UPDATE_REQUEST_TIMEOUT_MS })

    // Save the install script to a temporary file
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-update-'))
    const tempScriptPath = path.join(tempDir, 'update.sh')
    fs.writeFileSync(tempScriptPath, response.data)
    fs.chmodSync(tempScriptPath, 0o755) // Make executable

    // Execute the install script
    console.log('Executing update script...')
    await execFile(tempScriptPath, ['--update'], {
      env: {
        ...process.env,
        NVMX_VERSION: latestVersion.replace(/^v/, ''),
      },
    })

    return {
      success: true,
      message: `nvmx has been updated to ${latestVersion}`,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    console.error('Error updating nvmx:', errorMessage)
    return {
      success: false,
      message: `Failed to update nvmx: ${errorMessage}`,
    }
  } finally {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  }
}

/**
 * Check for updates and notify if available
 */
export const notifyUpdates = async (): Promise<void> => {
  try {
    const { hasUpdate, latestVersion } = await checkForUpdates({ quiet: true })

    if (hasUpdate) {
      console.log(`\nA new version of nvmx is available: ${latestVersion}`)
      console.log('Run "nvmx update" to update to the latest version\n')
    }
  } catch (error) {
    // Silently fail - we don't want to interrupt normal operation
  }
}
