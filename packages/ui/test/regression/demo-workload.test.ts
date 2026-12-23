/** Workload budgets are node/lifecycle assertions, not a device FPS benchmark. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted } from 'vue-lynx'
import DemoApp from '../../../demo/src/App.vue'
import DeviceApp from '../../../demo/src/device-test/App.vue'
import { componentSections } from '../../../demo/src/device-test/component-checks'
import { testSections } from '../../../demo/src/device-test/checklist'
import ShowcaseLayout from '../../../demo/src/showcase/ShowcaseLayout'
import DemoSection from '../../../demo/src/showcase/DemoSection'
import wotLynxUI from '../../src/index'
import { listComponents } from '../helpers/component-roots'
import { cleanup, render } from '../render'
import { fireEvent } from '../fire-event'
import { getViewportOverride, setViewportOverride } from '@wot-lynx/core/common/viewport'
import { pause } from '@wot-lynx/core/common/util'
import { restoreNativeStubs, setSystemInfo, stubNativeQuery } from '../helpers/native-stubs'

async function select(container: Element, prefix: string, name: string) {
  fireEvent.tap(container.querySelector(`#${prefix}-directory-toggle`)!)
  await nextTick()
  const item = container.querySelector(`#${prefix}-select-${name}`)
  expect(item, `missing accessible demo ${name}`).not.toBeNull()
  fireEvent.tap(item!)
  await nextTick()
}

// R19 起 device-test 顶部是模式切换：组件目录（默认，106 页）与交互验收（8 组）。
async function selectMode(container: Element, mode: 'catalog' | 'interaction') {
  fireEvent.tap(container.querySelector(`#device-mode-${mode}`)!)
  await nextTick()
}

const originalViewport = getViewportOverride()
afterEach(() => { cleanup(); restoreNativeStubs(); setViewportOverride(originalViewport); vi.restoreAllMocks(); vi.useRealTimers() })

describe('device acceptance demos', () => {
  async function openCase(name: string) {
    vi.useFakeTimers()
    const { container } = render(DeviceApp, {}, [wotLynxUI])
    if (!name.startsWith('wd-')) await selectMode(container, 'interaction')
    await select(container, name.startsWith('wd-') ? 'showcase' : 'device-tests', name)
    await vi.advanceTimersByTimeAsync(80)
    return container
  }

  async function tapLabel(container: Element, label: string, selector = '.wd-button') {
    const target = [...container.querySelectorAll(selector)].find(item => item.textContent?.trim() === label)
    expect(target, `missing ${label}`).toBeDefined()
    fireEvent.tap(target!)
    await vi.advanceTimersByTimeAsync(350)
  }

  it('switches through all 106 component pages and 8 interaction groups', async () => {
    const { container } = render(DeviceApp, {}, [wotLynxUI])
    const pages = componentSections.flatMap(section => section.items.map(item => item.id.slice(2)))
    expect(new Set(pages).size).toBe(106)
    for (const page of pages) {
      await select(container, 'showcase', page)
      expect(container.querySelector('.showcase__browser')?.getAttribute('active-section')).toBe(page)
      expect(container.querySelectorAll('.demo-section'), page).toHaveLength(1)
      expect(container.querySelectorAll('.demo-section *').length, page).toBeGreaterThan(1)
    }
    await selectMode(container, 'interaction')
    fireEvent.tap(container.querySelector('#device-tests-directory-toggle')!)
    await nextTick()
    const groups = [...container.querySelectorAll('[id^="device-tests-select-"]')].map(item => item.getAttribute('section-name')!)
    expect(new Set(groups).size).toBe(8)
    fireEvent.tap(container.querySelector('#device-tests-directory-toggle')!)
    await nextTick()
    for (const group of groups) {
      await select(container, 'device-tests', group)
      expect(container.querySelector('.showcase__browser')?.getAttribute('active-section')).toBe(group)
      expect(container.querySelectorAll('.checklist__item'), group).toHaveLength(testSections.find(section => section.id === group)!.items.length)
    }
  }, 90_000)

  it.each(['wd-password-input', 'form'])('%s limits entry to six digits and allows deleting and replacing the last digit', async name => {
    const container = await openCase(name)
    await tapLabel(container, name === 'form' ? '弹起键盘' : '弹出键盘')
    async function press(key: Element) {
      fireEvent.touchstart(key, { touches: [{ clientX: 0, clientY: 0 }] })
      fireEvent.touchend(key, { touches: [] })
      await nextTick()
    }
    const digit = (value: string) => [...container.querySelectorAll('.wd-key-wrapper')].find(key => key.textContent?.trim() === value)!
    for (const value of '0123456') await press(digit(value))
    expect(container.querySelectorAll('.wd-password-input__mask')).toHaveLength(6)
    await press(container.querySelector('.wd-key--delete')!.parentElement!)
    expect(container.querySelectorAll('.wd-password-input__mask')).toHaveLength(5)
    await press(digit('9'))
    expect(container.textContent).toContain('已输入 6/6 位')
    expect(container.textContent).not.toContain('012345')
  })

  it('shows the formatted price and acknowledges submission', async () => {
    const container = await openCase('wd-submit-bar')
    expect(container.querySelector('.wd-submit-bar__price')?.textContent).toBe('¥128.80')
    expect(container.querySelector('.showcase__check')?.textContent).toContain('128.80')
    await tapLabel(container, '提交订单')
    expect(container.querySelector('.demo-tag')?.textContent).toBe('已提交 1 次')
  })

  it.each(['overlay', 'wd-dialog'])('%s reports resolved and rejected Dialog actions', async name => {
    const container = await openCase(name)
    for (const [button, action, feedback] of [
      ['Dialog 提示', 'confirm', 'dialog alert: confirm'],
      ['Dialog 确认', 'confirm', 'dialog confirm: confirm'],
      ['Dialog 确认', 'cancel', 'dialog cancel: cancel']
    ]) {
      await tapLabel(container, button)
      fireEvent.tap(container.querySelector(action === 'confirm' ? '.wd-dialog__actions-btn--confirm' : '.wd-dialog__actions-btn:not(.wd-dialog__actions-btn--confirm)')!)
      await vi.advanceTimersByTimeAsync(350)
      expect(container.textContent).toContain(feedback)
    }
  })

  it('resets the verification result together with the slider after leaving its page', async () => {
    stubNativeQuery(() => ({ left: 0, top: 0, right: 300, bottom: 40, width: 300, height: 40 }))
    const container = await openCase('wd-slide-verify')
    const button = container.querySelector('.wd-slide-verify__button')!
    for (const [type, clientX] of [['touchstart', 0], ['touchmove', 260], ['touchend', 260]] as const) {
      const point = { clientX, clientY: 0, identifier: 1 }
      fireEvent[type](button, { touches: [point], changedTouches: [point], bubbles: true })
      await vi.advanceTimersByTimeAsync(20)
    }
    expect(container.textContent).toContain('验证通过：true')
    await select(container, 'showcase', 'wd-slider')
    await select(container, 'showcase', 'wd-slide-verify')
    expect(container.querySelector('.wd-slide-verify.is-success')).toBeNull()
    expect(container.textContent).toContain('验证通过：false')
  })

  it('displays the full cascader path and reopens on the committed leaf', async () => {
    const container = await openCase('wd-cascader')
    await tapLabel(container, '选择地区')
    for (const label of ['浙江省', '杭州市', '滨江区']) await tapLabel(container, label, '.wd-cascader__list-item')
    expect(container.querySelector('.demo-tag')?.textContent).toContain('浙江省 / 杭州市 / 滨江区')
    await tapLabel(container, '选择地区')
    expect(container.querySelector('.wd-tabs__nav-item.is-active')?.textContent).toBe('滨江区')
  })

  it('fills the selected area without losing edited contact details or changing the separate cascader demo', async () => {
    const container = await openCase('wd-address-edit')
    const input = container.querySelector('.wd-address-edit .wd-input__inner')!
    fireEvent.input(input, { detail: { value: '李明' } })
    await nextTick()
    fireEvent.tap(container.querySelector('.wd-address-edit .wd-cell')!)
    await vi.advanceTimersByTimeAsync(350)
    expect(container.querySelector('.wd-cascader__popup')).not.toBeNull()
    expect(container.querySelector('.wd-tabs__nav-item.is-active')?.textContent).toBe('南山区')
    await tapLabel(container, '广东省', '.wd-tabs__nav-item')
    for (const label of ['江苏省', '南京市', '鼓楼区']) await tapLabel(container, label, '.wd-cascader__list-item')
    expect(container.querySelector('.wd-address-edit .wd-cell')?.textContent).toContain('江苏省 南京市 鼓楼区')
    expect(input.getAttribute('value')).toBe('李明')
    await select(container, 'showcase', 'wd-cascader')
    expect(container.querySelector('.demo-tag')?.textContent).toContain('未选择')
  })

  it('mounts a safe fixed tabbar only on its page', async () => {
    setSystemInfo({ safeAreaInsets: { top: 0, bottom: 24 } })
    const container = await openCase('wd-tabbar')
    expect(container.querySelector<HTMLElement>('.wd-tabbar.is-fixed.is-safe')?.style.paddingBottom).toBe('24px')
    await select(container, 'showcase', 'wd-tabbar-item')
    expect(container.querySelector('.wd-tabbar.is-fixed')).toBeNull()
  })

  it('lets the visible Fab follow a drag and hides it on navigation', async () => {
    stubNativeQuery(() => ({ left: 0, top: 0, right: 60, bottom: 60, width: 60, height: 60 }))
    const container = await openCase('wd-fab')
    await tapLabel(container, '显示悬浮按钮')
    const fab = container.querySelector<HTMLElement>('.wd-fab')!
    const left = parseFloat(fab.style.left)
    fireEvent.touchstart(fab, { touches: [{ clientX: 300, clientY: 600 }] })
    fireEvent.touchmove(fab, { touches: [{ clientX: 200, clientY: 600 }] })
    await nextTick()
    expect(parseFloat(fab.style.left)).toBe(left - 100)
    fireEvent.touchend(fab, { touches: [] })
    await select(container, 'showcase', 'wd-button')
    expect(container.querySelector('.wd-fab')).toBeNull()
  })

  it('opens only one accordion panel at a time', async () => {
    const container = await openCase('wd-collapse')
    const accordion = [...container.querySelectorAll('.wd-collapse')].at(-1)!
    const headers = accordion.querySelectorAll('.wd-collapse-item__header')
    expect(headers[0].classList.contains('is-expanded')).toBe(true)
    expect(headers[1].classList.contains('is-expanded')).toBe(false)
    // CollapseItem 先异步度量高度再更新展开状态，不能只等一次 nextTick。
    expect(headers[1].querySelector('.wd-collapse-item__title')?.textContent).toBe('手风琴二')
    fireEvent.tap(headers[1])
    await vi.advanceTimersByTimeAsync(350)
    expect(headers[1].classList.contains('is-expanded')).toBe(true)
    expect(headers[0].classList.contains('is-expanded')).toBe(false)
  })

  it('compares converted 375rpx with a fixed pixel reference as the viewport changes', async () => {
    const container = await openCase('theme')
    for (const width of [375, 414]) {
      fireEvent.layoutchange(container.querySelector('.app-viewport')!, { detail: { width, height: 800 } })
      await nextTick()
      expect(container.querySelector<HTMLElement>('.unit-box--rpx')?.style.width).toBe(`${width / 2}px`)
      expect(container.textContent).toContain(`${width / 2}px`)
      expect(container.textContent).not.toContain('解析为 0')
    }
  })
})

describe('bounded demo workload', () => {
  it.each([
    ['main', DemoApp, 16, 'main-demo-page'],
    ['device-test', DeviceApp, 16, 'device-test-page']
  ] as const)('%s reports the actual native viewport and reserves both safe edges', async (_name, component, gap, pageId) => {
    setSystemInfo({ platform: 'Android', pixelRatio: 3.75, screenWidth: 384, screenHeight: 853,
      windowWidth: 384, windowHeight: 853, windowTop: 0, statusBarHeight: 0,
      safeArea: undefined, safeAreaInsets: { top: 32, bottom: 24 } })
    const { container } = render(component as any, {}, [wotLynxUI])
    const root = container.querySelector('.app-viewport')!
    const page = container.querySelector(`#${pageId}`) as HTMLElement
    fireEvent.layoutchange(root, { detail: { width: 384, height: 817 } })
    await nextTick()
    expect(getViewportOverride()).toEqual({ width: 384, height: 817 })
    expect(page.style.paddingTop).toBe(`${gap + 32}px`)
    expect(page.style.paddingBottom).toBe(`${gap + 24}px`)
    await select(container, 'showcase', 'wd-calendar')
    fireEvent.tap(container.querySelector('.demo-section .wd-button')!)
    await nextTick()
    await pause(80)
    const harness = container.querySelector('.wd-popup-harness') as HTMLElement
    expect(harness.style.height).toBe('817px')
    expect(harness.style.paddingTop).toBe('32px')
    expect((container.querySelector('.wd-popup') as HTMLElement).style.paddingBottom).toBe('24px')
    expect(container.querySelector('.wd-calendar__confirm .wd-button')).not.toBeNull()
    // The root stays unpadded. Insets already consumed by a host must remain 0.
    setSystemInfo({ safeAreaInsets: { top: 0, bottom: 0 } })
    fireEvent.layoutchange(root, { detail: { layout: { width: 384, height: 780 } } })
    await nextTick()
    expect(harness.style.height).toBe('780px')
    expect(harness.style.paddingTop).toBe('0px')
    expect(page.style.paddingTop).toBe(`${gap}px`)
    expect(page.style.paddingBottom).toBe(`${gap}px`)
    fireEvent.layoutchange(root, { detail: { width: 0, height: 0 } })
    await nextTick()
    expect(getViewportOverride()).toEqual({ width: 384, height: 780 })
    cleanup()
    expect(getViewportOverride()).toEqual(originalViewport)
  })

  it.each([['main', DemoApp, 450], ['device-test', DeviceApp, 600]] as const)('%s does not mount the full catalog on startup', async (_name, component, limit) => {
    const { container } = render(component as any, {}, [wotLynxUI])
    await nextTick()
    expect(container.querySelector('.wd-button')).not.toBeNull()
    expect(container.querySelectorAll('*').length).toBeLessThan(limit)
    expect(container.querySelector('.wd-calendar-view')).toBeNull()
    expect(container.querySelector('.wd-signature')).toBeNull()
    expect(container.querySelector('.wd-count-down')).toBeNull()
    expect(container.querySelector('.wd-count-to')).toBeNull()
    expect(container.querySelector('.showcase__browser')?.getAttribute('render-mode')).toBe('single')
    expect(container.querySelector('wd-button')).toBeNull()
  })

  it('keeps all device catalogs reachable without duplicating live interaction cases', async () => {
    const { container } = render(DeviceApp, {}, [wotLynxUI])
    // 组件目录（默认落地）：一个组件一页，逐页切换只挂载当前页
    await select(container, 'showcase', 'wd-cascader')
    expect(container.querySelector('.wd-cascader')).not.toBeNull()
    expect(container.querySelectorAll('.demo-section')).toHaveLength(1)
    expect(container.querySelector('.wd-calendar-view')).toBeNull()
    fireEvent.tap(container.querySelector('.demo-section .wd-button')!)
    await nextTick()
    expect(container.querySelector('.wd-cascader__popup')?.textContent).toContain('选择地区')
    // Navigation unmounts the modal, including its page scroll-lock lease.
    await select(container, 'showcase', 'wd-calendar-view')
    expect(container.querySelector('#device-test-page')!.getAttribute('scroll-enable')).toBe('true')
    expect(container.querySelector('.wd-calendar-view')).not.toBeNull()
    expect(container.querySelector('.wd-cascader')).toBeNull()
    await select(container, 'showcase', 'wd-button')
    expect(container.querySelector('.wd-calendar-view')).toBeNull()
    expect(container.querySelectorAll('*').length).toBeLessThan(650)
    // 交互验收模式：8 组手写卡与组件目录共用同一份目录与勾选进度
    await selectMode(container, 'interaction')
    await select(container, 'device-tests', 'slider')
    expect(container.querySelectorAll('.wd-slider')).toHaveLength(3)
    expect(container.querySelector('.wd-calendar-view')).toBeNull()
    // 弹层在交互验收里打开后切模式：v-if 卸载整棵子树，滚动锁租约必须随之释放
    await select(container, 'device-tests', 'overlay')
    fireEvent.tap([...container.querySelectorAll('.wd-button')].find((button) => button.textContent?.includes('底部 Popup'))!)
    await nextTick()
    expect(container.querySelector('.wd-popup')).not.toBeNull()
    await selectMode(container, 'catalog')
    expect(container.querySelector('.wd-popup')).toBeNull()
    expect(container.querySelector('#device-test-page')!.getAttribute('scroll-enable')).toBe('true')
    expect(container.querySelectorAll('.wd-slider')).toHaveLength(0)
    expect(container.querySelectorAll('.demo-section')).toHaveLength(1)
  }, 30_000)

  it('registers raw touch diagnostics only while explicitly enabled', async () => {
    const env = (globalThis as any).lynxTestingEnv
    const listeners = vi.spyOn(env.jsdom.window.Element.prototype, 'addEventListener')
    const { container } = render(DeviceApp, {}, [wotLynxUI])
    await selectMode(container, 'interaction')
    await select(container, 'device-tests', 'slider')
    const probe = container.querySelector('#slider-native-probe')!
    const registrations = () => listeners.mock.calls.filter((args, index) =>
      listeners.mock.contexts[index] === probe && args[0] === 'bindEvent:touchmove').length
    expect(registrations(), 'disabled diagnostics must not cross to JS for every touchmove').toBe(0)
    const toggle = [...container.querySelectorAll('.wd-button')].find(button => button.textContent?.includes('显示滑块诊断'))!
    fireEvent.tap(toggle)
    await nextTick()
    expect(registrations()).toBe(1)
    fireEvent.touchstart(probe, { touches: [{ identifier: 1, clientX: 10, clientY: 10 }] })
    fireEvent.touchmove(probe, { touches: [{ identifier: 1, clientX: 20, clientY: 10 }] })
    await nextTick()
    expect(container.textContent).toContain('原生移动 1 / 有效移动 0')
    fireEvent.tap(toggle)
    await nextTick()
    expect(container.textContent).not.toContain('原生移动')
  })

  it('preserves checklist progress and controlled values across section unmounts', async () => {
    const device = render(DeviceApp, {}, [wotLynxUI])
    // 默认落地组件目录（R19）：组件页检查项与交互卡同一份进度
    await select(device.container, 'showcase', 'wd-button')
    fireEvent.tap(device.container.querySelector('.showcase__check-row')!)
    await nextTick()
    expect(device.container.querySelector('.progress__count')!.textContent).toContain('已完成 1 /')
    expect(device.container.querySelector('.showcase__check-box--on')).not.toBeNull()
    // 切到交互验收再切回：勾选与目录选中都保留
    await selectMode(device.container, 'interaction')
    await select(device.container, 'device-tests', 'button')
    fireEvent.tap(device.container.querySelector('.checklist__item')!)
    await nextTick()
    expect(device.container.querySelector('.progress__count')!.textContent).toContain('已完成 2 /')
    await select(device.container, 'device-tests', 'slider')
    await select(device.container, 'device-tests', 'button')
    expect(device.container.querySelectorAll('.checklist__box--on')).toHaveLength(1)
    expect(device.container.querySelector('.progress__count')!.textContent).toContain('已完成 2 /')
    cleanup()
    const main = render(DemoApp, {}, [wotLynxUI])
    fireEvent.tap(main.container.querySelector('.demo-section .wd-button')!)
    await nextTick()
    await select(main.container, 'showcase', 'wd-form')
    await select(main.container, 'showcase', 'wd-button')
    expect(main.container.querySelector('.page__subtitle')!.textContent).toMatch(/· 1$/)
  })

  it('gives every library component its own lazy demo page with a matching check item', () => {
    const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
    const showcase = readFileSync(path.join(pkgRoot, 'demo/src/showcase/Showcase.vue'), 'utf8')
    const names = [...showcase.matchAll(/<DemoSection\s+name="([^"]+)"/g)].map((m) => m[1])
    // 组件已多包化（ADR-023）：经 helper 按 packages.json 发现，不拼相对路径
    const components = listComponents()
    // 一个组件一节，节名即组件标签：目录逐页浏览时每个组件都有自己的页面
    expect([...names].sort()).toEqual(components)
    expect(new Set(names).size, 'demo section names must be unique').toBe(names.length)
    const checks = readFileSync(path.join(pkgRoot, 'demo/src/device-test/component-checks.ts'), 'utf8')
    // wd-toast 是命令式组件：宿主（<wd-toast selector>）由 Showcase 常驻渲染，
    // 页面内只放触发按钮；同页再放一份宿主会和常驻这份 selector 撞车（双 toast）。
    const sharedHost = new Set(['wd-toast'])
    for (const name of names) {
      // 每个组件页都有对应检查项，且该页模板里真的渲染了这个组件
      expect(checks, `missing check item for ${name}`).toContain(`id: 'r-${name}'`)
      if (sharedHost.has(name)) {
        expect(showcase, `missing shared host <${name}>`).toContain(`<${name}`)
        continue
      }
      const page = showcase.split(`<DemoSection name="${name}"`)[1]?.split('</DemoSection>')[0] || ''
      expect(page, `demo page ${name} does not render <${name}>`).toContain(`<${name}`)
    }
  })

  it('does not evaluate inactive slots and disposes their periodic work on navigation', async () => {
    vi.useFakeTimers()
    const slots = { a: vi.fn(), b: vi.fn() }
    const ticks = { a: 0, b: 0 }
    const mounted = { a: 0, b: 0 }
    const unmounted = { a: 0, b: 0 }
    const Probe = defineComponent({
      props: { name: { type: String, required: true } },
      setup(props) {
        const name = props.name as 'a' | 'b'
        let timer: ReturnType<typeof setInterval>
        onMounted(() => {
          mounted[name]++
          timer = setInterval(() => { ticks[name]++ }, 100)
        })
        onBeforeUnmount(() => { clearInterval(timer); unmounted[name]++ })
        return () => h('text', { class: `probe-${name}` }, name)
      }
    })
    const { container } = render({
      setup: () => () => h(ShowcaseLayout, { browse: true, idPrefix: 'test-browser' }, {
        default: () => (['a', 'b'] as const).map(name => h(DemoSection, { name, title: name }, {
          default: () => { slots[name](); return h(Probe, { name }) }
        }))
      })
    })
    await nextTick()
    expect(slots.b).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    expect(ticks).toEqual({ a: 3, b: 0 })
    await select(container, 'test-browser', 'b')
    expect(unmounted.a).toBe(1)
    await vi.advanceTimersByTimeAsync(300)
    expect(ticks).toEqual({ a: 3, b: 3 })
    await select(container, 'test-browser', 'a')
    expect(mounted).toEqual({ a: 2, b: 1 })
    expect(unmounted.b).toBe(1)
    fireEvent.tap(container.querySelector('#test-browser-stress-toggle')!)
    await nextTick()
    expect(container.querySelectorAll('.probe-a, .probe-b')).toHaveLength(2)
    expect(container.querySelector('.showcase__browser')!.getAttribute('render-mode')).toBe('stress')
    fireEvent.tap(container.querySelector('#test-browser-stress-toggle')!)
    await nextTick()
    expect(container.querySelectorAll('.probe-a, .probe-b')).toHaveLength(1)
    cleanup()
    const before = { ...ticks }
    await vi.advanceTimersByTimeAsync(1000)
    expect(ticks).toEqual(before)
  })
})
