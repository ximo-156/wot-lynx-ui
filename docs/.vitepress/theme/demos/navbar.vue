<script setup lang="ts">
/**
 * Navbar 导航栏 — 文档站 H5 预览演示（手工编写）。
 */
import { ref } from 'vue'
import WdNavbar from '@wot-lynx/ui-nav/wd-navbar'
import WdNavbarCapsule from '@wot-lynx/ui-nav/wd-navbar-capsule'

const action = ref('点击胶囊中的返回或主页图标')
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">标题 + 左侧箭头 + 下边框</text>
      <view class="wd-h5-demo__panel" style="padding: 0; overflow: hidden">
        <wd-navbar title="标题" left-arrow bordered @click-left="console.log('[preview] left')" />
      </view>
    </view>

    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">左侧文字 + 右侧文字</text>
      <view class="wd-h5-demo__panel" style="padding: 0; overflow: hidden">
        <wd-navbar title="标题" left-text="返回" right-text="设置" />
      </view>
    </view>

    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">胶囊按钮（capsule 插槽）</text>
      <view class="wd-h5-demo__panel" style="padding: 0; overflow: hidden">
        <wd-navbar title="标题">
          <template #capsule>
            <wd-navbar-capsule @back="action = '触发返回：back'" @back-home="action = '触发主页：back-home'" />
          </template>
        </wd-navbar>
      </view>
      <text class="wd-h5-demo__panel-label" role="status">{{ action }}</text>
    </view>
  </scroll-view>
</template>
