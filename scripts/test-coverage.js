#!/usr/bin/env node

const path = require('path')
const { spawnSync } = require('child_process')

const coveragePackage = '@vitest/coverage-v8'

try {
  require.resolve(coveragePackage)
} catch {
  console.error(`Missing dependency: ${coveragePackage}`)
  console.error('Install it with: npm install --save-dev @vitest/coverage-v8')
  process.exit(1)
}

const vitestBin = path.resolve(__dirname, '..', 'node_modules', '.bin', 'vitest')
const command = process.platform === 'win32' ? `${vitestBin}.cmd` : vitestBin

const result = spawnSync(command, ['run', '--coverage'], { stdio: 'inherit' })
process.exit(result.status ?? 1)
