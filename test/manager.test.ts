import fs from 'fs'
import os from 'os'
import path from 'path'
import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Path, Url } from '../src/types'

vi.mock('axios')

let tempHome: string

beforeEach(() => {
  tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-manager-test-'))
  process.env.NVMX_HOME = tempHome
  vi.resetModules()
  vi.clearAllMocks()
})

afterEach(() => {
  fs.rmSync(tempHome, { recursive: true, force: true })
  delete process.env.NVMX_HOME
})

describe('manager', () => {
  it('detects installed versions from filesystem', async () => {
    const manager = await import('../src/manager')

    const installed = path.join(tempHome, 'versions', 'v20.10.0', 'bin')
    fs.mkdirSync(installed, { recursive: true })
    fs.writeFileSync(path.join(installed, 'node'), '')

    expect(manager.isVersionInstalled('20.10.0')).toBe(true)
    expect(manager.isVersionInstalled('v18.19.0')).toBe(false)
  })

  it('lists installed versions in descending semver order', async () => {
    const manager = await import('../src/manager')
    const versions = ['v18.19.0', 'v20.10.0', 'v16.20.2']

    versions.forEach(version => {
      const installPath = path.join(tempHome, 'versions', version, 'bin')
      fs.mkdirSync(installPath, { recursive: true })
      fs.writeFileSync(path.join(installPath, 'node'), '')
    })

    expect(manager.getInstalledVersions()).toEqual(['v20.10.0', 'v18.19.0', 'v16.20.2'])
  })

  it('ignores non-semver directory names when listing installed versions', async () => {
    const manager = await import('../src/manager')

    const validDir = path.join(tempHome, 'versions', 'v20.10.0', 'bin')
    const invalidDir = path.join(tempHome, 'versions', 'latest', 'bin')
    fs.mkdirSync(validDir, { recursive: true })
    fs.mkdirSync(invalidDir, { recursive: true })
    fs.writeFileSync(path.join(validDir, 'node'), '')
    fs.writeFileSync(path.join(invalidDir, 'node'), '')

    expect(manager.getInstalledVersions()).toEqual(['v20.10.0'])
  })

  it('uses cached remote versions without network call when cache is valid', async () => {
    const config = await import('../src/config')
    const manager = await import('../src/manager')

    config.setRemoteVersionsCache(['v22.2.0', 'v20.15.1'])
    vi.mocked(axios.get).mockRejectedValue(new Error('network should not be called'))

    const versions = await manager.getRemoteVersions()

    expect(versions).toEqual(['v22.2.0', 'v20.15.1'])
    expect(axios.get).not.toHaveBeenCalled()
  })

  it('selects latest LTS version from release index', async () => {
    const manager = await import('../src/manager')

    vi.mocked(axios.get).mockResolvedValue({
      data: [
        { version: 'v22.4.0', lts: false },
        { version: 'v20.15.1', lts: 'Iron' },
      ],
    } as never)

    const latestLts = await manager.getLatestLTSVersion()

    expect(latestLts).toBe('v20.15.1')
  })

  it('returns cached latest LTS without network call when cache is valid', async () => {
    const config = await import('../src/config')
    const manager = await import('../src/manager')

    config.setRemoteVersionsCache(['v22.4.0', 'v20.15.1'], { mode: 'set', value: 'v20.15.1' })
    vi.mocked(axios.get).mockRejectedValue(new Error('network should not be called'))

    const latestLts = await manager.getLatestLTSVersion()

    expect(latestLts).toBe('v20.15.1')
    expect(axios.get).not.toHaveBeenCalled()
  })

  it('cleans up partial install artifacts when extraction fails', async () => {
    const manager = await import('../src/manager')
    const utils = await import('../src/utils')

    const version = 'v18.17.1'
    const arch = utils.getArch()
    const platform = utils.getPlatform()
    const tarballPath = path.join(tempHome, 'cache', `node-v18.17.1-${platform}-${arch}.tar.gz`)
    const versionDir = path.join(tempHome, 'versions', version)

    vi.spyOn(utils, 'downloadFile').mockImplementation(async (_url: Url, destination: Path) => {
      fs.mkdirSync(path.dirname(destination), { recursive: true })
      fs.writeFileSync(destination, 'fake tarball')
    })
    vi.spyOn(utils, 'extractTarball').mockRejectedValue(new Error('extract failed'))

    await expect(manager.installVersion(version)).rejects.toThrow('Failed to install Node.js')

    expect(fs.existsSync(tarballPath)).toBe(false)
    expect(fs.existsSync(versionDir)).toBe(false)
  })
})
