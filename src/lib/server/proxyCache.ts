import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

type CacheEntry = {
  payload: unknown
  createdAt: number
  expiresAt: number
  status: number
  lastAccessedAt: number
}

type SerializedCache = {
  version: 1
  createdAt: number
  entries: Array<{
    key: string
    payload: unknown
    createdAt: number
    expiresAt: number
    status: number
    lastAccessedAt: number
  }>
}

type ProxyResult = {
  payload: unknown
  status: number
  cacheHit: boolean
  stale: boolean
}

const CACHE_LIMIT = 1200
const CACHE_TTL_GRACE_MS = 7 * 24 * 60 * 60 * 1000
const UPSTREAM_RETRY_LIMIT = 3
const memoryCache = new Map<string, CacheEntry>()
const inFlight = new Map<string, Promise<ProxyResult>>()

const CACHE_DIR = process.env.WEATHER_CACHE_DIR?.trim() || path.join(process.cwd(), '.weather-cache')
const CACHE_FILE = path.join(CACHE_DIR, 'weather-api-cache.json')
const TEMP_PREFIX = '.weather-cache-tmp-'

let initialized = false
let initializing: Promise<void> | null = null
let cachePersistScheduled = false

const nowMs = () => Date.now()

const pruneCache = (force = false): void => {
  const now = nowMs()

  if (!force) {
    for (const [key, entry] of memoryCache.entries()) {
      if (entry.expiresAt <= now) {
        memoryCache.delete(key)
      }
    }
  }

  if (memoryCache.size <= CACHE_LIMIT) {
    return
  }

  const overflow = memoryCache.size - CACHE_LIMIT
  const byAccess = [...memoryCache.entries()].sort((a, b) => a[1].lastAccessedAt - b[1].lastAccessedAt)

  for (let i = 0; i < overflow; i += 1) {
    const [oldest] = byAccess[i] ?? []
    if (oldest) {
      memoryCache.delete(oldest)
    }
  }
}

const markAccess = (key: string, entry: CacheEntry): void => {
  entry.lastAccessedAt = nowMs()
  memoryCache.set(key, entry)
}

const readCacheEntry = (key: string): CacheEntry | null => {
  const entry = memoryCache.get(key)
  if (!entry) {
    return null
  }

  return { ...entry }
}

const getFreshEntry = (key: string): CacheEntry | null => {
  const entry = readCacheEntry(key)
  if (!entry) {
    return null
  }

  if (entry.expiresAt <= nowMs()) {
    return null
  }

  markAccess(key, entry)
  return entry
}

const getAnyEntry = (key: string): CacheEntry | null => {
  const entry = readCacheEntry(key)
  if (!entry) {
    return null
  }

  markAccess(key, entry)
  return entry
}

const persistScheduled = (): void => {
  if (cachePersistScheduled) {
    return
  }

  cachePersistScheduled = true
  setTimeout(() => {
    cachePersistScheduled = false
    void persistCache()
  }, 1200).unref?.()
}

const persistCache = async (): Promise<void> => {
  pruneCache(true)

  if (memoryCache.size === 0) {
    return
  }

  await mkdir(CACHE_DIR, { recursive: true })

  const entries = [...memoryCache.entries()].map(([key, entry]) => ({
    key,
    payload: entry.payload,
    createdAt: entry.createdAt,
    expiresAt: entry.expiresAt,
    status: entry.status,
    lastAccessedAt: entry.lastAccessedAt,
  }))

  const payload: SerializedCache = {
    version: 1,
    createdAt: nowMs(),
    entries,
  }

  const tempFile = path.join(CACHE_DIR, `${TEMP_PREFIX}${randomUUID()}.json`)

  await writeFile(tempFile, JSON.stringify(payload), 'utf8')
  await rename(tempFile, CACHE_FILE)
}

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const fetchWithRetry = async (url: string): Promise<Response> => {
  let response: Response | null = null
  let lastError: unknown

  for (let attempt = 1; attempt <= UPSTREAM_RETRY_LIMIT; attempt += 1) {
    try {
      response = await fetch(url, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      })

      if (response.ok) {
        return response
      }

      if (
        attempt < UPSTREAM_RETRY_LIMIT &&
        (response.status === 429 || response.status >= 500 || response.status === 408 || response.status === 503)
      ) {
        await wait(180 * attempt)
        continue
      }

      return response
    } catch (error) {
      lastError = error
      if (attempt >= UPSTREAM_RETRY_LIMIT) {
        break
      }
      await wait(180 * attempt)
    }
  }

  if (response) {
    return response
  }

  throw new Error(
    lastError instanceof Error ? lastError.message : 'Upstream weather provider network error',
  )
}

