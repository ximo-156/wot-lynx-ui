<script setup lang="ts">
import { ref } from 'vue'
import WdCalendar from '@wot-lynx/ui-picker/wd-calendar'
import WdButton from '@wot-lynx/primitives/wd-button'
import { previewButtonAttrs } from '../lynx-dom'

const dateVisible = ref(true)
const rangeVisible = ref(false)
const shortcutVisible = ref(false)
const dateValue = ref<number | null>(null)
const rangeValue = ref<number[] | null>(null)
const shortcutValue = ref<number | null>(null)

const shortcuts = [
  { text: '今天', days: 0 },
  { text: '昨天', days: 1 },
  { text: '一周前', days: 7 }
]

function pick({ index }: { index: number }) {
  const day = new Date()
  day.setDate(day.getDate() - shortcuts[index].days)
  return day.setHours(0, 0, 0, 0)
}

function formatValue(value: number | number[] | null) {
  if (value == null) return '未选择'
  const list = Array.isArray(value) ? value : [value]
  return list.map((v) => new Date(v).toLocaleDateString('zh-CN')).join(' 至 ')
}
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">单日选择</text>
      <view class="wd-h5-demo__panel">
        <text class="wd-h5-demo__panel-label">{{ formatValue(dateValue) }}</text>
        <WdButton v-bind="previewButtonAttrs" size="small" block @tap="dateVisible = true">选择日期</WdButton>
      </view>
    </view>
    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">日期区间</text>
      <view class="wd-h5-demo__panel">
        <text class="wd-h5-demo__panel-label">{{ formatValue(rangeValue) }}</text>
        <WdButton v-bind="previewButtonAttrs" size="small" block @tap="rangeVisible = true">选择区间</WdButton>
      </view>
    </view>
    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">快捷选择</text>
      <view class="wd-h5-demo__panel">
        <text class="wd-h5-demo__panel-label">{{ formatValue(shortcutValue) }}</text>
        <WdButton v-bind="previewButtonAttrs" size="small" block @tap="shortcutVisible = true">快捷选择</WdButton>
      </view>
    </view>

    <WdCalendar v-model="dateValue" v-model:visible="dateVisible" title="选择日期" switch-mode="month" />
    <WdCalendar v-model="rangeValue" v-model:visible="rangeVisible" title="选择区间" type="daterange" switch-mode="month" />
    <WdCalendar
      v-model="shortcutValue"
      v-model:visible="shortcutVisible"
      title="快捷选择"
      :shortcuts="shortcuts"
      :on-shortcuts-click="pick"
    />
  </scroll-view>
</template>
