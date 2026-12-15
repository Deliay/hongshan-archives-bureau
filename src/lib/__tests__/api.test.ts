import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

type CdnState = { source: string; edgeBase: string; jsonBase: string }

const EDGE_BASE = 'https://edge.example.com'
const JSON_BASE = 'https://json.example.com'

const invalidateCdn = vi.fn()
let emitCdnChange: (state: CdnState) => void = () => {}

vi.mock('../cdn', () => ({
  onCdnChange: (listener: (state: CdnState) => void) => { emitCdnChange = listener },
  invalidateCdn: (...args: unknown[]) => invalidateCdn(...args),
}))

async function loadApi() {
  vi.resetModules()
  emitCdnChange = () => {}
  const mod = await import('../api')
  emitCdnChange({ source: 'auto', edgeBase: EDGE_BASE, jsonBase: JSON_BASE })
  return mod
}

describe('api source routing', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    invalidateCdn.mockReset()
    fetchMock.mockImplementation(async () => ({
      ok: true,
      text: async () => '[]',
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('routes table and i18n requests to the edge base', async () => {
    const api = await loadApi()

    await api.fetchTableAll('ItemTable')
    await api.fetchTableKeys('ItemTable')
    await api.fetchI18nLocales()
    await api.fetchTableDictAll('ItemTable', 'CN')

    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      `${EDGE_BASE}/table/ItemTable/all`,
      `${EDGE_BASE}/table/ItemTable`,
      `${EDGE_BASE}/i18n`,
      `${EDGE_BASE}/i18n/dict/CN/table/ItemTable/all`,
    ])
  })

  it('routes json data requests to the json base', async () => {
    const api = await loadApi()

    await api.fetchMissionList()
    await api.fetchMissionBrief()
    await api.fetchJsonDataRaw('Data/Json/Map/1.json')

    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      `${JSON_BASE}/vfs/JsonData/files/Data/Json/MissionRuntimeAsset`,
      `${JSON_BASE}/vfs/JsonData/AllBrief/MissionRuntimeAsset`,
      `${JSON_BASE}/vfs/JsonData/raw/Data/Json/Map/1.json`,
    ])
  })

  it('invalidates only the edge pool after three edge failures', async () => {
    const api = await loadApi()
    fetchMock.mockImplementation(async () => ({ ok: false, text: async () => '' }))

    for (let i = 0; i < 3; i++) {
      await expect(api.fetchTableAll('ItemTable')).rejects.toThrow()
    }

    expect(invalidateCdn).toHaveBeenCalledTimes(1)
    expect(invalidateCdn).toHaveBeenCalledWith(EDGE_BASE, 'edge')
  })

  it('invalidates only the json pool after three json failures', async () => {
    const api = await loadApi()
    fetchMock.mockImplementation(async () => ({ ok: false, text: async () => '' }))

    for (let i = 0; i < 3; i++) {
      await expect(api.fetchMissionList()).rejects.toThrow()
    }

    expect(invalidateCdn).toHaveBeenCalledTimes(1)
    expect(invalidateCdn).toHaveBeenCalledWith(JSON_BASE, 'json')
  })

  it('resets the failure counter on success', async () => {
    const api = await loadApi()
    fetchMock.mockImplementationOnce(async () => ({ ok: false, text: async () => '' }))
    fetchMock.mockImplementationOnce(async () => ({ ok: true, text: async () => '[]' }))
    fetchMock.mockImplementationOnce(async () => ({ ok: false, text: async () => '' }))
    fetchMock.mockImplementationOnce(async () => ({ ok: false, text: async () => '' }))

    await expect(api.fetchTableAll('ItemTable')).rejects.toThrow()
    await api.fetchTableAll('ItemTable')
    await expect(api.fetchTableAll('ItemTable')).rejects.toThrow()
    await expect(api.fetchTableAll('ItemTable')).rejects.toThrow()

    expect(invalidateCdn).not.toHaveBeenCalled()
  })

  it('switches bases when the source changes', async () => {
    const api = await loadApi()
    emitCdnChange({ source: 'https://other.example.com', edgeBase: 'https://other.example.com', jsonBase: 'https://other-json.example.com' })

    expect(api.getApiBase()).toBe('https://other.example.com')
    expect(api.getJsonApiBase()).toBe('https://other-json.example.com')
  })
})
