import fs from 'fs'
import os from 'os'
import path from 'path'
import axios from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('axios')

let tempHome: string

beforeEach(() => {
  tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-update-test-'))
  process.env.NVMX_HOME = tempHome
  vi.resetModules()
  vi.clearAllMocks()
})

afterEach(() => {
  fs.rmSync(tempHome, { recursive: true, force: true })
  delete process.env.NVMX_HOME
})

describe('update', () => {
  it('uses cached result when cache is fresh', async () => {
    const cachePath = path.join(tempHome, 'update-cache.json')
    fs.mkdirSync(tempHome, { recursive: true })
    fs.writeFileSync(
      cachePath,
      JSON.stringify({ latestVersion: 'v9.9.9', checkedAt: Date.now() }, null, 2),
    )

    const update = await import('../src/update')
    const result = await update.checkForUpdates()

    expect(result.latestVersion).toBe('v9.9.9')
    expect(result.hasUpdate).toBe(true)
    expect(axios.get).not.toHaveBeenCalled()
  })

  it('fetches latest release and writes cache when forced', async () => {
    vi.mocked(axios.get).mockResolvedValue({
      data: { tag_name: 'v0.2.0' },
    } as never)

    const update = await import('../src/update')
    const result = await update.checkForUpdates({ force: true })
    const cachePath = path.join(tempHome, 'update-cache.json')
    const savedCache = JSON.parse(fs.readFileSync(cachePath, 'utf8'))

    expect(result.latestVersion).toBe('v0.2.0')
    expect(savedCache.latestVersion).toBe('v0.2.0')
    expect(axios.get).toHaveBeenCalledWith(
      'https://api.github.com/repos/kaushiksamanta/nvmx/releases/latest',
      expect.objectContaining({ timeout: 5000 }),
    )
  })

  it('fails quietly with a fallback when update check fails', async () => {
    vi.mocked(axios.get).mockRejectedValue(new Error('network down'))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const update = await import('../src/update')
    const result = await update.checkForUpdates({ force: true, quiet: false })

    expect(result.hasUpdate).toBe(false)
    expect(result.latestVersion).toBe('v0.1.0')
    expect(errorSpy).toHaveBeenCalledWith('Unable to check for updates right now.')
  })

  it('notifies when an update is available', async () => {
    vi.mocked(axios.get).mockResolvedValue({
      data: { tag_name: 'v0.2.0' },
    } as never)
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

    const update = await import('../src/update')
    await update.notifyUpdates()

    expect(logSpy).toHaveBeenCalledWith('\nA new version of nvmx is available: v0.2.0')
  })
})
