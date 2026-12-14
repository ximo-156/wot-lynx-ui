/*
 * Native drop-menu popup. Public methods/events match wot 2.3.2; async requests
 * are invalidated on opposite requests and unmount. Child-owned header snapshots
 * avoid parent/child render recursion while retaining controlled title updates.
 */
<script lang="ts" setup>
import './index.css'

import { computed, getCurrentInstance, inject, onBeforeMount, onBeforeUnmount, ref, watch } from 'vue-lynx'
import WdPopup from '@wot-lynx/primitives/wd-popup'
import WdIcon from '@wot-lynx/primitives/wd-icon'
import { pushToQueue, removeFromQueue } from '@wot-lynx/core/common/clickoutside'
import { type Queue, queueKey } from '@wot-lynx/core/composables/useQueue'
import type { PopupType } from '@wot-lynx/primitives/wd-popup/types'
import { useParent } from '@wot-lynx/core/composables/useParent'
import { useAlive } from '@wot-lynx/core/composables/useAlive'
import { DROP_MENU_KEY } from '../wd-drop-menu/types'
import { isDef, parseStyle } from '@wot-lynx/core/common/util'
import { createStyleResolver } from '@wot-lynx/core/common/style'
import { callInterceptor } from '@wot-lynx/core/common/interceptor'
import { dorpMenuItemProps, type DropMenuItemExpose } from './types'

const props = defineProps(dorpMenuItemProps)
const emit = defineEmits<{
  (e: 'update:modelValue', value: string | number): void
  (e: 'change', event: { value: string | number; selectedItem: Record<string, any> }): void
  (e: 'open'): void
  (e: 'opened'): void
  (e: 'close'): void
  (e: 'closed'): void
}>()
const isAlive = useAlive()
const queue = inject<Queue | null>(queueKey, null)
const showWrapper = ref(false)
const showPop = ref(false)
let toggleRequest = 0
let opening = false
const { parent: dropMenu } = useParent(DROP_MENU_KEY)
const { proxy } = getCurrentInstance() as any
const position = computed<PopupType | undefined>(() => dropMenu.value ? dropMenu.value.props.direction === 'down' ? 'top' : 'bottom' : undefined)
const zIndex = computed(() => Number(dropMenu.value?.props.zIndex ?? 12))
const duration = computed(() => Number(dropMenu.value?.props.duration ?? 0))
const header = computed(() => {
  const selected = props.options.find((item) => props.modelValue === item[props.valueKey])
  return { title: props.title || selected?.[props.labelKey] || '', disabled: props.disabled, icon: props.icon, iconSize: props.iconSize }
})
watch(header, (value) => { dropMenu.value?.syncHeader(proxy.$.uid, value) }, { immediate: true })
const resolveRoot = createStyleResolver({ top: '0px', bottom: '0px' })
const rootStyle = computed(() => resolveRoot({
  'z-index': String(zIndex.value),
  top: position.value === 'top' ? `${dropMenu.value?.offset.value ?? 0}px` : '0px',
  bottom: position.value === 'bottom' ? `${dropMenu.value?.offset.value ?? 0}px` : '0px'
}, parseStyle(props.customStyle)))
/**
 * 下拉面板样式。
 *
 * `width: 100%` 是**刻意覆盖** wd-popup 的宽屏 Sheet 封顶（480px）：本面板
 * 是菜单栏的下拉层，要与整条菜单栏对齐，而不是变成居中的定宽卡片。customStyle
 * 在 wd-popup 的 Style Funnel 里最后合并，优先级最高。
 */
