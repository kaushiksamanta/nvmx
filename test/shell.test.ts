import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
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

  it('parses auto-use version file like CLI parser (comments and blanks)', () => {
    const command = `eval "$(${wrapperPath} shell)";
tmpdir=$(mktemp -d);
cd "$tmpdir";
cat > .nvmxrc <<'EOF'
# comment

20.10.0 # inline comment
EOF
nvmx() { printf 'AUTO:%s\\n' "$2"; }
nvmx_auto
rm -rf "$tmpdir"`

    const output = execFileSync('bash', ['-lc', command], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: 'pipe',
    })

    expect(output).toContain('AUTO:20.10.0')
  })

  it('resolves chained relative symlinks to the real install directory', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nvmx-symlink-test-'))
    const linkOne = path.join(tempDir, 'nvmx-link-one')
    const linkTwo = path.join(tempDir, 'nvmx-link-two')

    try {
      fs.symlinkSync(wrapperPath, linkOne)
      fs.symlinkSync(path.basename(linkOne), linkTwo)

      const output = execFileSync(linkTwo, ['--help'], {
        cwd: repoRoot,
        encoding: 'utf8',
        env: {
          ...process.env,
          NVMX_DISABLE_UPDATE_CHECK: '1',
        },
      })

      expect(output).toContain('Usage: nvmx')
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
