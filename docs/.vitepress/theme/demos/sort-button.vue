<script setup lang="ts">
import { computed, ref } from 'vue'
import WdSortButton from '@wot-lynx/ui-display/wd-sort-button'

const direction = ref<-1 | 0 | 1>(0)
const products = [
  { name: '帆布袋', price: 39 },
  { name: '笔记本', price: 18 },
  { name: '保温杯', price: 68 }
]
const sorted = computed(() => direction.value === 0 ? products :
  [...products].sort((a, b) => direction.value * (a.price - b.price)))
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <text class="wd-h5-demo__section-title">按价格排序</text>
    <view class="wd-h5-demo__panel">
      <view class="wd-h5-demo__row">
        <wd-sort-button v-model="direction" title="价格" allow-reset line />
        <text class="wd-h5-demo__tag">{{ direction === 0 ? '默认顺序' : direction === 1 ? '从低到高' : '从高到低' }}</text>
      </view>
      <view v-for="item in sorted" :key="item.name" class="wd-h5-demo__row" style="justify-content: space-between">
        <text>{{ item.name }}</text>
        <text>¥{{ item.price }}</text>
      </view>
    </view>
    <text class="wd-h5-demo__panel-label">连续点击价格，依次切换升序、降序和默认顺序。</text>
  </scroll-view>
</template>
