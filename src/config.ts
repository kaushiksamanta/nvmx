import fs from 'fs'
import path from 'path'
import { Type } from '@sinclair/typebox'
import { Value } from '@sinclair/typebox/value'
import { NVMX_HOME } from './utils'
import { NvmxConfig, Aliases } from './types'

const DEFAULT_CONFIG: NvmxConfig = {
  mirrorUrl: 'https://nodejs.org/dist',
  cache: {
    maxSize: 1024, // 1GB
    ttl: 30, // 30 days
  },
  aliases: {},
}

// Default TTL for remote versions cache (30 minutes)
const DEFAULT_REMOTE_VERSIONS_CACHE_TTL = 30

const CONFIG_PATH = path.join(NVMX_HOME, 'config.json')

const ConfigValidationSchema = Type.Object({
  mirrorUrl: Type.String(),
  defaultVersion: Type.Optional(Type.String()),
  proxyUrl: Type.Optional(Type.String()),
  cache: Type.Object({
    maxSize: Type.Number(),
    ttl: Type.Number(),
  }),
  aliases: Type.Optional(Type.Record(Type.String(), Type.String())),
  remoteVersionsCache: Type.Optional(
    Type.Object({
      versions: Type.Array(Type.String()),
      timestamp: Type.Number(),
      ttl: Type.Number(),
      latestLts: Type.Optional(Type.String()),
    }),
  ),
})

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isValidUrl = (value: string): boolean => {
  try {
    new URL(value)
    return true
  } catch {
    return false
  }
}

const isValidConfig = (value: unknown): value is NvmxConfig => {
  if (!Value.Check(ConfigValidationSchema, value)) {
    return false
  }

  const config = value as NvmxConfig
  if (!isValidUrl(config.mirrorUrl)) {
    return false
  }

  if (config.proxyUrl && !isValidUrl(config.proxyUrl)) {
    return false
  }

  return true
}

type LatestLtsCacheUpdate =
  | { mode: 'preserve' }
  | { mode: 'clear' }
  | { mode: 'set'; value: string }

const mergeConfig = (base: NvmxConfig, overrides: Partial<NvmxConfig>): NvmxConfig => {
  return {
    ...base,
    ...overrides,
    cache: {
      ...base.cache,
      ...(overrides.cache || {}),
    },
    aliases: {
      ...(base.aliases || {}),
      ...(overrides.aliases || {}),
    },
  }
}

/**
 * Load configuration from config file
 */
export const loadConfig = (): NvmxConfig => {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const configData = fs.readFileSync(CONFIG_PATH, 'utf8')
      const parsedConfig = JSON.parse(configData)

      if (!isObject(parsedConfig)) {
        console.warn('Invalid config format. Falling back to defaults.')
        return DEFAULT_CONFIG
      }

      const mergedConfig = mergeConfig(DEFAULT_CONFIG, parsedConfig as Partial<NvmxConfig>)

      if (!isValidConfig(mergedConfig)) {
        console.warn('Config validation failed. Falling back to defaults.')
        return DEFAULT_CONFIG
      }

      return mergedConfig
    }
  } catch (error) {
    console.error('Error loading config:', error)
  }

  return DEFAULT_CONFIG
}

/**
 * Save configuration to config file
 */
export const saveConfig = (config: Partial<NvmxConfig>): void => {
  try {
    const currentConfig = loadConfig()
    const newConfig = mergeConfig(currentConfig, config)

    // Explicitly remove keys when callers pass `undefined`.
    Object.entries(config).forEach(([key, value]) => {
      if (value === undefined) {
        delete (newConfig as Record<string, unknown>)[key]
      }
    })

    if (!isValidConfig(newConfig)) {
      throw new Error('Refusing to write invalid configuration')
    }

    if (!fs.existsSync(NVMX_HOME)) {
      fs.mkdirSync(NVMX_HOME, { recursive: true })
    }

    fs.writeFileSync(CONFIG_PATH, JSON.stringify(newConfig, null, 2))
  } catch (error) {
    console.error('Error saving config:', error)
    throw new Error(`Failed to save configuration: ${error}`)
  }
}

