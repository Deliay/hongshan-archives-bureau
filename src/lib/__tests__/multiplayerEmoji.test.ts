import { describe, it, expect } from 'vitest'
import { adaptMultiplayerEmojis, buildCommvoVoId, extractOperatorShortName } from '../adapter'

describe('operator commvo helpers', () => {
  it('extracts shortName from charId', () => {
    expect(extractOperatorShortName('chr_0005_chen')).toBe('chen')
    expect(extractOperatorShortName('chr_0003_endminf')).toBe('endminf')
    expect(extractOperatorShortName('chr_0002_endminm')).toBe('endminm')
    expect(extractOperatorShortName('invalid')).toBe('')
  })

  it('builds commvo voId', () => {
    expect(buildCommvoVoId('chr_0005_chen', 'positive_05')).toBe('au_dlg_commvo_chen_positive_05')
    expect(buildCommvoVoId('chr_0003_endminf', 'laugh_03')).toBe('au_dlg_commvo_endminf_laugh_03')
    expect(buildCommvoVoId('chr_0005_chen', '')).toBe('')
    expect(buildCommvoVoId('invalid', 'positive_05')).toBe('')
  })
})

describe('adaptMultiplayerEmojis', () => {
  const tabRaw = {
    tab_b: { emojiTabId: 'tab_b', sortId: 2, emojiIds: ['emojiId_002'] },
    tab_a: { emojiTabId: 'tab_a', sortId: 1, emojiIds: ['emojiId_001', 'emojiId_002'] },
  }
  const infoRaw = {
    emojiId_001: {
      emojiId: 'emojiId_001',
      emojiIcon: 'multiplayer_emoji_001',
      emojiDesc: { id: '1001', text: '' },
      interjectionIds: ['positive_05'],
      sortId: 1,
    },
    emojiId_002: {
      emojiId: 'emojiId_002',
      emojiIcon: 'multiplayer_emoji_002',
      emojiDesc: { id: '1002', text: '' },
      interjectionIds: ['laugh_03', 'praise_01'],
      sortId: 2,
    },
  }

  it('follows tab sort order, dedupes ids, resolves i18n and builds voIds', () => {
    const result = adaptMultiplayerEmojis(tabRaw, infoRaw, { '1001': '你好', '1002': '厉害啊' }, 'chr_0005_chen')
    expect(result.map(e => e.id)).toEqual(['emojiId_001', 'emojiId_002'])
    expect(result[0]).toEqual({
      id: 'emojiId_001',
      name: '你好',
      iconUrl: 'https://endfield-assets.fffdan.com/vfs/Bundle/file/assets/beyond/dynamicassets/gameplay/ui/sprites/multiplayer/emoji/multiplayer_emoji_001.png',
      interjectionIds: ['positive_05'],
      voIds: ['au_dlg_commvo_chen_positive_05'],
    })
    expect(result[1].voIds).toEqual([
      'au_dlg_commvo_chen_laugh_03',
      'au_dlg_commvo_chen_praise_01',
    ])
  })

  it('falls back to info sortId when tabs are empty', () => {
    const result = adaptMultiplayerEmojis({}, infoRaw, {}, 'chr_0005_chen')
    expect(result.map(e => e.id)).toEqual(['emojiId_001', 'emojiId_002'])
  })

  it('uses raw text when i18n entry is absent and skips unknown ids', () => {
    const result = adaptMultiplayerEmojis(
      { tab: { emojiIds: ['missing', 'emojiId_001'] } },
      { emojiId_001: { emojiId: 'emojiId_001', emojiIcon: 'icon', emojiDesc: { text: '文本' }, interjectionIds: [] } },
      {},
      'chr_0005_chen',
    )
    expect(result).toHaveLength(1)
    expect(result[0].name).toBe('文本')
    expect(result[0].voIds).toEqual([])
  })
})
