import { test, expect, type Page } from '@playwright/test'

async function expandAlbum(page: Page, name: string) {
  await page.locator('main section button', { hasText: name }).first().click()
}

test.describe('音乐播放与全局控制中心 (Music Player)', () => {
  test('导航栏显示音乐控制面板且位于语言切换上方', async ({ page }) => {
    await page.goto('/archive')
    const panel = page.locator('aside [role="button"]', { hasText: '音乐播放' })
    await expect(panel).toBeVisible({ timeout: 15000 })
    const panelBox = await panel.boundingBox()
    const langBtn = page.locator('aside button', { hasText: '简中' })
    const langBox = await langBtn.boundingBox()
    expect(panelBox!.y).toBeLessThan(langBox!.y)
  })

  test('点击面板进入播放列表页', async ({ page }) => {
    await page.goto('/archive')
    await page.locator('aside [role="button"]', { hasText: '音乐播放' }).click()
    await expect(page).toHaveURL(/\/archive\/music/)
  })

  test('专辑默认折叠，展开后展示专辑与曲目', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('开拓专辑'), { timeout: 20000 })
    await expect(page.getByText('开拓专辑').first()).toBeVisible()
    await expect(page.getByText('生之泥壤')).toHaveCount(0)
    await expandAlbum(page, '开拓专辑')
    await expect(page.getByText('生之泥壤').first()).toBeVisible()
  })

  test('点击曲目播放后面板显示曲目名', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('开拓专辑'), { timeout: 20000 })
    await expandAlbum(page, '开拓专辑')
    await page.locator('button[aria-label="播放"]').first().click()
    await expect(page.locator('aside').getByText('生之泥壤')).toBeVisible({ timeout: 10000 })
  })

  test('404 曲目按钮置灰', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('工业专辑'), { timeout: 20000 })
    await expandAlbum(page, '工业专辑')
    await expect(page.locator('button[aria-label="播放"][disabled]').first()).toBeVisible({ timeout: 15000 })
  })

  test('音乐页展示播放队列区、地图音频与专辑列表区', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('开拓专辑'), { timeout: 20000 })
    await expect(page.locator('main [data-testid="play-queue"]')).toBeVisible()
    await expect(page.locator('main').getByText('播放队列')).toBeVisible()
    await expect(page.locator('main').getByText('地图音频')).toBeVisible()
    await expect(page.locator('main').getByText('专辑列表')).toBeVisible()
  })

  test('地图音频按 levelId 折叠展开并展示飞船音乐与各模式曲目', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('O.M.V.帝江号'), { timeout: 20000 })
    const levelButton = page.locator('main section button', { hasText: 'O.M.V.帝江号' }).first()
    await expect(levelButton).toHaveAttribute('aria-expanded', 'false')
    await levelButton.click()
    await expect(levelButton).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('main').getByText('飞船音乐')).toBeVisible({ timeout: 15000 })
    await expect(page.locator('main').getByText('空天视线')).toBeVisible()
    await expect(page.locator('main').getByText('探索 #925010261')).toBeVisible()
    await expect(page.locator('main').getByText('战斗 #134571223')).toBeVisible()
    const spaceshipRow = page.locator('main li', { hasText: '空天视线' }).first()
    await expect(spaceshipRow.locator('img')).toHaveAttribute('src', /itemicon\/item_spaceship_music\.png/)
    await spaceshipRow.locator('button[aria-label="播放"]').click()
    await expect(page.locator('aside').getByText('空天视线')).toBeVisible({ timeout: 10000 })
  })

  test('地图音频区域支持播放全部，播放进度条可拖动', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('O.M.V.帝江号'), { timeout: 20000 })
    const levelSection = page.locator('main section', { hasText: 'O.M.V.帝江号' }).first()
    await levelSection.locator('button[aria-label="播放全部"]').click()
    await expect(page.locator('aside').getByText('空天视线')).toBeVisible({ timeout: 15000 })
    await expect(levelSection.getByText('战斗 #134571223')).toBeVisible({ timeout: 15000 })
    const slider = page.locator('aside input[type="range"][aria-label="播放进度"]')
    await expect(slider).toBeVisible()
    await expect(slider).toBeEnabled()
    await slider.evaluate((el) => {
      const input = el as HTMLInputElement
      input.value = '10'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await expect(page).toHaveURL(/\/archive\/music/)
  })

  test('播放曲目后页面队列区与面板浮层同步显示队列', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('开拓专辑'), { timeout: 20000 })
    await expandAlbum(page, '开拓专辑')
    await page.locator('button[aria-label="播放"]').first().click()
    await expect(page.locator('aside').getByText('生之泥壤')).toBeVisible({ timeout: 10000 })
    // 页面播放队列区同步显示当前曲目
    const pageQueue = page.locator('main [data-testid="play-queue"]')
    await expect(pageQueue.getByText('生之泥壤')).toBeVisible()
    // 面板队列浮层展示队列条目
    await page.locator('aside button[aria-label="播放队列"]').click()
    const overlay = page.locator('aside [data-testid="play-queue"]')
    await expect(overlay).toBeVisible()
    await expect(overlay.getByText('生之泥壤')).toBeVisible()
  })

  test('面板可切换播放循环模式（列表循环→列表随机→单曲循环）', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('开拓专辑'), { timeout: 20000 })
    await expandAlbum(page, '开拓专辑')
    await page.locator('button[aria-label="播放"]').first().click()
    await expect(page.locator('aside').getByText('生之泥壤')).toBeVisible({ timeout: 10000 })
    // 默认列表循环 → 点击依次为列表随机、单曲循环、回到列表循环
    await expect(page.locator('aside button[aria-label="列表循环"]')).toBeVisible()
    await page.locator('aside button[aria-label="列表循环"]').click()
    await expect(page.locator('aside button[aria-label="列表随机"]')).toBeVisible()
    await page.locator('aside button[aria-label="列表随机"]').click()
    await expect(page.locator('aside button[aria-label="单曲循环"]')).toBeVisible()
    await page.locator('aside button[aria-label="单曲循环"]').click()
    await expect(page.locator('aside button[aria-label="列表循环"]')).toBeVisible()
  })

  test('点击曲目进入单曲页面，仅播放单曲且不推进队列', async ({ page }) => {
    await page.goto('/archive/music')
    await page.waitForFunction(() => document.body.textContent?.includes('开拓专辑'), { timeout: 20000 })
    await expandAlbum(page, '开拓专辑')
    await page.getByRole('link', { name: '生之泥壤' }).click()
    await expect(page).toHaveURL(/\/archive\/music\//)
    await expect(page.getByRole('heading', { name: '生之泥壤' })).toBeVisible({ timeout: 15000 })
    await expect(page.getByText('播放队列已暂停，当前仅播放此曲目')).toBeVisible()
    await expect(page.locator('aside').getByText('生之泥壤')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('aside button[aria-label="上一首"]')).toBeDisabled()
    await expect(page.locator('aside button[aria-label="下一首"]')).toBeDisabled()
    await page.getByRole('link', { name: '返回音乐列表' }).click()
    await expect(page).toHaveURL(/\/archive\/music$/)
  })

  test('进入地图单曲页面可通过路由直接访问', async ({ page }) => {
    const trackId = encodeURIComponent('map:base01_lv001:exploring:155524843')
    await page.goto(`/archive/music/${trackId}`)
    await expect(page.getByRole('heading', { name: '探索 #155524843' })).toBeVisible({ timeout: 20000 })
    await expect(page.getByText('播放队列已暂停，当前仅播放此曲目')).toBeVisible()
    await expect(page.locator('aside').getByText('探索 #155524843')).toBeVisible({ timeout: 10000 })
  })

  test('剧情语音播放时左下面板与播放队列同步', async ({ page }) => {
    await page.goto('/archive/story/library?doc=nar_col_radio_5')
    await page.waitForFunction(() => document.body.textContent?.includes('radio_gm01m23_4_001') ?? false, { timeout: 30000 })
    await page.getByTestId('line-play-radio_gm01m23_4_001').click()
    await expect(page.getByTestId('dialog-player-bar')).toBeVisible({ timeout: 5000 })
    // 左下面板同步显示语音来源标签与当前 lineKey
    await expect(page.locator('aside').getByText('剧情语音')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('aside').getByText(/radio_gm01m23_4_001/)).toBeVisible()
    // 面板队列浮层包含语音条目
    await page.locator('aside button[aria-label="播放队列"]').click()
    const overlay = page.locator('aside [data-testid="play-queue"]')
    await expect(overlay).toBeVisible()
    await expect(overlay.getByText('剧情语音').first()).toBeVisible()
  })
})
