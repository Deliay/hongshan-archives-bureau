import { describe, it, expect } from 'vitest'
import { adaptEquip, adaptSuit, adaptEquipFormula, adaptOperator, adaptMusicAlbums, adaptMapMusicList, adaptMapMusicDetail } from '../adapter'

describe('adaptEquip', () => {
  const mockItemRaw: Record<string, any> = {
    'item_equip_001': {
      name: { id: 100, text: 'Test Armor' },
      desc: { id: 101, text: 'A test armor' },
      decoDesc: { id: 102, text: 'Lore text' },
      iconId: 'icon_equip_001',
      rarity: 5,
      obtainWayIds: ['way1'],
    },
  }
  const mockI18n: Record<string, string> = {
    '100': '测试护甲',
    '101': '一件测试护甲',
    '102': '背景故事',
  }

  it('should use itemId as id', () => {
    const raw = { itemId: 'item_equip_001', partType: 0 }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.id).toBe('item_equip_001')
  })

  it('should fallback to $key when itemId is missing', () => {
    const raw = { $key: 'fallback_key', partType: 0 }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.id).toBe('fallback_key')
  })

  it('should handle undefined raw gracefully', () => {
    const result = adaptEquip(undefined, mockItemRaw, mockI18n)
    expect(result.id).toBe('')
    expect(result.name).toBe('')
    expect(result.attrs).toEqual([])
    expect(result.baseAttr).toBeNull()
  })

  it('should resolve i18n name from ItemTable', () => {
    const raw = { itemId: 'item_equip_001', partType: 1 }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.name).toBe('测试护甲')
  })

  it('should parse base attribute', () => {
    const raw = {
      itemId: 'item_equip_001',
      partType: 0,
      displayBaseAttrModifier: { attrType: 39, attrValue: 100, modifierType: 5 },
    }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.baseAttr).toEqual({ attrType: 39, value: 100, enhancedValues: [], modifierType: 5, compositeAttr: '' })
  })

  it('should parse display attributes with enhancedValues', () => {
    const raw = {
      itemId: 'item_equip_001',
      partType: 0,
      displayAttrModifiers: [
        { attrType: 10, attrValue: 32, enhancedAttrValues: [35, 38, 41], modifierType: 5 },
      ],
    }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.attrs).toHaveLength(1)
    expect(result.attrs[0]).toEqual({ attrType: 10, value: 32, enhancedValues: [35, 38, 41], modifierType: 5, compositeAttr: '' })
  })

  it('should handle suitID field', () => {
    const raw = { itemId: 'item_equip_001', suitID: 'suit_001', partType: 2 }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.suitId).toBe('suit_001')
  })

  it('should default suitId to empty string when missing', () => {
    const raw = { itemId: 'item_equip_001', partType: 0 }
    const result = adaptEquip(raw, mockItemRaw, mockI18n)
    expect(result.suitId).toBe('')
  })
})

