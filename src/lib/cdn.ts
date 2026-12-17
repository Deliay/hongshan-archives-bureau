export const DIRECT_BASE = 'https://ef-direct.edge.fffdan.com'

export const ENDFIELD_ASSETS_BASE = 'https://endfield-assets.fffdan.com'

export const MIRROR_LIST: readonly string[] = [
  'https://cn.endfield.fffdan.com',
  'https://cn2.endfield.fffdan.com',
  'https://cn3.endfield.fffdan.com',
  ENDFIELD_ASSETS_BASE,
]

const SOURCE_LATENCY_FACTOR: Record<string, number> = {
  [ENDFIELD_ASSETS_BASE]: 2,
}

export const CDN_LIST: readonly string[] = [...MIRROR_LIST, DIRECT_BASE]

export const SOURCE_AUTO = 'auto'

export const SOURCE_LIST: readonly string[] = [SOURCE_AUTO, ...CDN_LIST]

export type SourceKind = 'edge' | 'json'

export interface SourceState {
  source: string
  edgeBase: string
  jsonBase: string
}

interface SourceSelection extends SourceState {
  expiresAt: number
}

const DEFAULT_BASE = MIRROR_LIST[0]
const SELECTION_KEY = 'cdn:selected'
const SOURCE_KEY = 'cdn:source'
const SELECTION_TTL = 24 * 60 * 60 * 1000
const PROBE_TIMEOUT = 3000

let current: SourceState = {
  source: readSource(),
  edgeBase: DEFAULT_BASE,
  jsonBase: DEFAULT_BASE,
}
let resolvePromise: Promise<string> | null = null
let generation = 0
const listeners = new Set<(state: SourceState) => void>()

export function getCdnBase(): string {
  return current.edgeBase
}

export function getJsonCdnBase(): string {
  return current.jsonBase
}

export function getSource(): string {
  return current.source
}

export function getSourceState(): SourceState {
  return { ...current }
}

export function onCdnChange(listener: (state: SourceState) => void): void {
  listeners.add(listener)
}

function applySourceState(state: SourceState): void {
  current = { ...state }
  for (const l of listeners) l({ ...state })
}

function readSource(): string {
  try {
    const raw = localStorage.getItem(SOURCE_KEY)
    if (!raw) return SOURCE_AUTO
    return SOURCE_LIST.includes(raw) ? raw : SOURCE_AUTO
  } catch {
    return SOURCE_AUTO
  }
}

function writeSource(source: string): void {
  try {
    localStorage.setItem(SOURCE_KEY, source)
  } catch {
  }
}

function readSelection(source: string): SourceSelection | null {
  try {
    const raw = localStorage.getItem(SELECTION_KEY)
    if (!raw) return null
    const sel = JSON.parse(raw) as SourceSelection
    if (sel.source !== source) return null
    if (!CDN_LIST.includes(sel.edgeBase)) return null
    if (!MIRROR_LIST.includes(sel.jsonBase)) return null
    if (Date.now() >= sel.expiresAt) return null
    return sel
  } catch {
    return null
  }
}

function writeSelection(state: SourceState): void {
  try {
    const sel: SourceSelection = { ...state, expiresAt: Date.now() + SELECTION_TTL }
    localStorage.setItem(SELECTION_KEY, JSON.stringify(sel))
  } catch {
  }
}

function clearSelection(): void {
  try {
    localStorage.removeItem(SELECTION_KEY)
  } catch {
  }
}

