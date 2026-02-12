import fs from 'fs'
import os from 'os'
import path from 'path'
import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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
})