describe('adaptSuit', () => {
  it('should read suitID from list[0]', () => {
    const raw = {
      equipList: ['eq1', 'eq2'],
      list: [{ suitID: 'suit_abc', suitName: { text: 'Test Suit' }, suitLogoName: 'logo_abc', equipCnt: 3, skillID: 'skill_1', skillLv: 1 }],
    }
    const result = adaptSuit(raw)
    expect(result.id).toBe('suit_abc')
  })

  it('should fallback to $key when list[0].suitID is missing', () => {
    const raw = {
      $key: 'suit_key',
      equipList: ['eq1'],
      list: [{ equipCnt: 2, skillID: 'skill_2', skillLv: 1 }],
    }
    const result = adaptSuit(raw)
    expect(result.id).toBe('suit_key')
  })

  it('should read logoName from list[0].suitLogoName', () => {
    const raw = {
      equipList: [],
      list: [{ suitLogoName: 'my_logo', suitID: 's1' }],
    }
    const result = adaptSuit(raw)
    expect(result.logoName).toBe('my_logo')
  })

  it('should default logoName to empty when missing', () => {
    const raw = { equipList: [], list: [{}] }
    const result = adaptSuit(raw)
    expect(result.logoName).toBe('')
  })

  it('should parse effects from list', () => {
    const raw = {
      equipList: ['eq1'],
      list: [
        { equipCnt: 2, skillID: 'sk1', skillLv: 1 },
        { equipCnt: 4, skillID: 'sk2', skillLv: 2 },
      ],
    }
    const result = adaptSuit(raw)
    expect(result.effects).toHaveLength(2)
    expect(result.effects[0]).toEqual({ equipCnt: 2, skillId: 'sk1', skillLv: 1 })
    expect(result.effects[1]).toEqual({ equipCnt: 4, skillId: 'sk2', skillLv: 2 })
  })

  it('should resolve suit name from i18n', () => {
    const raw = {
      equipList: [],
      list: [{ suitID: 's1', suitName: { id: 500 } }],
    }
    const i18n = { '500': '套组名称' }
    const result = adaptSuit(raw, i18n)
    expect(result.name).toBe('套组名称')
  })
})

describe('adaptEquipFormula', () => {
  it('should map chains to RecipeEntry with chainId', () => {
    const formula = { formulaId: 'f1', level: 'T4', unlockType: 0, unlockKey: '' }
    const chains = [
      { chainId: 'c1', isDefault: true, costItemId: ['m1', 'm2'], costItemNum: [10, 5], costGoldId: 'gold', costGoldNum: 100 },
      { chainId: 'c2', isDefault: false, costItemId: ['m3'], costItemNum: [20], costGoldId: 'gold', costGoldNum: 200 },
    ]
    const result = adaptEquipFormula(formula, chains)
    expect(result).toHaveLength(2)
    expect(result[0].chainId).toBe('c1')
    expect(result[0].isDefault).toBe(true)
    expect(result[0].materials).toEqual([{ itemId: 'm1', count: 10 }, { itemId: 'm2', count: 5 }])
    expect(result[0].goldId).toBe('gold')
    expect(result[0].goldCount).toBe(100)
    expect(result[1].chainId).toBe('c2')
    expect(result[1].isDefault).toBe(false)
  })

  it('should handle boolean isDefault correctly', () => {
    const formula = { formulaId: 'f2', level: 'T3' }
    const chains = [
      { chainId: 'c3', isDefault: false },
      { chainId: 'c4', isDefault: true },
    ]
    const result = adaptEquipFormula(formula, chains)
    expect(result[0].isDefault).toBe(false)
    expect(result[1].isDefault).toBe(true)
  })

  it('should handle numeric isDefault (truthy/falsy)', () => {
    const formula = { formulaId: 'f3', level: 'T2' }
    const chains = [
      { chainId: 'c5', isDefault: 0 },
      { chainId: 'c6', isDefault: 1 },
    ]
    const result = adaptEquipFormula(formula, chains)
    expect(result[0].isDefault).toBe(false)
    expect(result[1].isDefault).toBe(true)
  })

  it('should handle empty materials and gold', () => {
    const formula = { formulaId: 'f4', level: 'T1' }
    const chains = [{ chainId: 'c7', isDefault: true }]
    const result = adaptEquipFormula(formula, chains)
    expect(result[0].materials).toEqual([])
    expect(result[0].goldId).toBe('')
    expect(result[0].goldCount).toBe(0)
  })

  it('should handle numeric chainId', () => {
    const formula = { formulaId: 'f6', level: 'T4' }
    const chains = [
      { chainId: 4000, isDefault: true, costItemId: ['m1'], costItemNum: [10] },
      { chainId: 4001, isDefault: false, costItemId: ['m2'], costItemNum: [5] },
    ]
    const result = adaptEquipFormula(formula, chains)
    expect(result[0].chainId).toBe(4000)
    expect(result[1].chainId).toBe(4001)
  })

  it('should pass through unlockType and unlockKey', () => {
    const formula = { formulaId: 'f5', level: 'T0', unlockType: 2, unlockKey: 'mission_123' }
    const chains = [{ chainId: 'c8' }]
    const result = adaptEquipFormula(formula, chains)
    expect(result[0].unlockType).toBe(2)
    expect(result[0].unlockKey).toBe('mission_123')
  })
})

