<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import WdPullRefresh from '@wot-lynx/ui-display/wd-pull-refresh'

const refreshing = ref(false)
const revision = ref(0)
let timer: ReturnType<typeof setTimeout>
function refresh() {
  timer = setTimeout(() => {
    revision.value++
    refreshing.value = false
  }, 800)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <text class="wd-h5-demo__section-title">下拉更新消息</text>
    <text class="wd-h5-demo__panel-label">在列表顶部向下拖动并松开，已刷新 {{ revision }} 次。</text>
    <view class="wd-h5-demo__panel" style="height: 260px">
      <wd-pull-refresh v-model="refreshing" @refresh="refresh">
        <view v-for="i in 8" :key="revision + 9 - i" class="wd-h5-demo__row">
          <text class="wd-h5-demo__tag">消息 {{ revision + 9 - i }}</text>
          <text v-if="i === 1">最新</text>
        </view>
      </wd-pull-refresh>
    </view>
  </scroll-view>
</template>
