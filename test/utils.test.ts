import fs from 'fs'
import os from 'os'
import path from 'path'
import axios from 'axios'
import { PassThrough } from 'stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Path, Url } from '../src/types'

vi.mock('axios', () => ({
  default: vi.fn(),
}))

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

  it('rejects partial numeric versions without patch component', async () => {
    const utils = await import('../src/utils')

    expect(() => utils.normalizeVersion('20')).toThrow('Invalid version format')
    expect(() => utils.normalizeVersion('20.10')).toThrow('Invalid version format')
  })

  it('rejects non-numeric version strings during normalization', async () => {
    const utils = await import('../src/utils')

    expect(() => utils.normalizeVersion('"; rm -rf /; echo "')).toThrow('Invalid version format')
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

    expect(version).toBe('18.19.0')
  })

  it('preserves lts keyword in version file', async () => {
    const utils = await import('../src/utils')

    const versionPath = path.join(tempHome, '.nvmxrc')
    fs.writeFileSync(versionPath, 'lts\n')

    expect(utils.readVersionFile(versionPath as Path)).toBe('lts')
  })

  it('ignores comments and blank lines in version file', async () => {
    const utils = await import('../src/utils')

    const versionPath = path.join(tempHome, '.nvmxrc')
    fs.writeFileSync(versionPath, '# comment\n\n 20.10.0 # inline comment\n')

    expect(utils.readVersionFile(versionPath as Path)).toBe('20.10.0')
  })

  it('rejects download when response stream emits an error', async () => {
    const utils = await import('../src/utils')
    const stream = new PassThrough()
    const destination = path.join(tempHome, 'broken-download.tgz')

    vi.mocked(axios).mockResolvedValue({ data: stream } as never)

    const downloadPromise = utils.downloadFile(
      'https://example.com/node.tgz' as Url,
      destination as Path,
    )

    setTimeout(() => stream.emit('error', new Error('network drop')), 0)

    await expect(downloadPromise).rejects.toThrow('network drop')
    expect(fs.existsSync(destination)).toBe(false)
  })
})
