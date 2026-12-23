import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { createLynxApp, h, nextTick, previewButtonAttrs, ref, Transition, vShow, withDirectives } from '../../../../docs/.vitepress/theme/lynx-dom'
import { captureElement } from '../../../../scripts/visual-regression.mjs'

describe('文档预览截图时机', () => {
  const settings = { selector: '.wd-h5-phone__screen', settleMs: 0 }
  const url = 'https://example.org/components/button.html'

  function fixture() {
    const doc = document.implementation.createHTMLDocument()
    Object.defineProperty(doc, 'readyState', { value: 'complete' })
    doc.body.innerHTML = `<div class="wd-h5-preview" data-status="loading">
      <div class="wd-h5-phone__screen"><div class="wd-h5-screen-root"></div></div>
      <div class="wd-h5-preview__status">演示装载失败</div>
    </div>`
    const preview = doc.querySelector<HTMLElement>('.wd-h5-preview')!
    const screen = doc.querySelector<HTMLElement>(settings.selector)!
    screen.scrollIntoView = vi.fn()
    const rect = { x: 100, y: 80, width: 280, height: 508 }
    screen.getBoundingClientRect = () => rect as DOMRect
    const capture = vi.fn((_params: unknown) => ({ data: 'YWJj' }))
    const cdp = {
      async send(method: string, params: unknown) {
        if (method === 'Page.navigate') return { loaderId: 'new' }
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { loaderId: 'new' } } }
        if (method === 'Page.captureScreenshot') return capture(params)
        throw new Error(method)
      },
      evaluate: (expression: string) => runInNewContext(expression, { document: doc })
    }
    return { cdp, doc, preview, screen, rect, capture }
  }

  it('旧页 complete、SSR 空壳与异步占位都不会提前截图，稳定后重测位置', async () => {
    const { cdp, doc, preview, screen, rect, capture } = fixture()
    vi.useFakeTimers()
    try {
      const send = vi.spyOn(cdp, 'send')
      send.mockImplementationOnce(async () => ({ loaderId: 'new' }))
      send.mockImplementationOnce(async () => ({ frameTree: { frame: { loaderId: 'old' } } }))
      const result = captureElement(cdp, url, { ...settings, settleMs: 50 })
      await vi.advanceTimersByTimeAsync(50)
      expect(doc.head.querySelector('style')).toBeNull()
      await vi.advanceTimersByTimeAsync(100)
      expect(doc.head.querySelector('style')).not.toBeNull()
      preview.dataset.status = 'ready'
      await vi.advanceTimersByTimeAsync(100)
      expect(screen.scrollIntoView).not.toHaveBeenCalled()
      screen.firstElementChild!.append(doc.createElement('view'))
      await vi.advanceTimersByTimeAsync(60)
      expect(screen.scrollIntoView).toHaveBeenCalledOnce()
      expect(capture).not.toHaveBeenCalled()
      rect.y = 125
      await vi.advanceTimersByTimeAsync(50)
      expect((await result).toString()).toBe('abc')
      expect(capture).toHaveBeenCalledWith(expect.objectContaining({ clip: { ...rect, scale: 1 } }))
    } finally {
      vi.useRealTimers()
    }
  })

  it('演示装载错误直接报告，不截图错误面板', async () => {
    const { cdp, preview, capture } = fixture()
    preview.dataset.status = 'error'
    await expect(captureElement(cdp, url, settings)).rejects.toThrow('演示装载失败')
    expect(capture).not.toHaveBeenCalled()
  })
})

