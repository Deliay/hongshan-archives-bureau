import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  resolveCdnBase,
  invalidateCdn,
  getCdnBase,
  getJsonCdnBase,
  getSource,
  getSourceState,
  onCdnChange,
  setSource,
  sourceLabel,
  fetchSourceVersions,
  getSourceVersions,
  parseSourceVersion,
  CDN_LIST,
  DIRECT_BASE,
  ENDFIELD_ASSETS_BASE,
  MIRROR_LIST,
  SOURCE_AUTO,
  resetCdnForTest,
} from '../cdn'

const SAME_VERSION = 'initial_12641590-7_main_12641590-7'

function delayFor(delays: number[], versions: Record<string, string> = {}) {
  return async (url: string) => {
    const base = CDN_LIST.find((n) => url.startsWith(n))
    const nodeIndex = base ? CDN_LIST.indexOf(base) : -1
    const delay = delays[nodeIndex] ?? 100
    await new Promise((r) => setTimeout(r, delay))
    return { ok: true, text: async () => (base && versions[base]) || SAME_VERSION }
  }
}

describe('cdn', () => {
  const fetchMock = vi.fn()
  let store: Record<string, string> = {}
  const localStorageMock = {
    getItem: vi.fn((key: string): string | null => store[key] ?? null),
    setItem: vi.fn((key: string, value: string): void => { store[key] = value }),
    removeItem: vi.fn((key: string): void => { delete store[key] }),
    clear: vi.fn((): void => { store = {} }),
    get length() { return Object.keys(store).length },
    key: vi.fn((index: number): string | null => Object.keys(store)[index] ?? null),
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('localStorage', localStorageMock)
    vi.stubGlobal('performance', { now: vi.fn(() => Date.now()) })
    fetchMock.mockReset()
    store = {}
    localStorageMock.getItem.mockReset()
    localStorageMock.getItem.mockImplementation((key: string): string | null => store[key] ?? null)
    localStorageMock.setItem.mockReset()
    localStorageMock.setItem.mockImplementation((key: string, value: string): void => { store[key] = value })
    localStorageMock.removeItem.mockReset()
    localStorageMock.removeItem.mockImplementation((key: string): void => { delete store[key] })
    resetCdnForTest()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('resolveCdnBase', () => {
    it('should select fastest source when no memory', async () => {
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      const base = await resolveCdnBase()
      expect(base).toBe(DIRECT_BASE)
      expect(getCdnBase()).toBe(DIRECT_BASE)
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[1])
      expect(getSource()).toBe(SOURCE_AUTO)
    })

    it('applies a 2x latency factor to endfield-assets during auto selection', async () => {
      fetchMock.mockImplementation(delayFor([150, 400, 500, 100, 600]))

      const base = await resolveCdnBase()
      expect(base).toBe(MIRROR_LIST[0])
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[0])
    })

    it('selects endfield-assets only when other sources are more than 2x slower', async () => {
      fetchMock.mockImplementation(delayFor([300, 500, 700, 100, 800]))

      const base = await resolveCdnBase()
      expect(base).toBe(ENDFIELD_ASSETS_BASE)
      expect(getJsonCdnBase()).toBe(ENDFIELD_ASSETS_BASE)
    })

    it('prefers the highest source version over lower latency', async () => {
      const versions = {
        [MIRROR_LIST[0]]: 'initial_100-0_main_100-0',
        [MIRROR_LIST[1]]: 'initial_50-0_main_50-0',
        [MIRROR_LIST[2]]: 'initial_60-0_main_60-0',
        [ENDFIELD_ASSETS_BASE]: 'initial_70-0_main_70-0',
        [DIRECT_BASE]: 'initial_200-0_main_200-0',
      }
      fetchMock.mockImplementation(delayFor([50, 1, 1, 1, 50], versions))

      const base = await resolveCdnBase()
      expect(base).toBe(DIRECT_BASE)
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[0])
    })

    it('breaks equal a+c version ties by b+d before latency', async () => {
      const versions = {
        [MIRROR_LIST[0]]: 'initial_100-1_main_100-1',
        [MIRROR_LIST[1]]: 'initial_150-5_main_50-5',
        [MIRROR_LIST[2]]: 'initial_50-0_main_50-0',
        [ENDFIELD_ASSETS_BASE]: 'initial_60-0_main_60-0',
        [DIRECT_BASE]: 'initial_100-2_main_100-2',
      }
      fetchMock.mockImplementation(delayFor([10, 50, 10, 10, 1], versions))

      const base = await resolveCdnBase()
      expect(base).toBe(MIRROR_LIST[1])
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[1])
    })

    it('ignores sources with an unparseable version when others have valid versions', async () => {
      const versions = {
        [MIRROR_LIST[0]]: 'not-a-version',
      }
      fetchMock.mockImplementation(delayFor([1, 50, 50, 50, 50], versions))

      await resolveCdnBase()
      expect(getCdnBase()).toBe(MIRROR_LIST[1])
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[1])
    })

    it('should never route json to the direct source', async () => {
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      await resolveCdnBase()
      expect(getJsonCdnBase()).not.toBe(DIRECT_BASE)
      expect(MIRROR_LIST).toContain(getJsonCdnBase())
    })

    it('should use remembered source state if valid', async () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key !== 'cdn:selected') return null
        return JSON.stringify({
          source: SOURCE_AUTO,
          edgeBase: MIRROR_LIST[2],
          jsonBase: MIRROR_LIST[3],
          version: 2,
          expiresAt: Date.now() + 3600000,
        })
      })

      const base = await resolveCdnBase()
      expect(base).toBe(MIRROR_LIST[2])
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[3])
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('should re-probe if memory expired', async () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key !== 'cdn:selected') return null
        return JSON.stringify({
          source: SOURCE_AUTO,
          edgeBase: MIRROR_LIST[2],
          jsonBase: MIRROR_LIST[2],
          version: 2,
          expiresAt: Date.now() - 1000,
        })
      })
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      await resolveCdnBase()
      expect(fetchMock).toHaveBeenCalled()
      expect(getCdnBase()).toBe(DIRECT_BASE)
    })

    it('should re-probe if memory has invalid edge base', async () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key !== 'cdn:selected') return null
        return JSON.stringify({
          source: SOURCE_AUTO,
          edgeBase: 'https://invalid.example.com',
          jsonBase: MIRROR_LIST[0],
          version: 2,
          expiresAt: Date.now() + 3600000,
        })
      })
      fetchMock.mockImplementation(async () => ({ ok: true, text: async () => SAME_VERSION }))

      await resolveCdnBase()
      expect(fetchMock).toHaveBeenCalled()
    })

    it('should re-probe if remembered state belongs to another source', async () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key !== 'cdn:selected') return null
        return JSON.stringify({
          source: DIRECT_BASE,
          edgeBase: MIRROR_LIST[0],
          jsonBase: MIRROR_LIST[0],
          version: 2,
          expiresAt: Date.now() + 3600000,
        })
      })
      fetchMock.mockImplementation(async () => ({ ok: true, text: async () => SAME_VERSION }))

      await resolveCdnBase()
      expect(fetchMock).toHaveBeenCalled()
    })

    it('should fallback to default if all sources fail', async () => {
      fetchMock.mockRejectedValue(new Error('network error'))

      const base = await resolveCdnBase()
      expect(base).toBe(MIRROR_LIST[0])
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[0])
    })

    it('should handle localStorage errors gracefully', async () => {
      localStorageMock.setItem.mockImplementation(() => {
        throw new Error('quota exceeded')
      })
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      const base = await resolveCdnBase()
      expect(base).toBe(DIRECT_BASE)
    })

    it('should only probe once for concurrent calls', async () => {
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      const [, , p3] = await Promise.all([
        resolveCdnBase(),
        resolveCdnBase(),
        resolveCdnBase(),
      ])

      expect(p3).toBe(DIRECT_BASE)
      expect(fetchMock).toHaveBeenCalledTimes(CDN_LIST.length)
    })
  })

  describe('setSource', () => {
    it('should pin the direct source for edge requests and probe only mirrors for json', async () => {
      fetchMock.mockImplementation(delayFor([300, 20, 100, 200, 10]))

      const base = await setSource(DIRECT_BASE)
      expect(base).toBe(DIRECT_BASE)
      expect(getCdnBase()).toBe(DIRECT_BASE)
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[1])
      expect(fetchMock).toHaveBeenCalledTimes(MIRROR_LIST.length)
    })

    it('should pin a mirror for both edge and json without probing', async () => {
      const base = await setSource(MIRROR_LIST[2])
      expect(base).toBe(MIRROR_LIST[2])
      expect(getCdnBase()).toBe(MIRROR_LIST[2])
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[2])
      expect(getSource()).toBe(MIRROR_LIST[2])
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('should fallback to auto for unknown source', async () => {
      fetchMock.mockImplementation(delayFor([100, 20, 300, 400, 10]))

      const base = await setSource('https://unknown.example.com')
      expect(getSource()).toBe(SOURCE_AUTO)
      expect(base).toBe(DIRECT_BASE)
    })

    it('should clear memory and persist the choice', async () => {
      await setSource(MIRROR_LIST[0])
      expect(localStorageMock.setItem).toHaveBeenCalledWith('cdn:source', MIRROR_LIST[0])
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('cdn:selected')
    })

    it('should reuse the remembered state of the same source', async () => {
      await setSource(DIRECT_BASE)
      const stored = localStorageMock.getItem('cdn:selected')
      expect(stored).toBeTruthy()
      expect(JSON.parse(stored as string).edgeBase).toBe(DIRECT_BASE)
    })

    it('should ignore an in-flight auto resolution superseded by a manual choice', async () => {
      fetchMock.mockImplementation(delayFor([50, 50, 50, 50, 300]))
      const pending = resolveCdnBase()

      fetchMock.mockImplementation(delayFor([10, 10, 10, 10, 10]))
      await setSource(DIRECT_BASE)
      await pending

      expect(getCdnBase()).toBe(DIRECT_BASE)
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[0])
      expect(getSource()).toBe(DIRECT_BASE)
    })
  })

  describe('invalidateCdn', () => {
    it('should clear memory and re-probe', async () => {
      fetchMock.mockImplementation(async () => ({ ok: true, text: async () => SAME_VERSION }))

      await resolveCdnBase()
      fetchMock.mockClear()

      invalidateCdn(CDN_LIST[0])
      expect(localStorageMock.removeItem).toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalled()
    })

    it('should exclude specified source', async () => {
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      invalidateCdn(DIRECT_BASE)
      const base = await resolveCdnBase()
      expect(base).not.toBe(DIRECT_BASE)
      expect(base).toBe(MIRROR_LIST[1])
    })

    it('should not switch away from a manually pinned source', async () => {
      await setSource(MIRROR_LIST[0])
      fetchMock.mockClear()

      invalidateCdn(MIRROR_LIST[0])
      expect(fetchMock).not.toHaveBeenCalled()
      expect(getCdnBase()).toBe(MIRROR_LIST[0])
    })

    it('should re-probe mirrors for json failures when pinned to the direct source', async () => {
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))
      await setSource(DIRECT_BASE)
      fetchMock.mockClear()

      invalidateCdn(MIRROR_LIST[1], 'json')
      await resolveCdnBase()
      expect(getCdnBase()).toBe(DIRECT_BASE)
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[0])
    })

    it('should keep the edge source when only json is invalidated in auto mode', async () => {
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))
      await resolveCdnBase()
      fetchMock.mockClear()

      invalidateCdn(MIRROR_LIST[1], 'json')
      await resolveCdnBase()

      expect(getCdnBase()).toBe(DIRECT_BASE)
      expect(getJsonCdnBase()).toBe(MIRROR_LIST[0])
      expect(fetchMock).toHaveBeenCalledTimes(MIRROR_LIST.length)
    })
  })

  describe('onCdnChange', () => {
    it('should notify listeners with the resolved state', async () => {
      const listener = vi.fn()
      onCdnChange(listener)
      fetchMock.mockImplementation(delayFor([100, 50, 200, 300, 10]))

      await resolveCdnBase()
      expect(listener).toHaveBeenCalledWith({
        source: SOURCE_AUTO,
        edgeBase: DIRECT_BASE,
        jsonBase: MIRROR_LIST[1],
      })
    })
  })

  describe('sourceLabel', () => {
    it('should expose a short label for known sources', () => {
      expect(sourceLabel('https://cn.endfield.fffdan.com')).toBe('cn')
      expect(sourceLabel('https://endfield-assets.fffdan.com')).toBe('endfield-assets')
      expect(sourceLabel(DIRECT_BASE)).toBe('ef-direct')
      expect(sourceLabel('https://unknown.example.com')).toBe('unknown.example.com')
    })
  })

  describe('source versions', () => {
    it('parses initial-main versions into sortable sums', () => {
      expect(parseSourceVersion('initial_12641590-7_main_12641590-7')).toEqual({
        primary: 25283180,
        secondary: 14,
      })
      expect(parseSourceVersion('  initial_10-2_main_3-4  ')).toEqual({
        primary: 13,
        secondary: 6,
      })
      expect(parseSourceVersion('invalid')).toBeNull()
    })

    it('fetches and caches versions for all sources', async () => {
      const versions = {
        [MIRROR_LIST[0]]: 'initial_1-2_main_3-4',
        [MIRROR_LIST[1]]: 'initial_5-6_main_7-8',
        [MIRROR_LIST[2]]: 'initial_9-10_main_11-12',
        [ENDFIELD_ASSETS_BASE]: 'initial_13-14_main_15-16',
        [DIRECT_BASE]: 'initial_17-18_main_19-20',
      }
      fetchMock.mockImplementation(delayFor([1, 1, 1, 1, 1], versions))

      const result = await fetchSourceVersions()
      expect(result).toEqual(versions)
      expect(getSourceVersions()).toEqual(versions)
    })

    it('omits sources whose version request fails', async () => {
      fetchMock.mockImplementation(async (url: string) => {
        if (url.startsWith(MIRROR_LIST[0])) throw new Error('network')
        return { ok: true, text: async () => SAME_VERSION }
      })

      const result = await fetchSourceVersions()
      expect(result[MIRROR_LIST[0]]).toBeUndefined()
      expect(result[DIRECT_BASE]).toBe(SAME_VERSION)
    })
  })

  describe('getSourceState', () => {
    it('should expose the current state without leaking the internal object', async () => {
      fetchMock.mockImplementation(async () => ({ ok: true, text: async () => SAME_VERSION }))
      await resolveCdnBase()

      const state = getSourceState()
      state.edgeBase = 'https://mutated.example.com'
      expect(getCdnBase()).not.toBe('https://mutated.example.com')
    })
  })
})
