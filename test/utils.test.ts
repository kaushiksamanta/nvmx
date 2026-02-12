import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Path } from '../src/types'

let tempHome: string

beforeEach(() => {
  tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-utils-test-'))
  process.env.NVMX_HOME = tempHome
  vi.resetModules()
})

afterEach(() => {
  fs.rmSync(tempHome, { recursive: true, force: true })
  delete process.env.NVMX_HOME
})

describe('utils', () => {
  it('creates required directories under NVMX_HOME', async () => {
    const utils = await import('../src/utils')

    utils.ensureDirectories()

    expect(fs.existsSync(utils.NVMX_HOME)).toBe(true)
    expect(fs.existsSync(utils.VERSIONS_DIR)).toBe(true)
    expect(fs.existsSync(utils.CACHE_DIR)).toBe(true)
  })

  it('normalizes versions with missing v prefix', async () => {
    const utils = await import('../src/utils')

    expect(utils.normalizeVersion('20.10.0')).toBe('v20.10.0')
    expect(utils.normalizeVersion('v18.19.0')).toBe('v18.19.0')
  })

  it('finds nearest version file in parent directories', async () => {
    const utils = await import('../src/utils')

    const projectRoot = path.join(tempHome, 'repo')
    const nestedDir = path.join(projectRoot, 'packages', 'api')
    fs.mkdirSync(nestedDir, { recursive: true })
    fs.writeFileSync(path.join(projectRoot, '.node-version'), '20.10.0\n')

    const versionFile = utils.findVersionFile(nestedDir as Path)

    expect(versionFile).toBe(path.join(projectRoot, '.node-version'))
  })

  it('reads and normalizes version file content', async () => {
    const utils = await import('../src/utils')

    const versionPath = path.join(tempHome, '.nvmxrc')
    fs.writeFileSync(versionPath, '18.19.0\n')

    const version = utils.readVersionFile(versionPath as Path)

    expect(version).toBe('v18.19.0')
  })
})
