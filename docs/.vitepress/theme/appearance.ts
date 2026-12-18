import { nextTick, type Ref } from 'vue'

export type Appearance = 'light' | 'dark'

interface ViewTransition {
  ready: Promise<void>
  finished: Promise<void>
  updateCallbackDone: Promise<void>
  skipTransition(): void
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransition
}

/**
 * 切换文档外观。
 *
 * 文档与右侧组件预览共用 VitePress 的 `isDark`（唯一事实来源），所以无论点击
 * 顶栏外观开关还是预览里的「浅色 / 深色」都会同步两边。
 *
 * 支持 View Transition API 时，暗色层以右上角（外观开关所在位置）为圆心向外
 * 扩散，直到覆盖左下角；系统开启「减少动态效果」或浏览器不支持时直接切换。
 */
export function setAppearance(isDark: Ref<boolean>, target: Appearance) {
  const dark = target === 'dark'
  if (isDark.value === dark) return

  const doc = typeof document === 'undefined' ? undefined : (document as DocumentWithViewTransition)
  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (!doc || typeof doc.startViewTransition !== 'function' || reduceMotion) {
    isDark.value = dark
    return
  }

  const transition = doc.startViewTransition(async () => {
    isDark.value = dark
    await nextTick()
  })

  transition.ready
    .then(() => {
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      // 圆心在右上角；半径取对角线，最晚覆盖到左下角。
      const radius = Math.hypot(viewportWidth, viewportHeight)
      const origin = `${viewportWidth}px 0px`

      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${origin})`, `circle(${radius}px at ${origin})`]
        },
        {
          duration: 640,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)'
        } as KeyframeAnimationOptions
      )
    })
    .catch(() => {
      // 过渡被下一次切换打断或已被跳过时不额外处理，主题状态已经更新。
    })
}
