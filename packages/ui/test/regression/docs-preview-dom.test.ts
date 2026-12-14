import { describe, expect, it, vi } from 'vitest'
import { createLynxApp, h, nextTick, ref } from '../../../../docs/.vitepress/theme/lynx-dom'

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
})
