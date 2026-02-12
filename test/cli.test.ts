import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFileSync } from 'child_process'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const repoRoot = path.resolve(__dirname, '..')
const tsNodeRegisterPath = path.join(repoRoot, 'node_modules', 'ts-node', 'register')
const cliEntryPath = path.join(repoRoot, 'src', 'cli.ts')
let tempProjectRoot: string

let tempHome: string

const runCli = (args: string[], cwd = repoRoot): string => {
  return execFileSync('node', ['-r', tsNodeRegisterPath, cliEntryPath, ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      NVMX_HOME: tempHome,
      NVMX_DISABLE_UPDATE_CHECK: '1',
      TS_NODE_PROJECT: path.join(repoRoot, 'tsconfig.json'),
    },
  })
}

beforeEach(() => {
  tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-cli-test-'))
  tempProjectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-cli-project-'))
})

afterEach(() => {
  fs.rmSync(tempHome, { recursive: true, force: true })
  fs.rmSync(tempProjectRoot, { recursive: true, force: true })
})

describe('cli', () => {
  it('shows completion command in help output', () => {
    const output = runCli(['--help'])
    expect(output).toContain('completion')
    expect(output).toContain('check-update')
  })

  it('supports setting proxy to none', () => {
    runCli(['config', 'set', 'proxy', 'none'])
    const output = runCli(['config', 'get', 'proxy'])

    expect(output).toContain('Proxy URL: Not set')
  })

  it('creates remote cache ttl when set-ttl is called before ls-remote', () => {
    runCli(['cache', 'set-ttl', '45'])
    const configPath = path.join(tempHome, 'config.json')
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))

    expect(config.remoteVersionsCache.ttl).toBe(45)
    expect(config.remoteVersionsCache.versions).toEqual([])
  })

  it('outputs shell commands for use with default configured version', () => {
    const version = 'v18.17.1'
    const nodePath = path.join(tempHome, 'versions', version, 'bin')
    fs.mkdirSync(nodePath, { recursive: true })
    fs.writeFileSync(path.join(nodePath, 'node'), '')

    runCli(['config', 'set', 'default', version])
    const output = runCli(['use'])

    expect(output).toContain(`export PATH='${tempHome}/versions/${version}/bin':"$PATH"`)
    expect(output).toContain(`Now using Node.js ${version}`)
  })

  it('resolves alias from .nvmxrc without crashing normalization', () => {
    const version = 'v18.17.1'
    const nodePath = path.join(tempHome, 'versions', version, 'bin')
    fs.mkdirSync(nodePath, { recursive: true })
    fs.writeFileSync(path.join(nodePath, 'node'), '')
    fs.writeFileSync(path.join(tempProjectRoot, '.nvmxrc'), 'stable\n')

    runCli(['alias', 'set', 'stable', version])
    const output = runCli(['use'], tempProjectRoot)

    expect(output).toContain(`Now using Node.js ${version}`)
  })
})