/**
 * Get the Node.js mirror URL
 */
export const getMirrorUrl = (): string => {
  return loadConfig().mirrorUrl
}

/**
 * Get the proxy URL if configured
 */
export const getProxyUrl = (): string | undefined => {
  return loadConfig().proxyUrl
}

/**
 * Get the default Node.js version if configured
 */
export const getDefaultVersion = (): string | undefined => {
  return loadConfig().defaultVersion
}

/**
 * Set the default Node.js version
 */
export const setDefaultVersion = (version: string): void => {
  saveConfig({ defaultVersion: version })
}

/**
 * Set the Node.js mirror URL
 */
export const setMirrorUrl = (url: string): void => {
  saveConfig({ mirrorUrl: url })
}

/**
 * Set the proxy URL
 */
export const setProxyUrl = (url: string | undefined): void => {
  saveConfig({ proxyUrl: url })
}

/**
 * Get the cache configuration
 */
export const getCacheConfig = (): NvmxConfig['cache'] => {
  return loadConfig().cache
}

/**
 * Get all aliases
 */
export const getAliases = (): Aliases => {
  return loadConfig().aliases || {}
}

/**
 * Get a specific alias
 */
export const getAlias = (name: string): string | undefined => {
  const aliases = getAliases()
  return aliases[name]
}

/**
 * Set an alias for a Node.js version
 */
export const setAlias = (name: string, version: string): void => {
  const aliases = getAliases()
  aliases[name] = version
  saveConfig({ aliases })
}

/**
 * Remove an alias
 */
export const removeAlias = (name: string): boolean => {
  const aliases = getAliases()
  if (aliases[name]) {
    delete aliases[name]
    saveConfig({ aliases })
    return true
  }
  return false
}

/**
 * Resolve a version or alias to a version
 */
export const resolveVersionOrAlias = (versionOrAlias: string): string => {
  const alias = getAlias(versionOrAlias)
  return alias || versionOrAlias
}

/**
 * Get the remote versions cache
 */
export const getRemoteVersionsCache = ():
  | { versions: string[]; timestamp: number; ttl: number; latestLts?: string }
  | undefined => {
  return loadConfig().remoteVersionsCache
}

/**
 * Set the remote versions cache
 */
export const setRemoteVersionsCache = (
  versions: string[],
  latestLtsUpdate: LatestLtsCacheUpdate = { mode: 'preserve' },
): void => {
  const existingCache = getRemoteVersionsCache()
  const cache: { versions: string[]; timestamp: number; ttl: number; latestLts?: string } = {
    versions,
    timestamp: Date.now(),
    ttl: existingCache?.ttl || DEFAULT_REMOTE_VERSIONS_CACHE_TTL,
  }
  if (latestLtsUpdate.mode === 'set') {
    cache.latestLts = latestLtsUpdate.value
  } else if (latestLtsUpdate.mode === 'preserve' && existingCache?.latestLts) {
    cache.latestLts = existingCache.latestLts
  }

  saveConfig({ remoteVersionsCache: cache })
}

/**
 * Check if the remote versions cache is valid
 */
export const isRemoteVersionsCacheValid = (): boolean => {
  const cache = getRemoteVersionsCache()
  if (!cache) return false

  const { timestamp, ttl } = cache
  const now = Date.now()
  const expirationTime = timestamp + ttl * 60 * 1000 // Convert minutes to milliseconds

  return now < expirationTime
}

/**
 * Set the remote versions cache TTL
 */
export const setRemoteVersionsCacheTTL = (ttl: number): void => {
  const cache = getRemoteVersionsCache() || {
    versions: [],
    timestamp: Date.now(),
    ttl,
  }

  cache.ttl = ttl
  saveConfig({ remoteVersionsCache: cache })
}