async function probe(base: string): Promise<number> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT)
  const start = performance.now()
  try {
    const res = await fetch(`${base}/version?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!res.ok) throw new Error('probe failed')
    await res.text()
    return performance.now() - start
  } finally {
    clearTimeout(timer)
  }
}

async function probeAll(bases: readonly string[]): Promise<Map<string, number>> {
  const results = await Promise.allSettled(bases.map(async (base) => ({ base, ms: await probe(base) })))
  const times = new Map<string, number>()
  for (const r of results) {
    if (r.status === 'fulfilled') times.set(r.value.base, r.value.ms)
  }
  return times
}

function pickFastest(times: Map<string, number>, candidates: readonly string[], excludeBase?: string): string {
  const ranked = [...times.entries()]
    .filter(([base]) => candidates.includes(base))
    .sort((a, b) => a[1] * (SOURCE_LATENCY_FACTOR[a[0]] ?? 1) - b[1] * (SOURCE_LATENCY_FACTOR[b[0]] ?? 1))
  return (ranked.find(([base]) => base !== excludeBase) ?? ranked[0])?.[0] ?? DEFAULT_BASE
}

interface ComputeOptions {
  excludeEdge?: string
  excludeJson?: string
  keepEdgeBase?: string
}

async function computeBases(source: string, options: ComputeOptions = {}): Promise<SourceState> {
  if (source !== SOURCE_AUTO && source !== DIRECT_BASE) {
    return { source, edgeBase: source, jsonBase: source }
  }
  if (source === DIRECT_BASE) {
    const times = await probeAll(MIRROR_LIST)
    return { source, edgeBase: DIRECT_BASE, jsonBase: pickFastest(times, MIRROR_LIST, options.excludeJson) }
  }
  if (options.keepEdgeBase) {
    const times = await probeAll(MIRROR_LIST)
    return {
      source,
      edgeBase: options.keepEdgeBase,
      jsonBase: pickFastest(times, MIRROR_LIST, options.excludeJson),
    }
  }
  const times = await probeAll(CDN_LIST)
  return {
    source,
    edgeBase: pickFastest(times, CDN_LIST, options.excludeEdge),
    jsonBase: pickFastest(times, MIRROR_LIST, options.excludeJson),
  }
}

export function resolveCdnBase(): Promise<string> {
  if (!resolvePromise) {
    resolvePromise = (async () => {
      const source = readSource()
      const remembered = readSelection(source)
      if (remembered) {
        applySourceState({ source, edgeBase: remembered.edgeBase, jsonBase: remembered.jsonBase })
        return remembered.edgeBase
      }
      return commit(source)
    })()
  }
  return resolvePromise
}

function commit(source: string, options?: ComputeOptions): Promise<string> {
  const gen = ++generation
  return (async () => {
    const state = await computeBases(source, options)
    if (gen !== generation) return current.edgeBase
    applySourceState(state)
    writeSelection(state)
    return state.edgeBase
  })()
}

export function setSource(source: string): Promise<string> {
  const next = SOURCE_LIST.includes(source) ? source : SOURCE_AUTO
  writeSource(next)
  clearSelection()
  resolvePromise = commit(next)
  return resolvePromise
}

export function invalidateCdn(excludeBase: string, kind: SourceKind = 'edge'): void {
  const source = readSource()
  const autoJson = source === DIRECT_BASE && kind === 'json'
  if (source !== SOURCE_AUTO && !autoJson) return
  clearSelection()
  resolvePromise = commit(source, kind === 'edge'
    ? { excludeEdge: excludeBase }
    : { excludeJson: excludeBase, keepEdgeBase: source === SOURCE_AUTO ? current.edgeBase : undefined })
}

const SOURCE_LABELS: Record<string, string> = {
  'https://cn.endfield.fffdan.com': 'cn',
  'https://cn2.endfield.fffdan.com': 'cn2',
  'https://cn3.endfield.fffdan.com': 'cn3',
  'https://endfield-assets.fffdan.com': 'endfield-assets',
  [DIRECT_BASE]: 'ef-direct',
}

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source.replace(/^https?:\/\//, '')
}

export function resetCdnForTest(): void {
  current = { source: SOURCE_AUTO, edgeBase: DEFAULT_BASE, jsonBase: DEFAULT_BASE }
  resolvePromise = null
  generation = 0
  listeners.clear()
}
