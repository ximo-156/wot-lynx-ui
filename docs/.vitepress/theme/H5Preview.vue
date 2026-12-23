<script setup lang="ts">
/** Real canvas dimensions, separate renderer mount points, and a body-level Web preview. */
import { computed, h, nextTick, onBeforeUnmount, onMounted, provide, ref, watch, type App, type Component } from 'vue'
import { useData } from 'vitepress'
import { SCROLL_LOCK_TARGET_KEY } from '../../../packages/core/src/composables/useLockScroll'
import { VIEWPORT_BREAKPOINTS } from '@wot-lynx/core/common/viewport'
import WdConfigProvider from 'wot-lynx-ui/components/wd-config-provider/wd-config-provider.vue'
import { capturePreviewViewport, createLynxApp, installLynxGlobals, setPreviewViewport } from './lynx-dom'
import { installPreviewHostCapabilities } from './preview-host'
import { loadDemo } from './demo-registry'
import { setAppearance } from './appearance'

const props = defineProps<{ name: string }>()
const slug = computed(() => props.name)
// 预览主题与文档外观共用 isDark，切换文档外观或预览里的浅色/深色按钮两边都会同步。
const { isDark } = useData()
// SSR 拿不到 localStorage 中的外观偏好，先按浅色渲染，挂载后再跟随 isDark，避免水合不一致。
const themeReady = ref(false)
const theme = computed<'light' | 'dark'>(() => (themeReady.value && isDark.value ? 'dark' : 'light'))
const themeClass = computed(() => `wot-theme-${theme.value}`)

function setTheme(value: 'light' | 'dark') {
  setAppearance(isDark, value)
}
const mode = ref<'phone' | 'desktop'>('phone')
const status = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('')
const reloadKey = ref(0)
const mounted = ref(false)
const desktopWidth = ref(1280)
const widths = [768, 1024, 1280, 1440]
const windowWidth = ref(1600)
const windowHeight = ref(1000)
// Do not scale gesture coordinates or claim a larger canvas than can be shown.
const desktopCanvasWidth = computed(() => Math.max(1, Math.min(desktopWidth.value, windowWidth.value - 32)))
const desktopCanvasHeight = computed(() => Math.max(1, Math.min(720, windowHeight.value - 180)))
const desktopStyle = computed(() => ({ width: `${desktopCanvasWidth.value}px`, height: `${desktopCanvasHeight.value}px` }))
const activeSize = computed(() => mode.value === 'desktop' ? `${desktopCanvasWidth.value}x${desktopCanvasHeight.value}` : 'phone')
const canvasWidth = ref(0)
const canvasHeight = ref(0)
const phoneScreen = ref<HTMLDivElement>()
const phoneMount = ref<HTMLDivElement>()
const desktopScreen = ref<HTMLDivElement>()
const desktopMount = ref<HTMLDivElement>()
const dialog = ref<HTMLDivElement>()
const closeButton = ref<HTMLButtonElement>()
let app: App | null = null
let generation = 0
let observer: ResizeObserver | null = null
let restoreViewport: (() => void) | null = null
let previousFocus: HTMLElement | null = null
let previousOverflow: string | null = null

function syncWindow() {
  windowWidth.value = window.innerWidth
  windowHeight.value = window.innerHeight
}

function disposeDemo() {
  observer?.disconnect()
  observer = null
  try { app?.unmount() } catch (error) { console.warn('[H5Preview] unmount', error) }
  app = null
  restoreViewport?.()
  restoreViewport = null
}

function syncCanvas(screen: HTMLDivElement) {
  if (!screen.isConnected || !screen.clientWidth || !screen.clientHeight) return
  canvasWidth.value = screen.clientWidth
  canvasHeight.value = screen.clientHeight
  setPreviewViewport(canvasWidth.value, canvasHeight.value)
}

