<script setup lang="ts">
import { ref } from 'vue'
import WdButton from '@wot-lynx/primitives/wd-button'
import { previewButtonAttrs } from '../lynx-dom'
import WdTransition from '@wot-lynx/primitives/wd-transition'

const show = ref(true)
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <text class="wd-h5-demo__section-title">上滑淡入 · fade-up</text>
    <view class="wd-h5-demo__row">
      <wd-button v-bind="previewButtonAttrs" type="primary" size="small" :aria-expanded="String(show)" @tap="show = !show">
        {{ show ? '收起详情' : '展开详情' }}
      </wd-button>
    </view>
    <wd-transition :show="show" name="fade-up" :duration="400">
      <view class="wd-h5-demo__panel">
        <text>周末读书会</text>
        <text class="wd-h5-demo__panel-label">周六 14:00 · 二楼阅览室</text>
      </view>
    </wd-transition>
  </scroll-view>
</template>
