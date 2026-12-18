<script setup lang="ts">
/**
 * 组件页侧边栏顶部的「组件总览」入口（含组件总数）。
 * 指南页不显示；被动放在 DefaultTheme.Layout 的 sidebar-nav-before 插槽里。
 */
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { componentCategories } from '../components-sidebar'

const { page } = useData()
const isComponentPage = computed(() => page.value.relativePath.startsWith('components/'))
const isOverview = computed(() => page.value.relativePath === 'components/index.md')
const total = computed(() => componentCategories.reduce((sum, category) => sum + category.count, 0))
</script>

<template>
  <div v-if="isComponentPage" class="wd-sidebar-top">
    <a
      class="wd-sidebar-top__overview"
      :class="{ 'is-active': isOverview }"
      :href="withBase('/components/')"
      :aria-current="isOverview ? 'page' : undefined"
    >
      <svg class="wd-sidebar-top__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.6" />
        <rect x="14" y="3" width="7" height="7" rx="1.6" />
        <rect x="3" y="14" width="7" height="7" rx="1.6" />
        <rect x="14" y="14" width="7" height="7" rx="1.6" />
      </svg>
      <span class="wd-sidebar-top__label">组件总览</span>
      <span class="wd-sidebar-top__count">{{ total }}</span>
    </a>
  </div>
</template>