async function mountDemo() {
  if (!mounted.value) return
  const request = ++generation
  disposeDemo()
  status.value = 'loading'
  errorMessage.value = ''
  await nextTick() // v-if/Teleport refs must point to the NEW mount container.
  if (!mounted.value || request !== generation) return
  const screen = mode.value === 'phone' ? phoneScreen.value : desktopScreen.value
  const container = mode.value === 'phone' ? phoneMount.value : desktopMount.value
  if (!screen || !container) return
  try {
    const Demo = await loadDemo(slug.value)
    if (!mounted.value || request !== generation || !container.isConnected) return
    restoreViewport = capturePreviewViewport()
    installLynxGlobals()
    syncCanvas(screen)
    installPreviewHostCapabilities()
    const Shell = { setup() {
      provide(SCROLL_LOCK_TARGET_KEY, () => screen.querySelector<HTMLElement>('.wd-h5-demo') || screen)
      return () => h(WdConfigProvider as Component,
        { theme: theme.value, customClass: 'wd-h5-screen-root' }, { default: () => h(Demo) })
    } }
    app = createLynxApp(Shell)
    app.config.errorHandler = error => {
      if (request !== generation) return
      console.error('[H5Preview]', error)
      status.value = 'error'
      errorMessage.value = `演示渲染失败：${String((error as Error)?.message || error)}`
    }
    app.mount(container)
    if (!errorMessage.value) status.value = 'ready'
    observer = new ResizeObserver(() => { if (request === generation) syncCanvas(screen) })
    observer.observe(screen)
  } catch (error) {
    if (!mounted.value || request !== generation) return
    disposeDemo()
    status.value = 'error'
    errorMessage.value = `演示装载失败：${String((error as Error)?.message || error)}`
  }
}

