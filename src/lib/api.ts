import { startLoading, completeLoading, failLoading } from '../components/Loading/tracker'
import { getCachedData } from './cache'
import { invalidateCdn, onCdnChange, type SourceKind } from './cdn'

let currentApiBase = 'https://endfield-assets.fffdan.com'
let currentJsonApiBase = 'https://endfield-assets.fffdan.com'
const consecutiveFailures: Record<SourceKind, number> = { edge: 0, json: 0 }
const FAIL_THRESHOLD = 3

export function getApiBase(): string {
  return currentApiBase
}

export function getJsonApiBase(): string {
  return currentJsonApiBase
}

onCdnChange(({ edgeBase, jsonBase }) => {
  currentApiBase = edgeBase
  currentJsonApiBase = jsonBase
  consecutiveFailures.edge = 0
  consecutiveFailures.json = 0
})

function reportFetchResult(kind: SourceKind, ok: boolean): void {
  if (ok) {
    consecutiveFailures[kind] = 0
    return
  }
  consecutiveFailures[kind] += 1
  if (consecutiveFailures[kind] >= FAIL_THRESHOLD) {
    consecutiveFailures[kind] = 0
    invalidateCdn(kind === 'json' ? currentJsonApiBase : currentApiBase, kind)
  }
}

function safeParse(json: string): any {
  const prepared = json.replace(/(?<=: ?)(-?\d{17,})(?=[,\s\]\}])/g, '"$1"')
  return JSON.parse(prepared)
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to fetch ${url}`)
  const text = await res.text()
  return safeParse(text)
}

const retryHandlers = new Map<string, () => void>()

function generateLoadingKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function retryLoading(key: string) {
  retryHandlers.get(key)?.()
}

async function trackFetch<T>(
  description: string,
  fn: () => Promise<T>,
  descriptionKey?: string,
  descriptionVars?: Record<string, string | number>,
  kind: SourceKind = 'edge',
): Promise<T> {
  const key = generateLoadingKey()

  const execute = async () => {
    startLoading(key, description, descriptionKey, descriptionVars)
    try {
      const result = await fn()
      completeLoading(key)
      retryHandlers.delete(key)
      reportFetchResult(kind, true)
      return result
    } catch (error) {
      failLoading(key, error instanceof Error ? error.message : String(error))
      reportFetchResult(kind, false)
      throw error
    }
  }

  retryHandlers.set(key, () => { execute().catch(() => {}) })
  return execute()
}

export async function fetchTableKeys(table: string): Promise<string[]> {
  return trackFetch(`正在调阅 ${table} 索引`, () => fetchJson(`${getApiBase()}/table/${table}`),
    'api.fetchingTableIndex', { table })
}

export async function fetchTableAll(table: string): Promise<Record<string, any>> {
  return trackFetch(`正在调阅 ${table}`, () => fetchJson(`${getApiBase()}/table/${table}/all`),
    'api.fetchingTable', { table })
}

export async function fetchTableEntry(table: string, key: string): Promise<any> {
  return trackFetch(`正在调阅 ${table}/${key}`, () => fetchJson(`${getApiBase()}/table/${table}/${key}`),
    'api.fetchingTableEntry', { table, key })
}

export async function fetchVersion(): Promise<string> {
  return trackFetch('正在检查版本', async () => {
    const res = await fetch(`${getApiBase()}/version`)
    if (!res.ok) throw new Error('Failed to fetch version')
    return res.text()
  }, 'api.fetchingVersion')
}

export async function fetchI18nLocales(): Promise<string[]> {
  return trackFetch('正在加载语言列表', () => fetchJson(`${getApiBase()}/i18n`),
    'api.fetchingLocales')
}

export async function fetchTableDictAll(table: string, locale: string = 'CN'): Promise<Record<string, string>> {
  return trackFetch(`正在加载 ${table} 多语言 (${locale})`, () =>
    fetchJson(`${getApiBase()}/i18n/dict/${locale}/table/${table}/all`),
    'api.fetchingTableDict', { table, locale })
}

export async function fetchTableDictEntry(table: string, key: string, locale: string = 'CN'): Promise<Record<string, string>> {
  return trackFetch(`正在加载 ${table}/${key} 多语言 (${locale})`, () =>
    fetchJson(`${getApiBase()}/i18n/dict/${locale}/table/${table}/${key}`),
    'api.fetchingTableDictEntry', { table, key, locale })
}

export async function fetchI18nSearch(regex: string): Promise<{ Table: string; Path: string; Id: string }[]> {
  return trackFetch('正在搜索档案', () => fetchJson(`${getApiBase()}/i18n/search/all/${encodeURIComponent(regex)}`),
    'api.fetchingSearch')
}

export async function fetchI18nText(locale: string, id: string): Promise<string> {
  return getCachedData<string>(`__i18n_text_${locale}`, async () => {
    return trackFetch(`正在解析文本 (${locale})`, async () => {
      const res = await fetch(`${getApiBase()}/i18n/${locale}/${id}`)
      if (!res.ok) return ''
      return res.text()
    }, 'api.fetchingText', { locale })
  }, id)
}

export async function fetchMissionList(): Promise<string[]> {
  return trackFetch('正在调阅 任务清单', () =>
    fetchJson(`${getJsonApiBase()}/vfs/JsonData/files/Data/Json/MissionRuntimeAsset`),
    'api.fetchingMissionList', undefined, 'json')
}

export async function fetchJsonDataRaw(
  path: string,
  description = '正在加载地图数据',
  descriptionKey = 'api.fetchingMapData',
  descriptionVars?: Record<string, string | number>,
): Promise<any> {
  return trackFetch(description, () =>
    fetchJson(`${getJsonApiBase()}/vfs/JsonData/raw/${path}`), descriptionKey, descriptionVars, 'json')
}

export async function fetchMissionDetail(missionId: string): Promise<any> {
  return fetchJsonDataRaw(
    `Data/Json/MissionRuntimeAsset/${missionId}.json`,
    `正在调阅 任务 ${missionId}`,
    'api.fetchingMissionDetail',
    { missionId },
  )
}

export async function fetchMissionBrief(): Promise<any[]> {
  return trackFetch('正在调阅 任务摘要', () =>
    fetchJson(`${getJsonApiBase()}/vfs/JsonData/AllBrief/MissionRuntimeAsset`),
    'api.fetchingMissionBrief', undefined, 'json')
}

export async function fetchMapMusicList(locale: string = 'CN'): Promise<any[]> {
  return trackFetch('正在加载地图音频', () =>
    fetchJson(`${getApiBase()}/audios/music/maps?locale=${encodeURIComponent(locale)}`),
    'api.fetchingMapMusic')
}

export async function fetchMapMusicDetail(levelId: string, locale: string = 'CN'): Promise<any> {
  return trackFetch(`正在加载地图音频 ${levelId}`, () =>
    fetchJson(`${getApiBase()}/audios/music/maps/${encodeURIComponent(levelId)}?locale=${encodeURIComponent(locale)}`),
    'api.fetchingMapMusicDetail', { levelId })
}
