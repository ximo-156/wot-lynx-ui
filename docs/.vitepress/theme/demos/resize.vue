<script setup lang="ts">
import { ref } from 'vue'
import WdButton from '@wot-lynx/primitives/wd-button'
import { previewButtonAttrs } from '../lynx-dom'
import WdResize from '@wot-lynx/ui-layout/wd-resize'

const expanded = ref(false)
const dimensions = ref('正在测量')
function measure({ width, height }: { width: number; height: number }) {
  dimensions.value = `${Math.round(width)} × ${Math.round(height)} px`
}
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <text class="wd-h5-demo__section-title">监听内容尺寸</text>
    <view class="wd-h5-demo__panel">
      <wd-resize @resize="measure">
        <view :style="{ height: expanded ? '160px' : '80px', background: 'var(--wot-primary-1)', padding: '12px' }">
          <text>被测量区域</text>
        </view>
      </wd-resize>
      <text class="wd-h5-demo__panel-label" role="status">实际尺寸：{{ dimensions }}</text>
      <wd-button v-bind="previewButtonAttrs" type="primary" size="small" :aria-expanded="String(expanded)" @tap="expanded = !expanded">
        {{ expanded ? '缩小区域' : '放大区域' }}
      </wd-button>
    </view>
  </scroll-view>
</template>
