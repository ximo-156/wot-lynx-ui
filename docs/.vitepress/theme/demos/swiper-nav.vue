<script setup lang="ts">
/**
 * SwiperNav 轮播导航 — 文档站 H5 预览演示（手工编写）。
 */
import { ref } from 'vue'
import WdSwiperNav from '@wot-lynx/ui-display/wd-swiper-nav'

const navTypes = ['dots', 'dots-bar', 'fraction'] as const
const total = 4
const current = ref(0)
const lastEvent = ref('尚未操作')

function onChange(event: { dir: 'prev' | 'next'; source: string }) {
  const offset = event.dir === 'prev' ? -1 : 1
  current.value = (current.value + offset + total) % total
  lastEvent.value = `${event.source}: ${event.dir}`
}
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">dots / dots-bar / fraction</text>
      <view class="wd-h5-demo__panel">
        <view
          v-for="navType in navTypes"
          :key="navType"
          :style="{
            position: 'relative',
            width: '100%',
            height: '88px',
            marginBottom: '8px',
            zIndex: 0,
            backgroundColor: 'var(--wot-primary-solid)',
            borderRadius: '8px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center'
          }"
        >
          <text :style="{ color: 'var(--wot-text-white)', fontSize: '14px' }">{{ navType }} · 第 {{ current + 1 }} 项</text>
          <wd-swiper-nav :type="navType" :current="current" :total="total" show-controls @change="onChange" />
        </view>
        <view class="wd-h5-demo__row">
          <text class="wd-h5-demo__tag">当前：{{ current + 1 }}/{{ total }}</text>
          <text class="wd-h5-demo__tag">事件：{{ lastEvent }}</text>
        </view>
      </view>
    </view>
  </scroll-view>
</template>
