import { test, expect } from '@playwright/test'

const DIRECT_BASE = 'https://ef-direct.edge.fffdan.com'

test.describe('数据源站选择', () => {

  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      localStorage.setItem('hs_visited', 'true')
      localStorage.removeItem('cdn:source')
      localStorage.removeItem('cdn:selected')
    })
  })

  test('默认显示自动，可手动固定到直连源站', async ({ page }) => {
    await page.goto('/archive')

    const trigger = page.getByRole('button', { name: /源站/ })
    await expect(trigger).toContainText('自动')

    await trigger.click()
    await page.getByRole('button', { name: 'ef-direct', exact: true }).click()

    await expect(trigger).toContainText('ef-direct')
    const stored = await page.evaluate(() => localStorage.getItem('cdn:source'))
    expect(stored).toBe(DIRECT_BASE)
  })

  test('固定直连后表格请求发往直连源站', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cdn:source', 'https://ef-direct.edge.fffdan.com')
    })

    const tableRequest = page.waitForRequest(request => request.url().includes('/table/'))
    await page.goto('/archive/operators')
    const request = await tableRequest

    expect(request.url().startsWith(DIRECT_BASE)).toBe(true)
  })

  test('固定直连后 json 数据仍走其它镜像', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cdn:source', 'https://ef-direct.edge.fffdan.com')
    })

    const jsonRequest = page.waitForRequest(request => request.url().includes('/vfs/JsonData'))
    await page.goto('/archive/story')
    const request = await jsonRequest

    expect(request.url().startsWith(DIRECT_BASE)).toBe(false)
  })
})
