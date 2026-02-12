import { execFileSync } from 'child_process'
import path from 'path'
import { describe, expect, it } from 'vitest'

const repoRoot = path.resolve(__dirname, '..')
const wrapperPath = path.join(repoRoot, 'bin', 'nvmx')

describe('shell wrapper', () => {
  it('prints shell-only output for nvmx shell', () => {
    const output = execFileSync(wrapperPath, ['shell'], {
      cwd: repoRoot,
      encoding: 'utf8',
    })

    expect(output).toContain('nvmx()')
    expect(output).not.toContain('Outputting shell integration code...')
  })

  it('can be evaluated in bash without command errors', () => {
    const command = `eval "$(${wrapperPath} shell)"; type nvmx >/dev/null`
    execFileSync('bash', ['-lc', command], { cwd: repoRoot, stdio: 'pipe' })
  })
})
