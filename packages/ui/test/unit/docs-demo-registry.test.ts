import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { componentLoader } from '../../../../docs/.vitepress/theme/demo-registry'
import { componentCategories, componentsSidebar } from '../../../../docs/.vitepress/components-sidebar'

const meta = JSON.parse(readFileSync(fileURLToPath(new URL('../../meta.json', import.meta.url)), 'utf8'))

describe('document preview component discovery', () => {
  it.each(Object.keys(meta))('%s resolves from the actual component package', (name) => {
    expect(componentLoader(name.replace(/^wd-/, ''))).toBeTypeOf('function')
  })

  it('does not resolve unknown or nested helper components as public previews', () => {
    expect(componentLoader('not-a-component')).toBeUndefined()
    expect(componentLoader('calendar-panel')).toBeUndefined()
  })

  it('uses supported NoticeBar variants in the curated demo', () => {
    const demo = readFileSync(new URL('../../../../docs/.vitepress/theme/demos/notice-bar.vue', import.meta.url), 'utf8')
    const types = Array.from(demo.matchAll(/<wd-notice-bar\b[^>]*\btype="([^"]+)"/g), (match) => match[1])
    expect(types.sort()).toEqual(['danger', 'info', 'warning'])
  })

  it('demonstrates separate themeVars override keys for accent and white-text fill', () => {
    const demo = readFileSync(new URL('../../../../docs/.vitepress/theme/demos/config-provider.vue', import.meta.url), 'utf8')
    const themeVars = demo.match(/:theme-vars="([^"]+)"/)?.[1] ?? ''
    expect(themeVars).toMatch(/\bprimary6\s*:/)
    expect(themeVars).toMatch(/\bprimarySolid\s*:/)
    expect(themeVars).toMatch(/\bprimarySolidClicked\s*:/)
    expect(themeVars).not.toContain('var(--wot-')
  })
})

describe('component catalog categories', () => {
  it('covers every component exactly once with the wot-ui category layout', () => {
    expect(componentCategories.map((category) => [category.id, category.text])).toEqual([
      ['basic', '基础'],
      ['navigation', '导航'],
      ['form', '录入'],
      ['feedback', '反馈'],
      ['display', '展示']
    ])

    const items = componentCategories.flatMap((category) => category.items)
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length)
    expect(items.map((item) => item.id).sort()).toEqual(Object.keys(meta).sort())

    for (const category of componentCategories) {
      expect(category.count).toBe(category.items.length)
      expect(category.items.every((item) => item.category === category.id)).toBe(true)
      for (const item of category.items) {
        expect(item.link).toBe(`/components/${item.id.replace(/^wd-/, '')}`)
        expect(item.text).toBe(`${item.name} ${item.title}`)
      }
    }
  })

  it('regenerates the sidebar from the same categorized items', () => {
    expect(componentsSidebar).toHaveLength(componentCategories.length)
    expect(
      componentsSidebar.flatMap((group) => group.items.map((item) => item.link)).sort()
    ).toEqual(componentCategories.flatMap((category) => category.items.map((item) => item.link)).sort())

    for (const [index, group] of componentsSidebar.entries()) {
      expect(group.collapsed).toBe(false)
      expect(group.text).toContain(`wd-sidebar-count">${componentCategories[index].count}<`)
    }
  })
})
