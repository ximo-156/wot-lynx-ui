import { afterEach, describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue-lynx'
import postcss from 'postcss'
import path from 'node:path'
import Button from '@wot-lynx/primitives/wd-button'
import NoticeBar from '@wot-lynx/ui-display/wd-notice-bar'
import Notify from '@wot-lynx/ui-feedback/wd-notify'
import RootPortal from '@wot-lynx/primitives/wd-root-portal'
import ConfigProvider from '../../src/components/wd-config-provider/wd-config-provider.vue'
import { cleanup, render } from '../render'
import { compileScss } from '../helpers/scss'
import { compPath } from '../helpers/component-roots'
import { resolveSemanticColor } from '@wot-lynx/core/common/theme'

const themeCss = postcss.parse(compileScss(path.resolve(__dirname, '../../../core/src/styles/theme/index.scss')))
const color = (value: string) => { const el = document.createElement('text'); el.style.color = value; return el.style.color }
afterEach(cleanup)

describe('组件主题一致性', () => {
  it.each(['light', 'dark'])('嵌套 %s Provider 的 Portal 仅受自身主题规则控制，并能往返切换', async mode => {
    const inner = ref(mode)
    const { container } = render({ setup: () => () => h(ConfigProvider, { theme: mode === 'dark' ? 'light' : 'dark' }, () =>
      h(ConfigProvider, { theme: inner.value }, () => h(RootPortal, null, () => h('text', null, 'portal')))) } as any)
    const portal = container.querySelector('.wd-root-portal')!
    const matchingModes = () => {
      const modes = new Set<string>()
      themeCss.walkRules(rule => {
        if (!rule.selectors.some(selector => portal.matches(selector))) return
        rule.walkDecls('--wot-filled-oppo', decl => { modes.add(decl.value) })
      })
      return [...modes]
    }
    expect(matchingModes()).toEqual([mode === 'dark' ? 'var(--wot-coolgrey-9)' : 'var(--wot-base-white)'])
    inner.value = mode === 'dark' ? 'light' : 'dark'
    await nextTick()
    expect(matchingModes()).toEqual([mode === 'dark' ? 'var(--wot-base-white)' : 'var(--wot-coolgrey-9)'])
    inner.value = mode
    await nextTick()
    expect(portal.classList.contains(`wot-theme-${mode}`)).toBe(true)
  })

  it.each(['success', 'warning', 'danger'] as const)('%s 图标、加载环、通知正文随主题和覆盖一起切换', async type => {
    const mode = ref('light')
    const variables = ref<Record<string, string>>({})
    const { container } = render({ setup: () => () => h(ConfigProvider, { theme: mode.value, themeVars: variables.value }, () => [
      h(Button, { type, variant: 'plain', icon: 'edit', text: '编辑' }),
      h(Button, { type, variant: 'plain', loading: true, text: '加载中' }),
      h(NoticeBar, { type: type === 'success' ? 'info' : type, text: '通知', prefix: 'info-circle', scrollable: false, closable: true }),
      h(Notify, { type, visible: true, duration: 0, message: '消息', closable: true })
    ]) } as any)
    const check = () => {
      const expected = color(resolveSemanticColor(type, mode.value, variables.value))
      expect((container.querySelector('.wd-button__icon') as HTMLElement).style.color).toBe(expected)
      expect((container.querySelector('.wd-loading') as HTMLElement).style.color).toBe(expected)
      expect((container.querySelector('.wd-notify__text') as HTMLElement).style.color).toBe(expected)
      expect((container.querySelector('.wd-notify__prefix') as HTMLElement).style.color).toBe(expected)
      expect((container.querySelector('.wd-notify__close') as HTMLElement).style.color).toBe(expected)
      const noticeType = type === 'success' ? 'primary' : type
      const notice = color(resolveSemanticColor(noticeType, mode.value, variables.value))
      for (const selector of ['.wd-notice-bar__text', '.wd-notice-bar__prefix', '.wd-notice-bar__suffix']) {
        expect((container.querySelector(selector) as HTMLElement).style.color).toBe(notice)
      }
    }
    check()
    mode.value = 'dark'; await nextTick(); check()
    variables.value = { [`${type}Main`]: '#123456', primary6: '#234567' }; await nextTick(); check()
    variables.value = {}; mode.value = 'light'; await nextTick(); check()
  })

  it('白字背景组件使用 solid，强调文字保持 main，显式组件覆盖仍然优先', () => {
    for (const [name, token] of [
      ['wd-button', 'primary-solid'], ['wd-badge', 'danger-solid'], ['wd-tag', 'primary-solid'],
      ['wd-switch', 'primary-solid'], ['wd-segmented', 'primary-solid'], ['wd-step', 'primary-solid'],
      ['wd-index-bar', 'primary-solid'], ['wd-slide-verify', 'success-solid'], ['wd-coupon', 'primary-solid'],
      ['wd-progress', 'primary-solid']
    ]) {
      const css = compileScss(compPath(name, 'index.scss'))
      expect(css, name).toContain(`--wot-${token}`)
    }
    for (const panel of ['month', 'year']) {
      const css = compileScss(compPath('wd-calendar-view', panel, 'index.scss'))
      expect(css, `calendar/${panel}`).toContain('var(--wot-calendar-view-bg-active, var(--wot-calendar-view-color-active, var(--wot-primary-solid,')
    }
    const css = compileScss(compPath('wd-button', 'index.scss'))
    expect(css).toContain('var(--wot-button-primary-bg, var(--wot-primary-solid,')
    expect(css).toContain('var(--wot-button-primary-color, var(--wot-primary-6,')
  })
})
