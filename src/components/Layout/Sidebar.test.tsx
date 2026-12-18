import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LocaleProvider } from '../../lib/locale'
import { I18nProvider } from '../../i18n'
import Sidebar from './Sidebar'
import { DIRECT_BASE, MIRROR_LIST, setSource } from '../../lib/cdn'

const cdnMocks = vi.hoisted(() => ({
  fetchSourceVersions: vi.fn(),
  getSourceVersions: vi.fn(),
  getSourceState: vi.fn(),
}))

vi.mock('../../hooks/useData', () => ({
  useI18nLocales: () => ({ data: ['CN', 'EN', 'JP', 'MX', 'TH'], loading: false, error: null, refetch: vi.fn() }),
}))

vi.mock('../../lib/cdn', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/cdn')>()
  return {
    ...actual,
    setSource: vi.fn(async () => ''),
    fetchSourceVersions: cdnMocks.fetchSourceVersions,
    getSourceVersions: cdnMocks.getSourceVersions,
    getSourceState: cdnMocks.getSourceState,
  }
})

const SOURCE_VERSIONS: Record<string, string> = {
  [MIRROR_LIST[0]]: 'initial_12641590-7_main_12641590-7',
  [MIRROR_LIST[1]]: 'initial_12641590-6_main_12641590-7',
  [MIRROR_LIST[2]]: 'initial_12641590-5_main_12641590-7',
  [MIRROR_LIST[3]]: 'initial_12641590-4_main_12641590-7',
  [DIRECT_BASE]: 'initial_12641590-3_main_12641590-7',
}

const NAV_GROUPS_CN = [
  { label: '终末地档案', items: ['干员', '干员种族', '干员阵营', '武器图鉴', '装备图鉴'] },
  { label: '世界档案', items: ['威胁图鉴', '道具材料', '工厂系统'] },
  { label: '大事记', items: ['档案搜索', '剧情纪事', '活动档案'] },
]

const NAV_GROUPS_EN = [
  { label: 'Endfield Files', items: ['Operators', 'Operator Races', 'Operator Factions', 'Weapon Files', 'Gear Files'] },
  { label: 'World Files', items: ['Threat Files', 'Item Files', 'Factory System'] },
  { label: 'Chronicle', items: ['Archive Search', 'Story Chronicle', 'Activity Archive'] },
]

function renderSidebar(locale = 'CN', initialEntries: string[] = ['/archive']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <LocaleProvider>
        <I18nProvider locale={locale}>
          <Sidebar />
        </I18nProvider>
      </LocaleProvider>
    </MemoryRouter>
  )
}

describe('Sidebar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cdnMocks.getSourceState.mockReturnValue({
      source: 'auto',
      edgeBase: DIRECT_BASE,
      jsonBase: MIRROR_LIST[0],
    })
    cdnMocks.getSourceVersions.mockReturnValue({})
    cdnMocks.fetchSourceVersions.mockResolvedValue(SOURCE_VERSIONS)
  })

  afterEach(() => {
    cleanup()
  })

  it('renders all group labels and navigation links in CN', () => {
    renderSidebar('CN')
    for (const group of NAV_GROUPS_CN) {
      expect(screen.getByText(group.label)).toBeTruthy()
      for (const item of group.items) {
        expect(screen.getByRole('link', { name: item })).toBeTruthy()
      }
    }
  })

  it('renders all group labels and navigation links in EN', () => {
    renderSidebar('EN')
    for (const group of NAV_GROUPS_EN) {
      const labels = screen.getAllByText(group.label)
      expect(labels.length).toBeGreaterThanOrEqual(1)
      for (const item of group.items) {
        const links = screen.queryAllByRole('link', { name: item })
        expect(links.length).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('hides geography, map, Baker and updates entries', () => {
    renderSidebar('CN')
    for (const hidden of ['地理档案', '地区地理', '地图', 'Baker', '更新日志']) {
      expect(screen.queryByRole('link', { name: hidden })).toBeNull()
      expect(screen.queryByText(hidden)).toBeNull()
    }
  })

  it('group labels are not interactive', () => {
    renderSidebar('CN')
    for (const group of NAV_GROUPS_CN) {
      const label = screen.getByText(group.label)
      expect(label.tagName).toBe('DIV')
      expect(label.getAttribute('role')).not.toBe('button')
    }
  })

  it('highlights active link based on current path', () => {
    renderSidebar('CN', ['/archive/weapons'])
    const activeLink = screen.getByRole('link', { name: '武器图鉴' })
    expect(activeLink.className).toContain('text-archive-gold')
    expect(activeLink.className).toContain('bg-archive-gold/10')
  })

  it('does not highlight inactive links', () => {
    renderSidebar('CN', ['/archive/weapons'])
    const inactiveLink = screen.getByRole('link', { name: '干员' })
    expect(inactiveLink.className).not.toContain('text-archive-gold')
    expect(inactiveLink.className).not.toContain('bg-archive-gold/10')
  })

  it('renders the source selector with auto as default and shows the auto-selected source', () => {
    renderSidebar('CN')
    expect(screen.getByText('源站')).toBeTruthy()
    expect(screen.getByText('自动 · ef-direct')).toBeTruthy()
  })

  it('lists every source with version on the second line and applies the selected one', async () => {
    renderSidebar('CN')
    fireEvent.click(screen.getByRole('button', { name: /源站/ }))

    expect(cdnMocks.fetchSourceVersions).toHaveBeenCalledTimes(1)
    for (const label of ['自动 · ef-direct', 'cn', 'cn2', 'cn3', 'endfield-assets', 'ef-direct']) {
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1)
    }
    await waitFor(() => {
      for (const version of Object.values(SOURCE_VERSIONS)) {
        expect(screen.getAllByText(version).length).toBeGreaterThanOrEqual(1)
      }
    })

    fireEvent.click(screen.getByRole('button', { name: 'ef-direct' }))
    expect(setSource).toHaveBeenCalledWith('https://ef-direct.edge.fffdan.com')
    expect(screen.queryByRole('button', { name: 'cn' })).toBeNull()
  })
})
