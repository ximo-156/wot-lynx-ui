<script setup lang="ts">
import WdSticky from '@wot-lynx/primitives/wd-sticky'
import WdStickyBox from '@wot-lynx/primitives/wd-sticky-box'

const groups = [
  { name: '上午', events: ['签到', '开场致辞', '主题演讲', '茶歇', '圆桌讨论'] },
  { name: '下午', events: ['设计分享', '技术分享', '自由交流', '工作坊', '闭幕'] }
]
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <text class="wd-h5-demo__section-title">会议日程 · 分组吸顶</text>
    <text class="wd-h5-demo__panel-label">滚动日程，标题只在所属分组内吸顶。</text>
    <scroll-view scroll-orientation="vertical" style="height: 240px">
      <wd-sticky-box v-for="group in groups" :key="group.name">
        <wd-sticky>
          <view style="padding: 8px; background: var(--wot-primary-1)">
            <text class="wd-h5-demo__tag">{{ group.name }}</text>
          </view>
        </wd-sticky>
        <view v-for="event in group.events" :key="event" style="padding: 12px; background: var(--wot-filled-oppo)">
          <text>{{ event }}</text>
        </view>
      </wd-sticky-box>
    </scroll-view>
  </scroll-view>
</template>
