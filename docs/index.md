---
layout: home

hero:
  name: wot-lynx-ui
  text: Vue Lynx 原生组件库
  tagline: 原生交互 · 独立契约 · 完整组件能力
  image:
    src: /logo.svg
    alt: wot-lynx-ui
  actions:
    - theme: brand
      text: 浏览 106 个组件
      link: /components/
    - theme: alt
      text: 快速开始
      link: /guide/quick-start

features:
  - icon: 🎨
    title: 独立设计系统
    details: 独立紫色品牌与亮暗主题，保留 --wot-* 变量和 wd-* 类名。WOT-UI 仅作设计参考，主题与功能由本项目维护。
  - icon: ⚡
    title: 原生性能
    details: 基于 Lynx 双线程架构，Vue 运行在后台线程、渲染在主线程；细线边框使用 1ppx 物理像素，按压缩态由渲染器原生处理。
  - icon: 🧩
    title: 完整组件能力
    details: 106 个组件按基础、导航、录入、反馈、展示五类组织；公开 API 由本项目源码和运行时契约定义。
  - icon: 📦
    title: 开箱即用
    details: 发布预编译 CSS，消费者无需安装 Sass 工具链；组件源码分发，Rspeedy 直接编译，天然 Tree-shaking。
  - icon: 🌗
    title: 主题系统
    details: CSS 变量驱动的亮色/暗色主题，WdConfigProvider 全局配置，支持自定义主题变量。
  - icon: 🧪
    title: 可测试
    details: 原生依赖边界、运行时契约、双线程组件回归与生产构建分层验证；设备行为另经 Android/iOS 验收。
---

## 按分类浏览组件

组件分类沿用 wot-ui 的分类方式，把 106 个组件归入 **基础 / 导航 / 录入 / 反馈 / 展示** 五类。可以进入总览页按分类筛选或搜索组件名。

<ComponentCatalog compact />

[查看全部 106 个组件 →](/components/)