function closeDesktop() { mode.value = 'phone' }
function onKeydown(event: KeyboardEvent) {
  if (mode.value !== 'desktop') return
  if (event.key === 'Escape') {
    event.preventDefault()
    closeDesktop()
  } else if (event.key === 'Tab' && dialog.value) {
    const targets = Array.from(dialog.value.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex="0"]'))
      .filter(element => element.getClientRects().length)
    const first = targets[0]
    const last = targets[targets.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }
}

watch(mode, async value => {
  if (!mounted.value) return
  if (value === 'desktop') {
    previousFocus = document.activeElement as HTMLElement
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    await nextTick()
    if (mode.value === 'desktop') closeButton.value?.focus()
  } else {
    if (previousOverflow !== null) document.body.style.overflow = previousOverflow
    previousOverflow = null
    await nextTick()
    if (previousFocus?.isConnected) previousFocus.focus()
    previousFocus = null
  }
})
watch([slug, mode, activeSize, reloadKey], mountDemo, { flush: 'post' })
onMounted(() => {
  mounted.value = true
  themeReady.value = true
  syncWindow()
  window.addEventListener('resize', syncWindow)
  window.addEventListener('keydown', onKeydown)
  void mountDemo()
})
onBeforeUnmount(() => {
  mounted.value = false
  ++generation
  disposeDemo()
  window.removeEventListener('resize', syncWindow)
  window.removeEventListener('keydown', onKeydown)
  if (previousOverflow !== null) document.body.style.overflow = previousOverflow
  previousOverflow = null
})
</script>

<template>
  <div id="component-preview" class="wd-h5-preview" :class="`is-${mode}`" :data-status="status">
    <div class="wd-h5-preview__bar">
      <span class="wd-h5-preview__title"><span class="wd-h5-preview__dot" />组件预览</span>
      <span class="wd-h5-preview__name">{{ slug }}</span>
      <div class="wd-h5-preview__actions" role="group" aria-label="预览模式和主题">
        <button class="wd-h5-preview__btn" :class="{ 'is-active': mode === 'phone' }" :aria-pressed="mode === 'phone'" type="button" @click="mode = 'phone'">手机</button>
        <button class="wd-h5-preview__btn" :class="{ 'is-active': mode === 'desktop' }" :aria-pressed="mode === 'desktop'" type="button" @click="mode = 'desktop'">桌面 / Web</button>
        <button class="wd-h5-preview__btn" :class="{ 'is-active': theme === 'light' }" :aria-pressed="theme === 'light'" type="button" @click="setTheme('light')">浅色</button>
        <button class="wd-h5-preview__btn" :class="{ 'is-active': theme === 'dark' }" :aria-pressed="theme === 'dark'" type="button" @click="setTheme('dark')">深色</button>
        <button class="wd-h5-preview__btn" type="button" @click="reloadKey++">重载</button>
      </div>
    </div>
    <div v-if="mode === 'phone'" class="wd-h5-preview__stage">
      <div class="wd-h5-phone" :class="themeClass">
        <span class="wd-h5-phone__side wd-h5-phone__side--action" aria-hidden="true" />
        <span class="wd-h5-phone__side wd-h5-phone__side--volume-up" aria-hidden="true" />
        <span class="wd-h5-phone__side wd-h5-phone__side--volume-down" aria-hidden="true" />
        <span class="wd-h5-phone__side wd-h5-phone__side--power" aria-hidden="true" />
        <div class="wd-h5-phone__frame">
          <div class="wd-h5-phone__bezel">
            <div class="wd-h5-phone__display">
              <div class="wd-h5-phone__island" aria-hidden="true"><span class="wd-h5-phone__lens" /></div>
              <div class="wd-h5-phone__statusbar" aria-hidden="true">
                <span class="wd-h5-phone__time">9:41</span>
                <span class="wd-h5-phone__status-icons">
                  <svg class="wd-h5-phone__icon wd-h5-phone__icon--signal" viewBox="0 0 18 12" fill="currentColor">
                    <rect x="0" y="8" width="3" height="4" rx="1" />
                    <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
                    <rect x="10" y="3" width="3" height="9" rx="1" />
                    <rect x="15" y="0" width="3" height="12" rx="1" />
                  </svg>
                  <svg class="wd-h5-phone__icon wd-h5-phone__icon--wifi" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                    <path d="M1.4 4.2a9.4 9.4 0 0 1 13.2 0" />
                    <path d="M4 6.9a5.7 5.7 0 0 1 8 0" />
                    <path d="M6.6 9.5a2.1 2.1 0 0 1 2.8 0" />
                    <circle cx="8" cy="11" r=".6" fill="currentColor" stroke="none" />
                  </svg>
                  <svg class="wd-h5-phone__icon wd-h5-phone__icon--battery" viewBox="0 0 26 12" fill="none">
                    <rect x=".8" y=".8" width="21" height="10.4" rx="3.2" stroke="currentColor" stroke-opacity=".4" stroke-width="1.2" />
                    <rect x="2.4" y="2.4" width="15.4" height="7.2" rx="1.8" fill="currentColor" />
                    <rect x="23.2" y="4" width="1.8" height="4" rx=".9" fill="currentColor" fill-opacity=".45" />
                  </svg>
                </span>
              </div>
              <div ref="phoneScreen" class="wd-h5-phone__screen" data-lynx-viewport :class="`is-${theme}`" :data-viewport-width="canvasWidth" :data-viewport-height="canvasHeight">
                <div ref="phoneMount" class="wd-h5-preview__mount" />
                <div v-if="status !== 'ready'" class="wd-h5-preview__status" role="status">{{ status === 'error' ? errorMessage : '加载中…' }}</div>
              </div>
              <div class="wd-h5-phone__homebar" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </div>
    <p class="wd-h5-preview__hint">{{ canvasWidth }} × {{ canvasHeight }} px · {{ mode === 'phone' ? '手机画布' : '桌面画布' }}</p>
    <Teleport to="body">
      <div v-if="mounted && mode === 'desktop'" class="wd-h5-desktop" @click.self="closeDesktop">
        <div ref="dialog" class="wd-h5-desktop__dialog" role="dialog" aria-modal="true" aria-label="组件桌面 Web 预览">
          <div class="wd-h5-desktop__chrome">
            <span class="wd-h5-desktop__url">{{ slug }} · Web</span>
            <label class="wd-h5-desktop__width">目标宽度
              <select v-model.number="desktopWidth" aria-label="桌面预览宽度"><option v-for="value in widths" :key="value" :value="value">{{ value }} px</option></select>
            </label>
            <span class="wd-h5-desktop__size">实际 {{ desktopCanvasWidth }} × {{ desktopCanvasHeight }}</span>
            <button class="wd-h5-preview__btn" type="button" @click="setTheme(theme === 'light' ? 'dark' : 'light')">{{ theme === 'light' ? '深色' : '浅色' }}</button>
            <button class="wd-h5-preview__btn" type="button" @click="reloadKey++">重载</button>
            <button ref="closeButton" class="wd-h5-preview__btn" type="button" aria-label="关闭桌面预览" @click="closeDesktop">收起</button>
          </div>
          <div
            ref="desktopScreen" class="wd-h5-desktop__screen" data-lynx-viewport
            :class="[themeClass, `is-${theme}`, { 'wd-h5-desktop__screen--wide': desktopCanvasWidth >= VIEWPORT_BREAKPOINTS.wide }]"
            :style="desktopStyle" :data-viewport-width="desktopCanvasWidth" :data-viewport-height="desktopCanvasHeight"
          >
            <div ref="desktopMount" class="wd-h5-preview__mount" />
            <div v-if="status !== 'ready'" class="wd-h5-preview__status" role="status">{{ status === 'error' ? errorMessage : '加载中…' }}</div>
          </div>
          <p v-if="desktopCanvasWidth < desktopWidth" class="wd-h5-desktop__notice">当前窗口较窄，画布按实际可用宽度渲染；扩大窗口可查看目标尺寸。</p>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.wd-h5-preview { min-width: 0; border: var(--wot-stroke-main) solid var(--vp-c-divider); border-radius: var(--wot-radius-extra-large); overflow: hidden; background: var(--vp-c-bg-soft); }
.wd-h5-preview__bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--wot-spacing-tight); padding: var(--wot-padding-main) var(--wot-padding-loose); border-bottom: var(--wot-stroke-main) solid var(--vp-c-divider); background: var(--vp-c-bg); }
.wd-h5-preview__title { display: inline-flex; align-items: center; gap: var(--wot-spacing-extra-tight); font-size: var(--wot-typography-body-size-large); font-weight: var(--wot-font-weight-medium); }
.wd-h5-preview__dot { width: var(--wot-n-8); height: var(--wot-n-8); border-radius: 50%; background: var(--vp-c-brand-1); }
.wd-h5-preview__name { color: var(--vp-c-text-2); font-family: var(--vp-font-family-mono); font-size: var(--wot-typography-label-size-main); }
.wd-h5-preview__actions { display: flex; flex-wrap: wrap; gap: var(--wot-spacing-extra-tight); width: 100%; }
.wd-h5-preview__btn { border: var(--wot-stroke-main) solid var(--vp-c-border); background: var(--vp-c-bg); color: var(--vp-c-text-2); border-radius: var(--wot-radius-main); padding: var(--wot-padding-ultra-tight) var(--wot-padding-tight); font-size: var(--wot-typography-label-size-main); cursor: pointer; line-height: var(--wot-typography-body-line-height-size-main); white-space: nowrap; }
.wd-h5-preview__btn.is-active { border-color: var(--vp-c-brand-1); color: var(--vp-c-brand-1); font-weight: var(--wot-font-weight-medium); }
.wd-h5-preview__btn:focus-visible, select:focus-visible { outline: var(--wot-stroke-bold) solid var(--vp-c-brand-1); outline-offset: var(--wot-n-2); }
.wd-h5-preview__stage { display: flex; justify-content: center; padding: var(--wot-padding-loose) var(--wot-padding-main) var(--wot-padding-extra-loose); }
/* Each preview surface has its own complete foreground/background pair. */
/* 手机外壳按真机比例绘制：金属中框、黑色窄边、灵动岛与侧边按键；画布尺寸由实际屏幕决定。 */
.wd-h5-phone { position: relative; width: min(300px, 100%); height: 580px; color: var(--wot-text-main); filter: drop-shadow(0 28px 40px rgba(13, 15, 27, 0.3)); }
.wd-h5-phone__frame { height: 100%; padding: 4px; border-radius: 50px; background: linear-gradient(145deg, #e6e8ee 0%, #9599a4 11%, #4e515c 27%, #b9bcc5 42%, #6d707a 57%, #2e3037 73%, #7e818b 88%, #cdd0d8 100%); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.55), inset 0 0 0 2px rgba(8, 9, 14, 0.5); }
.wd-h5-phone__bezel { height: 100%; padding: 6px; border-radius: 46px; background: #020307; box-shadow: inset 0 0 0 1px #23252e, inset 0 0 3px rgba(0, 0, 0, 0.9); }
.wd-h5-phone__display { position: relative; height: 100%; display: flex; flex-direction: column; overflow: hidden; border-radius: 40px; background: var(--wot-filled-bottom); color: var(--wot-text-main); isolation: isolate; }
.wd-h5-phone__side { position: absolute; z-index: 2; width: 3px; border-radius: 2px; background: linear-gradient(180deg, #d1d4dc, #656973 28%, #989ca6 55%, #3c3f47 80%, #6f7380); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.3); }
.wd-h5-phone__side--action { left: -2px; top: 98px; height: 18px; }
.wd-h5-phone__side--volume-up { left: -2px; top: 144px; height: 34px; }
.wd-h5-phone__side--volume-down { left: -2px; top: 190px; height: 34px; }
.wd-h5-phone__side--power { right: -2px; top: 172px; height: 54px; }
.wd-h5-phone__island { position: absolute; top: 9px; left: 50%; z-index: 6; display: flex; align-items: center; justify-content: flex-end; width: 82px; height: 24px; padding-right: 8px; border-radius: 999px; background: #030407; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.55); transform: translateX(-50%); }
.wd-h5-phone__lens { width: 10px; height: 10px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #3d5270 0%, #111a2b 40%, #03050a 72%, #000 100%); box-shadow: inset 0 0 0 1px rgba(82, 112, 154, 0.35); }
.wd-h5-phone__statusbar { flex: none; height: 34px; padding: 0 18px 0 22px; display: flex; align-items: center; justify-content: space-between; color: var(--wot-text-main); }
.wd-h5-phone__time { font-size: 13px; font-weight: 600; line-height: 1; letter-spacing: 0.01em; font-variant-numeric: tabular-nums; }
.wd-h5-phone__status-icons { display: flex; align-items: center; gap: 4px; }
.wd-h5-phone__icon { display: block; height: 11px; }
.wd-h5-phone__icon--signal { width: 16px; }
.wd-h5-phone__icon--wifi { width: 15px; }
.wd-h5-phone__icon--battery { width: 25px; }
.wd-h5-phone__screen, .wd-h5-desktop__screen { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; transform: translate(0); background: var(--wot-filled-bottom); color: var(--wot-text-main); overflow: hidden; }
:is(.wd-h5-phone__screen, .wd-h5-desktop__screen).is-light { color-scheme: only light; }
:is(.wd-h5-phone__screen, .wd-h5-desktop__screen).is-dark { color-scheme: only dark; }
.wd-h5-phone__screen { flex: 1; }
.wd-h5-preview__mount { width: 100%; height: 100%; min-height: 0; }
.wd-h5-preview__status { position: absolute; inset: 0; display: flex; justify-content: center; align-items: center; padding: var(--wot-padding-ultra-loose); font-size: var(--wot-typography-label-size-main); color: var(--wot-text-secondary); text-align: center; background: var(--wot-filled-bottom); z-index: 30; }
.wd-h5-phone__homebar { flex: none; height: 18px; display: flex; align-items: center; justify-content: center; }
.wd-h5-phone__homebar::after { content: ''; width: 104px; height: 4px; border-radius: 999px; background: currentColor; opacity: 0.7; }
.wd-h5-preview__hint { margin: 0; padding: 0 var(--wot-padding-loose) var(--wot-padding-main); font-size: var(--wot-typography-label-size-main); color: var(--vp-c-text-2); text-align: center; }
.wd-h5-desktop { position: fixed; inset: 0; z-index: 200; display: flex; justify-content: center; align-items: center; padding: var(--wot-padding-extra-loose); background: var(--wot-opac-7_55); }
.wd-h5-desktop__dialog { max-width: 100%; display: flex; flex-direction: column; overflow: hidden; border-radius: var(--wot-radius-extra-large); background: var(--vp-c-bg); box-shadow: 0 var(--wot-n-24) var(--wot-n-64) var(--wot-opac-6_30); }
.wd-h5-desktop__chrome { display: flex; flex-wrap: wrap; align-items: center; gap: var(--wot-spacing-tight); padding: var(--wot-padding-main) var(--wot-padding-loose); border-bottom: var(--wot-stroke-main) solid var(--vp-c-divider); background: var(--vp-c-bg-soft); }
.wd-h5-desktop__url { flex: 1; min-width: 80px; font-size: var(--wot-typography-label-size-main); font-family: var(--vp-font-family-mono); }
.wd-h5-desktop__width { display: flex; align-items: center; gap: var(--wot-spacing-extra-tight); font-size: var(--wot-typography-label-size-main); }
.wd-h5-desktop__width select { border: var(--wot-stroke-main) solid var(--vp-c-border); border-radius: var(--wot-radius-main); padding: var(--wot-padding-super-tight) var(--wot-padding-tight); background: var(--vp-c-bg); color: var(--vp-c-text-1); }
.wd-h5-desktop__size { font-size: var(--wot-typography-label-size-main); color: var(--vp-c-text-2); }
.wd-h5-desktop__screen { flex: none; }
.wd-h5-desktop__notice { margin: 0; padding: var(--wot-padding-tight) var(--wot-padding-loose); font-size: var(--wot-typography-label-size-main); color: var(--vp-c-text-2); }
</style>
