import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { componentLoader } from '../../../../docs/.vitepress/theme/demo-registry'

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