// Popup 的 fixed 容器以整个视口为准，外层偏移不会移动它。让面板在对应边留出菜单栏。
const popupStyle = computed(() => ({
  'margin-top': rootStyle.value.top,
  'margin-bottom': rootStyle.value.bottom,
  'max-height': props.popupHeight || (dropMenu.value ? `${dropMenu.value.availableHeight.value * 0.8}px` : '80%'),
  'width': '100%',
  ...parseStyle(props.customPopupStyle)
}))
const scrollViewStyle = computed(() => ({ height: props.popupHeight || 'auto' }))
watch(() => props.modelValue, (value) => {
  if (isDef(value) && typeof value !== 'number' && typeof value !== 'string') {
    console.error('[wot-design] warning(wd-drop-menu-item): the type of value should be a number or a string.')
  }
}, { immediate: true, deep: true })
onBeforeMount(() => {
  if (queue?.pushToQueue) queue.pushToQueue(proxy)
  else pushToQueue(proxy)
})
onBeforeUnmount(() => {
  ++toggleRequest
  opening = false
  dropMenu.value?.syncHeader(proxy.$.uid, null)
  if (queue?.removeFromQueue) queue.removeFromQueue(proxy)
  else removeFromQueue(proxy)
})
function getShowPop() { return showPop.value }
function choose(index: number) {
  if (!isAlive() || props.disabled || !props.options[index]) return
  const item = props.options[index]
  const value = item[props.valueKey] !== undefined ? item[props.valueKey] : item
  emit('update:modelValue', value)
  emit('change', { value, selectedItem: item })
  close()
}
function close() {
  const request = ++toggleRequest
  opening = false
  if (!isAlive() || !showPop.value) return
  callInterceptor(props.beforeToggle, {
    args: [{ status: false }],
    done: () => { if (isAlive() && request === toggleRequest) showPop.value = false }
  })
}
function open() {
  const request = ++toggleRequest
  // Disabled blocks header/options only; official imperative open remains usable.
  if (!isAlive() || showPop.value) return
  opening = true
  callInterceptor(props.beforeToggle, {
    args: [{ status: true }],
    done: () => {
      if (!isAlive() || request !== toggleRequest) return
      opening = false
      showWrapper.value = true
      showPop.value = true
    },
    canceled: () => { if (request === toggleRequest) opening = false },
    error: () => { if (request === toggleRequest) opening = false }
  })
}
function toggle() { if (showPop.value || opening) close(); else open() }
function afterLeave() {
  if (!isAlive() || showPop.value) return
  showWrapper.value = false
  emit('closed')
}
function beforeEnter() { if (isAlive()) emit('open') }
function afterEnter() { if (isAlive() && showPop.value) emit('opened') }
function beforeLeave() { if (isAlive()) emit('close') }
defineExpose<DropMenuItemExpose>({ getShowPop, open, close, toggle })
</script>

<template>
  <view v-if="showWrapper" :class="`wd-drop-item ${customClass}`" :style="rootStyle">
    <WdPopup v-model="showPop" :z-index="zIndex" :duration="duration" :position="position" :custom-style="popupStyle"
      :custom-class="`${customPopupClass} wd-drop-item__popup`" :responsive="false" :safe-area-inset-top="false" :modal="false" :close-on-click-modal="false" :root-portal="rootPortal"
      @before-enter="beforeEnter" @after-enter="afterEnter" @before-leave="beforeLeave" @after-leave="afterLeave">
      <slot>
        <scroll-view :style="scrollViewStyle" scroll-y scroll-with-animation :show-scrollbar="true">
          <view v-for="(item, index) in options" :key="index" @tap="choose(index)"
            :class="`wd-drop-item__option ${(item[valueKey] !== undefined ? item[valueKey] : item) === modelValue ? 'is-active' : ''}`">
            <view class="wd-drop-item__title">
              <text class="wd-drop-item__title-text">{{ item[labelKey] ? item[labelKey] : item }}</text>
              <text v-if="item[tipKey]" class="wd-drop-item__tip">{{ item[tipKey] }}</text>
            </view>
            <WdIcon v-if="(item[valueKey] !== undefined ? item[valueKey] : item) === modelValue" :name="iconName" custom-class="wd-drop-item__icon" />
          </view>
        </scroll-view>
      </slot>
    </WdPopup>
  </view>
</template>
