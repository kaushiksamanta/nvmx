import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let tempHome: string

const getConfigPath = (): string => path.join(tempHome, 'config.json')

const loadConfigModule = async (): Promise<typeof import('../src/config')> => {
  return import('../src/config')
}

beforeEach(() => {
  tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-config-test-'))
  process.env.NVMX_HOME = tempHome
  vi.resetModules()
})

afterEach(() => {
  fs.rmSync(tempHome, { recursive: true, force: true })
  delete process.env.NVMX_HOME
})

describe('config', () => {
  it('loads defaults when config file does not exist', async () => {
    const config = await loadConfigModule()
    const loaded = config.loadConfig()

    expect(loaded.mirrorUrl).toBe('https://nodejs.org/dist')
    expect(loaded.cache.ttl).toBe(30)
    expect(loaded.cache.maxSize).toBe(1024)
    expect(loaded.aliases).toEqual({})
  })

  it('deep merges cache values with defaults', async () => {
    fs.mkdirSync(tempHome, { recursive: true })
    fs.writeFileSync(getConfigPath(), JSON.stringify({ cache: { ttl: 5 } }, null, 2))

    const config = await loadConfigModule()
    const loaded = config.loadConfig()

    expect(loaded.cache.ttl).toBe(5)
    expect(loaded.cache.maxSize).toBe(1024)
  })

  it('falls back to defaults for invalid config shape', async () => {
    fs.mkdirSync(tempHome, { recursive: true })
    fs.writeFileSync(getConfigPath(), JSON.stringify(['not-an-object']))

    const config = await loadConfigModule()
    const loaded = config.loadConfig()

    expect(loaded.mirrorUrl).toBe('https://nodejs.org/dist')
    expect(loaded.aliases).toEqual({})
  })

  it('creates remote cache when setting TTL before first fetch', async () => {
    const config = await loadConfigModule()

    config.setRemoteVersionsCacheTTL(90)
    const cache = config.getRemoteVersionsCache()

    expect(cache).toBeDefined()
    expect(cache?.ttl).toBe(90)
    expect(cache?.versions).toEqual([])
  })

  it('preserves custom cache TTL when writing remote versions', async () => {
    const config = await loadConfigModule()

    config.setRemoteVersionsCacheTTL(120)
    config.setRemoteVersionsCache(['v20.11.1'], { mode: 'set', value: 'v20.11.1' })
    const cache = config.getRemoteVersionsCache()

    expect(cache?.versions).toEqual(['v20.11.1'])
    expect(cache?.ttl).toBe(120)
  })

  it('preserves latestLts when remote versions are cleared', async () => {
    const config = await loadConfigModule()

    config.setRemoteVersionsCache(['v20.11.1'], { mode: 'set', value: 'v20.11.1' })
    config.setRemoteVersionsCache([])
    const cache = config.getRemoteVersionsCache()

    expect(cache?.versions).toEqual([])
    expect(cache?.latestLts).toBe('v20.11.1')
  })

  it('can explicitly clear latestLts from cache metadata', async () => {
    const config = await loadConfigModule()

    config.setRemoteVersionsCache(['v20.11.1'], { mode: 'set', value: 'v20.11.1' })
    config.setRemoteVersionsCache(['v20.11.1'], { mode: 'clear' })
    const cache = config.getRemoteVersionsCache()

    expect(cache?.versions).toEqual(['v20.11.1'])
    expect(cache?.latestLts).toBeUndefined()
  })
})
