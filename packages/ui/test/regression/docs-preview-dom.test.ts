import { describe, expect, it, vi } from 'vitest'
import { createLynxApp, h, nextTick, ref, Transition, vShow, withDirectives } from '../../../../docs/.vitepress/theme/lynx-dom'

describe('文档预览 DOM 适配', () => {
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
