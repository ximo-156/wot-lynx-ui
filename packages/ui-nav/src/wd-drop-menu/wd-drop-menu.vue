/*
 * wd-drop-menu — native menu header and overlay.
 * Child-owned primitive snapshots keep controlled titles reactive without
 * subscribing the parent render to child props (inline options may be recreated
 * on every parent render). Measurements are scoped and latest-request guarded.
 */
<script lang="ts" setup>
import './index.css'

import { computed, inject, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue-lynx'
import WdOverlay from '@wot-lynx/primitives/wd-overlay'
import WdIcon from '@wot-lynx/primitives/wd-icon'
import { closeOther } from '@wot-lynx/core/common/clickoutside'
import { type Queue, queueKey } from '@wot-lynx/core/composables/useQueue'
import { getRect, parseStyle, toViewportRect, uuid, type RectResult } from '@wot-lynx/core/common/util'
import { useViewportSize } from '@wot-lynx/core/composables/useWideViewport'
import { useChildren } from '@wot-lynx/core/composables/useChildren'
import { useAlive } from '@wot-lynx/core/composables/useAlive'
import { DROP_MENU_KEY, dropMenuProps, type DropMenuHeader } from './types'

const props = defineProps(dropMenuProps)
const emit = defineEmits(['tap'])
const isAlive = useAlive()
const queue = inject<Queue | null>(queueKey, null)
const dropMenuId = `dropMenuId${uuid()}`
const offset = ref(0)
const { height: windowHeight, width: windowWidth } = useViewportSize()
const availableHeight = computed(() => Math.max(0, windowHeight.value - offset.value))
const { linkChildren, children } = useChildren(DROP_MENU_KEY)
const headers = reactive<Record<number, DropMenuHeader>>({})
let foldRequest = 0
let overlayTimer: ReturnType<typeof setTimeout> | undefined

function syncHeader(uid: number, header: DropMenuHeader | null) {
  if (header === null) { delete headers[uid]; return }
  const previous = headers[uid]
  if (!previous || previous.title !== header.title || previous.disabled !== header.disabled || previous.icon !== header.icon || previous.iconSize !== header.iconSize) {
    headers[uid] = header
  }
}
function headerFor(child: any): DropMenuHeader {
  return headers[child.$.uid] || { title: '', disabled: false, icon: 'caret-down', iconSize: '18px' }
}
function isChildActive(child: any): boolean {
  return Boolean(child?.$?.exposed?.getShowPop?.())
}
const showOverlay = computed(() => children.some(isChildActive))
const overlayVisible = ref(false)
// Overlay 默认显式下发全屏高度，仅设 bottom 无法给向上展开的菜单让出标题栏。
const modalStyle = computed(() => ({
  top: props.direction === 'down' ? `${offset.value}px` : '0px',
  bottom: props.direction === 'up' ? `${offset.value}px` : '0px',
  height: `${availableHeight.value}px`
}))

watch(showOverlay, (show) => {
  if (overlayTimer) clearTimeout(overlayTimer)
  if (show) {
    overlayVisible.value = true
    overlayTimer = undefined
  } else {
    overlayTimer = setTimeout(() => {
      if (isAlive()) overlayVisible.value = false
      overlayTimer = undefined
    }, 16)
  }
})
linkChildren({ props, fold, offset, availableHeight, syncHeader })
watch(() => props.direction, (direction) => {
  ++foldRequest
  if (!['up', 'down'].includes(direction)) {
    console.error("[wot ui] warning(wd-drop-menu): direction must be 'up' or 'down'")
  }
  if (showOverlay.value) nextTick(() => { void updateOffset() })
}, { immediate: true })
watch(() => props.customStyle, () => {
  ++foldRequest
  if (showOverlay.value) nextTick(() => { void updateOffset() })
}, { deep: true })
watch([windowWidth, windowHeight], () => {
  if (showOverlay.value) nextTick(() => { void updateOffset() })
})
onBeforeUnmount(() => {
  ++foldRequest
  if (overlayTimer) clearTimeout(overlayTimer)
})
function applyOffset(rect: RectResult) {
  const { top, bottom } = toViewportRect(rect)
  const distance = props.direction === 'down' ? bottom : windowHeight.value - top
  offset.value = Math.max(0, Math.min(windowHeight.value, distance || 0))
}
async function updateOffset() {
  const request = ++foldRequest
  const rect = await getRect(`#${dropMenuId}`)
  if (isAlive() && request === foldRequest && rect) applyOffset(rect)
}
function toggle(child: any) {
  if (!child || headerFor(child).disabled) return
  if (queue?.closeOther) queue.closeOther(child)
  else closeOther(child)
  fold(child)
}
function fold(child?: any) {
  const request = ++foldRequest
  if (!child) return
  getRect(`#${dropMenuId}`).then((rect) => {
    if (!isAlive() || request !== foldRequest || !rect || !children.includes(child) || headerFor(child).disabled) return
    applyOffset(rect)
    child.$?.exposed?.toggle?.()
  })
}
function handleClickOverlay() {
  if (!props.closeOnClickModal) return
  ++foldRequest
  children.forEach((child) => child.$?.exposed?.close?.())
}
function handleRootTap(event: any) { emit('tap', event) }
</script>

<template>
  <view :style="parseStyle(customStyle)" :class="`wd-drop-menu ${customClass}`" @tap.stop.prevent="handleRootTap" :id="dropMenuId">
    <WdOverlay v-if="modal" :show="overlayVisible" :duration="duration" :z-index="zIndex" :custom-style="modalStyle" @click="handleClickOverlay" />
    <view class="wd-drop-menu__list">
      <view v-for="child in children" :key="child.$.uid" @tap="toggle(child)"
        :class="`wd-drop-menu__option ${headerFor(child).disabled ? 'is-disabled' : ''} ${isChildActive(child) ? 'is-active' : ''}`">
        <view class="wd-drop-menu__option-title">
          <view class="wd-drop-menu__option-title-text"><text>{{ headerFor(child).title }}</text></view>
          <WdIcon :name="headerFor(child).icon" :size="headerFor(child).iconSize" custom-class="wd-drop-menu__arrow" />
        </view>
      </view>
    </view>
    <slot />
  </view>
</template>