describe('adaptOperator voiceLines', () => {
  it('should map voiceIndex, unlockType, unlockValue, voId from raw profileVoice', () => {
    const raw = {
      charId: 'chr_test',
      name: { text: 'Test' },
      profession: 1,
      charTypeId: 'fire',
      rarity: 5,
      mainAttrType: 1,
      subAttrType: 2,
      profileVoice: [
        {
          id: 'v1',
          voiceIndex: 0,
          voiceTitle: { id: 100, text: 'Greeting' },
          voiceDesc: { id: 101, text: 'Hello!' },
          unlockType: 0,
          unlockValue: 0,
          voId: 'vo_001',
        },
        {
          id: 'v2',
          voiceIndex: 3,
          voiceTitle: { id: 200, text: 'Trust' },
          voiceDesc: { id: 201, text: 'We are friends.' },
          unlockType: 4,
          unlockValue: 100,
          voId: 'vo_002',
        },
      ],
    }
    const i18n = { '100': '问候', '101': '你好！', '200': '信赖', '201': '我们是朋友。' }
    const result = adaptOperator(raw, i18n)
    expect(result.voiceLines).toHaveLength(2)
    expect(result.voiceLines[0]).toEqual({
      title: '问候',
      text: '你好！',
      voiceIndex: 0,
      unlockType: 0,
      unlockValue: 0,
      voId: 'vo_001',
    })
    expect(result.voiceLines[1]).toEqual({
      title: '信赖',
      text: '我们是朋友。',
      voiceIndex: 3,
      unlockType: 4,
      unlockValue: 100,
      voId: 'vo_002',
    })
  })

  it('should default missing voice fields gracefully', () => {
    const raw = {
      charId: 'chr_test2',
      name: { text: 'Test2' },
      profession: 1,
      charTypeId: 'ice',
      rarity: 3,
      profileVoice: [
        { voiceTitle: { text: 'Title' }, voiceDesc: { text: 'Desc' } },
      ],
    }
    const result = adaptOperator(raw)
    expect(result.voiceLines[0]).toEqual({
      title: 'Title',
      text: 'Desc',
      voiceIndex: 0,
      unlockType: 0,
      unlockValue: 0,
      voId: '',
    })
  })
})


describe('adaptMusicAlbums', () => {
  it('按 order 排序专辑，按 musicList 排序曲目，名称来自 ItemTable 字典', () => {
    const rawAlbums = {
      b: { albumId: 'b', albumName: { id: '9007199254740993001', text: '' }, icon: 'icon_b', order: 2 },
      a: { albumId: 'a', albumName: { id: '9007199254740993002', text: '' }, icon: 'icon_a', order: 1 },
    }
    const rawAlbumMusic = { a: { musicList: ['m2', 'm1', 'm_missing'] } }
    const rawMusic = {
      m1: { id: 'm1', duration: 100, order: 2, albumId: 'a' },
      m2: { id: 'm2', duration: 200, order: 1, albumId: 'a' },
    }
    const albumI18n = { '9007199254740993001': '专辑B', '9007199254740993002': '专辑A' }
    const itemMap = { m1: { name: { id: 11, text: '' }, iconId: 'item_spaceship_music' }, m2: { name: { id: 22, text: '' } } }
    const itemI18n = { '11': '曲目一', '22': '曲目二' }
    const result = adaptMusicAlbums(rawAlbums, rawAlbumMusic, rawMusic, albumI18n, itemMap, itemI18n)
    expect(result.map(a => a.id)).toEqual(['a', 'b'])
    expect(result[0].name).toBe('专辑A')
    expect(result[0].tracks.map(t => t.id)).toEqual(['m2', 'm1'])
    expect(result[0].tracks[0].name).toBe('曲目二')
    expect(result[0].tracks[1].iconUrl).toContain('itemicon/item_spaceship_music.png')
  })

  it('ItemTable 条目缺失时曲目名回退为 id', () => {
    const result = adaptMusicAlbums(
      { a: { albumId: 'a', albumName: { text: '' }, icon: 'i', order: 1 } },
      { a: { musicList: ['m1'] } },
      { m1: { id: 'm1', duration: 60, order: 1, albumId: 'a' } },
      {}, {}, {},
    )
    expect(result[0].tracks[0].name).toBe('m1')
    expect(result[0].name).toBe('a')
  })
})

