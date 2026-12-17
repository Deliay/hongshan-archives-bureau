import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import MultiplayerEmojiSection from './MultiplayerEmojiSection'
import { I18nProvider } from '../../i18n'
import { stopActiveVoice } from '../../lib/voicePlayback'
import type { MultiplayerEmoji } from '../../lib/types'

class MockAudio {
  static instances: MockAudio[] = []
  src: string
  paused = false
  currentTime = 0
  private listeners = new Map<string, (() => void)[]>()
  play = vi.fn(() => Promise.resolve())
  pause = vi.fn(() => {
    this.paused = true
  })

  constructor(src: string) {
    this.src = src
    MockAudio.instances.push(this)
  }

  addEventListener(type: string, cb: () => void) {
    const list = this.listeners.get(type) ?? []
    list.push(cb)
    this.listeners.set(type, list)
  }

  fire(type: string) {
    for (const cb of this.listeners.get(type) ?? []) cb()
  }
}

vi.stubGlobal('Audio', MockAudio)

const EMOJIS: MultiplayerEmoji[] = [
  {
    id: 'emojiId_001',
    name: '你好',
    iconUrl: 'https://example.com/emoji_001.png',
    interjectionIds: ['positive_05'],
    voIds: ['au_dlg_commvo_chen_positive_05'],
  },
  {
    id: 'emojiId_003',
    name: '厉害啊',
    iconUrl: 'https://example.com/emoji_003.png',
    interjectionIds: ['laugh_03', 'praise_01'],
    voIds: ['au_dlg_commvo_chen_laugh_03', 'au_dlg_commvo_chen_praise_01'],
  },
  {
    id: 'emojiId_disabled',
    name: '无语音',
    iconUrl: 'https://example.com/emoji_none.png',
    interjectionIds: [],
    voIds: [],
  },
]

function renderSection(emojis: MultiplayerEmoji[]) {
  return render(
    <I18nProvider locale="CN">
      <MultiplayerEmojiSection emojis={emojis} locale="CN" />
    </I18nProvider>,
  )
}

describe('MultiplayerEmojiSection', () => {
  beforeEach(() => {
    cleanup()
    stopActiveVoice()
    MockAudio.instances = []
  })

  afterEach(() => {
    cleanup()
    stopActiveVoice()
    vi.restoreAllMocks()
  })

  it('renders emoji icons and labels', () => {
    renderSection(EMOJIS)
    expect(screen.getByRole('button', { name: '你好' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '厉害啊' })).toBeTruthy()
    expect(screen.getByText('你好')).toBeTruthy()
    const img = document.querySelector('img[src="https://example.com/emoji_001.png"]')
    expect(img).toBeTruthy()
  })

  it('clicking an emoji plays its voice and clears playing state on ended', () => {
    renderSection(EMOJIS)
    const button = screen.getByRole('button', { name: '你好' })
    fireEvent.click(button)
    expect(MockAudio.instances).toHaveLength(1)
    expect(MockAudio.instances[0].src).toContain('/audios/dialogs/vo/chinese/au_dlg_commvo_chen_positive_05')
    expect(MockAudio.instances[0].play).toHaveBeenCalled()
    expect(button.getAttribute('aria-pressed')).toBe('true')
    act(() => {
      MockAudio.instances[0].fire('ended')
    })
    expect(button.getAttribute('aria-pressed')).toBe('false')
  })

  it('shows buffering state on the emoji while its voice is loading and clears when playing', () => {
    renderSection(EMOJIS)
    const button = screen.getByRole('button', { name: '你好' })
    fireEvent.click(button)
    act(() => {
      MockAudio.instances[0].fire('waiting')
    })
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('缓冲中')).toBeTruthy()
    act(() => {
      MockAudio.instances[0].fire('playing')
    })
    expect(button.getAttribute('aria-busy')).toBe('false')
    expect(screen.queryByText('缓冲中')).toBeNull()
    expect(button.getAttribute('aria-pressed')).toBe('true')
  })

  it('clicking another emoji stops the previous voice', () => {
    renderSection(EMOJIS)
    fireEvent.click(screen.getByRole('button', { name: '你好' }))
    const first = MockAudio.instances[0]
    fireEvent.click(screen.getByRole('button', { name: '厉害啊' }))
    expect(first.pause).toHaveBeenCalled()
    expect(first.currentTime).toBe(0)
    expect(MockAudio.instances).toHaveLength(2)
    expect(screen.getByRole('button', { name: '你好' }).getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('button', { name: '厉害啊' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('randomly picks one of multiple interjection voIds', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.75)
    renderSection(EMOJIS)
    fireEvent.click(screen.getByRole('button', { name: '厉害啊' }))
    expect(MockAudio.instances[0].src).toContain('/au_dlg_commvo_chen_praise_01')
  })

  it('disables emojis without voice ids', () => {
    renderSection(EMOJIS)
    const button = screen.getByRole('button', { name: '无语音' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(MockAudio.instances).toHaveLength(0)
  })

  it('shows fallback when emoji icon fails to load', () => {
    renderSection([EMOJIS[0]])
    const img = document.querySelector('img')!
    fireEvent.error(img)
    expect(screen.getByText('?')).toBeTruthy()
  })
})
