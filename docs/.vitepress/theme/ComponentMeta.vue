<script setup lang="ts">
/**
 * 组件文档页标题下方的元信息条：分类、导入名与标签名。
 * 名称与分类都从生成的组件目录读取，不手写第二份映射。
 */
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { componentCategories } from '../components-sidebar'

const { page } = useData()
const slug = computed(() => /^components\/([^/]+)\.md$/.exec(page.value.relativePath)?.[1] ?? '')

const entry = computed(() => {
  for (const category of componentCategories) {
    const item = category.items.find((candidate) => candidate.link === `/components/${slug.value}`)
    if (item) return { item, category }
  }
  return null
})
</script>

<template>
  <div v-if="entry" class="wd-comp-meta" :data-category="entry.category.id">
    <a class="wd-comp-meta__category" :href="withBase(`/components/#${entry.category.id}`)">
      <span class="wd-comp-meta__dot" aria-hidden="true" />{{ entry.category.text }}
    </a>
    <span class="wd-comp-meta__pair">导入 <code>{{ entry.item.name }}</code></span>
    <span class="wd-comp-meta__pair">标签 <code>&lt;{{ entry.item.name }}&gt;</code></span>
    <a class="wd-comp-meta__back" :href="withBase('/components/')">返回组件总览</a>
  </div>
</template>
