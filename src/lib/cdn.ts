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
  version: number
  expiresAt: number
}

interface SourceProbe {
  base: string
  ms: number
  version: string
}

export interface ParsedSourceVersion {
  primary: number
  secondary: number
}

const DEFAULT_BASE = MIRROR_LIST[0]
const SELECTION_KEY = 'cdn:selected'
const SOURCE_KEY = 'cdn:source'
const SELECTION_SCHEMA_VERSION = 2
const SELECTION_TTL = 24 * 60 * 60 * 1000
const PROBE_TIMEOUT = 3000

let current: SourceState = {
  source: readSource(),
  edgeBase: DEFAULT_BASE,
  jsonBase: DEFAULT_BASE,
}
let resolvePromise: Promise<string> | null = null
let versionsPromise: Promise<Record<string, string>> | null = null
let generation = 0
const sourceVersionCache = new Map<string, string>()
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

export function onCdnChange(listener: (state: SourceState) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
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
    if (sel.version !== SELECTION_SCHEMA_VERSION) return null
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
    const sel: SourceSelection = { ...state, version: SELECTION_SCHEMA_VERSION, expiresAt: Date.now() + SELECTION_TTL }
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

export function parseSourceVersion(version: string): ParsedSourceVersion | null {
  const match = version.trim().match(/^initial_(\d+)-(\d+)_main_(\d+)-(\d+)$/)
  if (!match) return null
  return {
    primary: Number(match[1]) + Number(match[3]),
    secondary: Number(match[2]) + Number(match[4]),
  }
}

export function getSourceVersions(): Record<string, string> {
  return Object.fromEntries(sourceVersionCache)
}

async function probe(base: string): Promise<SourceProbe> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT)
  const start = performance.now()
  try {
    const res = await fetch(`${base}/version?t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!res.ok) throw new Error('probe failed')
    const version = (await res.text()).trim()
    return { base, ms: performance.now() - start, version }
  } finally {
    clearTimeout(timer)
  }
}

async function probeAll(bases: readonly string[]): Promise<Map<string, SourceProbe>> {
  const results = await Promise.allSettled(bases.map(async (base) => probe(base)))
  const probes = new Map<string, SourceProbe>()
  for (const r of results) {
    if (r.status === 'fulfilled') {
      probes.set(r.value.base, r.value)
      sourceVersionCache.set(r.value.base, r.value.version)
    }
  }
  return probes
}

export function fetchSourceVersions(): Promise<Record<string, string>> {
  if (!versionsPromise) {
    versionsPromise = probeAll(CDN_LIST)
      .then(() => getSourceVersions())
      .finally(() => {
        versionsPromise = null
      })
  }
  return versionsPromise
}

function compareProbes(a: SourceProbe, b: SourceProbe): number {
  const va = parseSourceVersion(a.version)
  const vb = parseSourceVersion(b.version)
  if (va && vb) {
    if (va.primary !== vb.primary) return vb.primary - va.primary
    if (va.secondary !== vb.secondary) return vb.secondary - va.secondary
  } else if (va) {
    return -1
  } else if (vb) {
    return 1
  }
  const aLatency = a.ms * (SOURCE_LATENCY_FACTOR[a.base] ?? 1)
  const bLatency = b.ms * (SOURCE_LATENCY_FACTOR[b.base] ?? 1)
  return aLatency - bLatency
}

function pickBest(probes: Map<string, SourceProbe>, candidates: readonly string[], excludeBase?: string): string {
  const ranked = [...probes.values()]
    .filter((probe) => candidates.includes(probe.base))
    .sort(compareProbes)
  return (ranked.find((probe) => probe.base !== excludeBase) ?? ranked[0])?.base ?? DEFAULT_BASE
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
    const probes = await probeAll(MIRROR_LIST)
    return { source, edgeBase: DIRECT_BASE, jsonBase: pickBest(probes, MIRROR_LIST, options.excludeJson) }
  }
  if (options.keepEdgeBase) {
    const probes = await probeAll(MIRROR_LIST)
    return {
      source,
      edgeBase: options.keepEdgeBase,
      jsonBase: pickBest(probes, MIRROR_LIST, options.excludeJson),
    }
  }
  const probes = await probeAll(CDN_LIST)
  return {
    source,
    edgeBase: pickBest(probes, CDN_LIST, options.excludeEdge),
    jsonBase: pickBest(probes, MIRROR_LIST, options.excludeJson),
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
  versionsPromise = null
  generation = 0
  sourceVersionCache.clear()
  listeners.clear()
}