describe('文档预览 DOM 适配', () => {
  it('演示按钮通过 Enter 按下或空格释放激活同一 tap，不重复触发', () => {
    const onTap = vi.fn()
    const container = document.createElement('div')
    const app = createLynxApp({ setup: () => () => h('view', { ...previewButtonAttrs, onTap }, '展开详情') })
    app.mount(container)
    try {
      const button = container.querySelector<HTMLElement>('[role="button"]')!
      expect(button.tabIndex).toBe(0)
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      button.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }))
      const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
      button.dispatchEvent(space)
      expect(space.defaultPrevented).toBe(true)
      expect(onTap).toHaveBeenCalledOnce()
      button.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }))
      expect(onTap).toHaveBeenCalledTimes(2)
    } finally {
      app.unmount()
    }
  })
  it('日历的程序定位和用户滚动都使用实际滚动偏移', async () => {
    const top = ref(0)
    const onScroll = vi.fn()
    const container = document.createElement('div')
    const app = createLynxApp({
      setup: () => () => h('scroll-view', {
        'scroll-y': true, 'scroll-top': top.value, onScroll,
        style: { height: '100px', overflowY: 'auto' }
      }, [h('view', { style: { height: '400px' } }, 'long content')])
    })
    app.mount(container)
    try {
      const scrollView = container.firstElementChild as HTMLElement
      top.value = 180
      await nextTick()
      expect(scrollView.scrollTop).toBe(180)
      expect(scrollView.getAttribute('scroll-top')).toBe('180')
      scrollView.scrollTop = 210
      scrollView.dispatchEvent(new Event('scroll'))
      expect(onScroll.mock.calls[0][0].detail.scrollTop).toBe(210)
      top.value = 0
      await nextTick()
      expect(scrollView.scrollTop).toBe(0)
    } finally {
      app.unmount()
    }
  })

  it('将幕帘图片渲染为可加载的 img 并按图片原始宽高回传 load', () => {
    const onLoad = vi.fn()
    const container = document.createElement('div')
    const app = createLynxApp({ setup: () => () => h('image', { src: 'curtain.png', onLoad }) })
    app.mount(container)
    try {
      const img = container.querySelector('img')!
      expect(img.getAttribute('src')).toBe('curtain.png')
      Object.defineProperties(img, { naturalWidth: { value: 640 }, naturalHeight: { value: 320 } })
      img.dispatchEvent(new Event('load'))
      expect(onLoad.mock.calls[0][0].detail).toEqual({ width: 640, height: 320 })
    } finally {
      app.unmount()
    }
  })

  it('原生表单事件补齐 Lynx detail.value，输入后字数统计实时更新', async () => {
    const value = ref('')
    const details: unknown[] = []
    const container = document.createElement('div')
    const app = createLynxApp({
      setup: () => () => h('view', null, [
        h('textarea', {
          value: value.value,
          onInput: (event: any) => {
            details.push(event.detail)
            // 与 wd-textarea 的 handleInput 一样按 Lynx 的 detail.value 取值
            value.value = event.detail?.value ?? ''
          }
        }),
        h('text', { class: 'wd-textarea__count' }, `${Array.from(value.value).length}/50`)
      ])
    })
    app.mount(container)
    try {
      const textarea = container.querySelector('textarea')!
      textarea.value = '持续改善'
      textarea.dispatchEvent(new InputEvent('input', { bubbles: true }))
      await nextTick()

      expect(details).toEqual([{ value: '持续改善', cursor: 4 }])
      expect(textarea.value).toBe('持续改善')
      expect(container.querySelector('.wd-textarea__count')?.textContent).toBe('4/50')
    } finally {
      app.unmount()
    }
  })

  it('将 Lynx 的 svg content 渲染为 SVG 命名空间下的真实图形', async () => {
    const content = ref(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#000"/></svg>'
    )
    const container = document.createElement('div')
    const app = createLynxApp({
      setup: () => () => h('svg', {
        class: 'wd-preview-svg',
        content: content.value,
        style: { width: '12px', height: '12px' }
      })
    })
    app.mount(container)
    try {
      const svg = container.querySelector('svg')!
      expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg')
      expect(svg.getAttribute('class')).toBe('wd-preview-svg')
      expect(svg.querySelector('rect')?.namespaceURI).toBe('http://www.w3.org/2000/svg')

      content.value = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="5" r="4"/></svg>'
      await nextTick()
      expect(svg.querySelector('circle')).not.toBeNull()
      expect(svg.querySelector('rect')).toBeNull()
    } finally {
      app.unmount()
    }
  })

  it('过渡期间更新 class 和关闭后的 style 不会让遮罩残留', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      setTimeout(() => callback(0), 16)
    )

    const visible = ref(true)
    const customClass = ref('is-original')
    const color = ref('red')
    const afterLeave = vi.fn()
    const container = document.createElement('div')
    const app = createLynxApp({
      setup: () => () => h(Transition, {
        name: 'fade',
        duration: { enter: 32, leave: 32 },
        onAfterLeave: afterLeave
      }, {
        default: () => withDirectives(h('view', {
          class: ['wd-overlay', customClass.value],
          style: { display: 'flex', color: color.value }
        }, 'mask'), [[vShow, visible.value]])
      })
    })

    try {
      app.mount(container)
      const mask = container.querySelector('.wd-overlay') as HTMLElement

      visible.value = false
      await nextTick()
      expect(mask.classList.contains('fade-leave-active')).toBe(true)

      // VitePress preview props can refresh while the leave animation is running.
      customClass.value = 'is-refreshed'
      await nextTick()
      expect(mask.classList.contains('fade-leave-active')).toBe(true)

      await vi.advanceTimersByTimeAsync(120)
      await nextTick()
      expect(afterLeave).toHaveBeenCalledTimes(1)
      expect(mask.style.display).toBe('none')

      // A style-only refresh after close must not undo v-show's hidden state.
      color.value = 'green'
      await nextTick()
      expect(mask.style.color).toBe('green')
      expect(mask.style.display).toBe('none')

      visible.value = true
      await nextTick()
      expect(mask.style.display).toBe('flex')
      expect(mask.classList.contains('is-refreshed')).toBe(true)
    } finally {
      app.unmount()
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })
})