const hydrateCache = async (): Promise<void> => {
  if (initialized) {
    return
  }

  initialized = true

  try {
    const fileData = await readFile(CACHE_FILE, 'utf8')
    const parsed = JSON.parse(fileData) as SerializedCache

    if (parsed.version === 1 && Array.isArray(parsed.entries)) {
      const now = nowMs()

      for (const raw of parsed.entries) {
        if (!raw?.key || typeof raw.key !== 'string') {
          continue
        }

        const entry: CacheEntry = {
          payload: raw.payload,
          createdAt: Number(raw.createdAt),
          expiresAt: Number(raw.expiresAt),
          status: Number(raw.status ?? 200),
          lastAccessedAt: Number(raw.lastAccessedAt ?? now),
        }

        if (!Number.isFinite(entry.createdAt) || !Number.isFinite(entry.expiresAt)) {
          continue
        }

        if (entry.expiresAt > now - CACHE_TTL_GRACE_MS) {
          memoryCache.set(raw.key, entry)
        }
      }
    }
  } catch {
    return
  } finally {
    pruneCache(true)
  }
}

const ensureInitialized = async (): Promise<void> => {
  if (initialized) {
    return
  }

  if (!initializing) {
    initializing = hydrateCache().catch(() => undefined)
  }

  await initializing
}

const writeCache = (key: string, payload: unknown, ttlMs: number): void => {
  const entry: CacheEntry = {
    payload,
    createdAt: nowMs(),
    expiresAt: nowMs() + ttlMs,
    status: 200,
    lastAccessedAt: nowMs(),
  }

  memoryCache.set(key, entry)
  pruneCache(false)
  persistScheduled()
}

export const proxyJsonWithCache = async (
  cacheKey: string,
  upstreamUrl: string,
  ttlMs: number,
): Promise<ProxyResult> => {
  await ensureInitialized()

  const fresh = getFreshEntry(cacheKey)
  if (fresh) {
    return {
      payload: fresh.payload,
      status: fresh.status,
      cacheHit: true,
      stale: false,
    }
  }

  const staleEntry = getAnyEntry(cacheKey)

  const pending = inFlight.get(cacheKey)
  if (pending) {
    return pending
  }

  const work = (async () => {
    try {
      const response = await fetchWithRetry(upstreamUrl)

      if (!response.ok) {
        if (staleEntry) {
          return {
            payload: staleEntry.payload,
            status: 200,
            cacheHit: true,
            stale: true,
          }
        }

        const body = await response.clone().text()
        throw new Error(
          `Upstream weather provider returned ${response.status}: ${body || response.statusText}`,
        )
      }

      const payload = await response.json()
      writeCache(cacheKey, payload, ttlMs)

      return {
        payload,
        status: response.status,
        cacheHit: false,
        stale: false,
      }
    } catch (error) {
      if (staleEntry) {
        return {
          payload: staleEntry.payload,
          status: 200,
          cacheHit: true,
          stale: true,
        }
      }

      const message = error instanceof Error ? error.message : 'unknown network error'
      throw new Error(message)
    } finally {
      inFlight.delete(cacheKey)
    }
  })()

  inFlight.set(cacheKey, work)
  return work
}
