<script setup lang="ts">
import { ref } from 'vue'
import WdButton from '@wot-lynx/primitives/wd-button'
import { previewButtonAttrs } from '../lynx-dom'
import WdRootPortal from '@wot-lynx/primitives/wd-root-portal'

const visible = ref(true)
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <text class="wd-h5-demo__section-title">底部固定条</text>
    <view class="wd-h5-demo__panel">
      <text class="wd-h5-demo__panel-label">切换预览主题，查看根容器中的固定条如何跟随主题变化。</text>
      <wd-button v-bind="previewButtonAttrs" type="primary" size="small" :aria-expanded="String(visible)" @tap="visible = !visible">
        {{ visible ? '隐藏固定条' : '显示固定条' }}
      </wd-button>
    </view>
    <wd-root-portal v-if="visible">
      <view class="wd-h5-demo__panel" style="position: fixed; inset: auto 0 0">
        <text class="wd-h5-demo__tag">已选 2 件</text>
        <text class="wd-h5-demo__panel-label">合计 ¥68.00</text>
      </view>
    </wd-root-portal>
  </scroll-view>
</template>