describe('adaptMapMusicList', () => {
  it('只保留 WemCount > 0 的地图并规范化字段', () => {
    const result = adaptMapMusicList([
      { LevelId: 'empty', LevelName: '空', WemCount: 0 },
      { LevelId: 'base01_lv001', LevelName: '帝江号', WemCount: 20 },
      { LevelId: 'no_name', LevelName: null, WemCount: 3 },
    ])
    expect(result).toEqual([
      { levelId: 'base01_lv001', levelName: '帝江号', wemCount: 20 },
      { levelId: 'no_name', levelName: 'no_name', wemCount: 3 },
    ])
  })

  it('非数组输入返回空数组', () => {
    expect(adaptMapMusicList(null as any)).toEqual([])
  })
})

describe('adaptMapMusicDetail', () => {
  const MODE_LABELS: Record<string, string> = { exploring: '探索', combat: '战斗', unknown: 'Unknown' }
  const translateMode = (mode: string) => MODE_LABELS[mode] ?? mode

  it('解析 SpaceshipMusic（名称取 ItemTable i18n）与 modes 曲目', () => {
    const raw = {
      LevelId: 'base01_lv001',
      LevelName: '帝江号',
      SpaceshipMusic: { ItemId: 'item_music_fac_dijiang', Name: 'fallback', Duration: 122, WemId: 925010261 },
      Modes: [
        { Mode: 'exploring', AllWemIds: [155524843, 925010261] },
        { Mode: 'combat', AllWemIds: [134571223] },
        { Mode: 'empty_mode', AllWemIds: [] },
      ],
    }
    const item = { name: { id: '5977117450504593849', text: '' }, iconId: 'item_spaceship_music' }
    const result = adaptMapMusicDetail(raw, item, { '5977117450504593849': '空天视线' }, translateMode)
    expect(result.levelId).toBe('base01_lv001')
    expect(result.levelName).toBe('帝江号')
    expect(result.spaceship).toEqual({
      id: 'map:base01_lv001:spaceship:925010261',
      wemId: 925010261,
      name: '空天视线',
      duration: 122,
      iconUrl: expect.stringContaining('itemicon/item_spaceship_music.png'),
      iconType: 'spaceship',
    })
    expect(result.modes).toHaveLength(2)
    expect(result.modes[0].mode).toBe('exploring')
    expect(result.modes[0].label).toBe('探索')
    expect(result.modes[0].tracks.map(t => t.name)).toEqual(['探索 #155524843', '探索 #925010261'])
    expect(result.modes[0].tracks[0].iconType).toBe('mode')
    expect(result.modes[1].tracks[0].name).toBe('战斗 #134571223')
  })

  it('ItemTable 缺失时 SpaceshipMusic 名称回退到接口 Name', () => {
    const raw = {
      LevelId: 'lv',
      LevelName: 'LV',
      SpaceshipMusic: { ItemId: 'x', Name: '接口名称', Duration: 10, WemId: 1 },
      Modes: null,
    }
    const result = adaptMapMusicDetail(raw, null, {}, translateMode)
    expect(result.spaceship?.name).toBe('接口名称')
    expect(result.modes).toEqual([])
  })
})
