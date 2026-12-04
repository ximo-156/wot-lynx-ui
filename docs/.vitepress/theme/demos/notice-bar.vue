<script setup lang="ts">
/**
 * NoticeBar 通知栏 — 文档站 H5 预览演示（手工编写）。
 */
import WdNoticeBar from '@wot-lynx/ui-display/wd-notice-bar'
</script>

<template>
  <scroll-view scroll-orientation="vertical" class="wd-h5-demo">
    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">基础用法</text>
      <view class="wd-h5-demo__panel">
        <wd-notice-bar text="这是一条通知栏提示，可横向滚动展示" prefix="notification" />
      </view>
    </view>

    <view class="wd-h5-demo__section">
      <text class="wd-h5-demo__section-title">类型 / 可关闭 / 多行</text>
      <view class="wd-h5-demo__panel">
        <wd-notice-bar text="信息类型通知" type="info" prefix="info-circle" />
        <wd-notice-bar text="警告类型通知" type="warning" prefix="warning" />
        <wd-notice-bar text="危险类型通知" type="danger" prefix="close-circle" />
        <wd-notice-bar text="这条通知可以被手动关闭" prefix="notification" closable />
        <wd-notice-bar
          text="这是一段较长的通知文本，关闭滚动并开启换行后，可以完整展示多行内容。"
          :scrollable="false"
          wrapable
        />
      </view>
    </view>
  </scroll-view>
</template>
