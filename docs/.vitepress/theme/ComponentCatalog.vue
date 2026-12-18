<script setup lang="ts">
/**
 * 组件目录（文档站 UI）。
 *
 * - 完整模式：组件总览页 `/components/`，按分类展示全部组件，支持搜索与分类筛选；
 * - 紧凑模式：首页的「按分类浏览组件」，只展示五个分类入口卡片。
 *
 * 数据来自生成的 `componentCategories`（同一份数据也生成侧边栏），不在这里
 * 手写组件清单。
 */
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import { componentCategories, type ComponentCategory } from '../components-sidebar'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const query = ref('')
const activeCategory = ref('all')

const total = computed(() => componentCategories.reduce((sum, category) => sum + category.count, 0))

interface FilteredCategory extends ComponentCategory {
  visibleItems: ComponentCategory['items']
}

const visibleGroups = computed<FilteredCategory[]>(() => {
  const keyword = query.value.trim().toLowerCase()
  return componentCategories
    .filter((category) => activeCategory.value === 'all' || category.id === activeCategory.value)
    .map((category) => ({
      ...category,
      visibleItems: keyword
        ? category.items.filter((item) =>
            `${item.name} ${item.title} ${item.text} ${item.id}`.toLowerCase().includes(keyword)
          )
        : category.items
    }))
    .filter((category) => category.visibleItems.length > 0)
})

const visibleCount = computed(() =>
  visibleGroups.value.reduce((sum, category) => sum + category.visibleItems.length, 0)
)

function resetFilters() {
  query.value = ''
  activeCategory.value = 'all'
}
</script>

<template>
  <div v-if="compact" class="wd-cat-tiles">
    <a
      v-for="category in componentCategories"
      :key="category.id"
      class="wd-cat-tile"
      :data-category="category.id"
      :href="withBase(`/components/#${category.id}`)"
    >
      <span class="wd-cat-tile__top">
        <span class="wd-cat-tile__name">{{ category.text }}</span>
        <span class="wd-cat-tile__count">{{ category.count }}</span>
      </span>
      <span class="wd-cat-tile__desc">{{ category.description }}</span>
      <span class="wd-cat-tile__preview">
        {{ category.items.slice(0, 4).map((item) => item.name).join(' · ') }}<template v-if="category.items.length > 4"> · …</template>
      </span>
    </a>
  </div>

  <div v-else class="wd-catalog">
    <div class="wd-catalog__toolbar">
      <label class="wd-catalog__search">
        <svg class="wd-catalog__search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          v-model="query"
          class="wd-catalog__input"
          type="search"
          :placeholder="`搜索 ${total} 个组件…`"
          aria-label="搜索组件"
          autocomplete="off"
          spellcheck="false"
        />
        <button v-if="query" type="button" class="wd-catalog__clear" aria-label="清除搜索" @click="query = ''">×</button>
      </label>
      <p class="wd-catalog__result" role="status" aria-live="polite">
        <template v-if="query || activeCategory !== 'all'">找到 <strong>{{ visibleCount }}</strong> 个组件</template>
        <template v-else>共 <strong>{{ total }}</strong> 个组件</template>
      </p>
    </div>

    <div class="wd-catalog__filters" role="group" aria-label="按分类筛选">
      <button
        type="button"
        class="wd-catalog__filter"
        :class="{ 'is-active': activeCategory === 'all' }"
        :aria-pressed="activeCategory === 'all'"
        @click="activeCategory = 'all'"
      >
        全部 <span>{{ total }}</span>
      </button>
      <button
        v-for="category in componentCategories"
        :key="category.id"
        type="button"
        class="wd-catalog__filter"
        :class="{ 'is-active': activeCategory === category.id }"
        :aria-pressed="activeCategory === category.id"
        :data-category="category.id"
        @click="activeCategory = category.id"
      >
        <i class="wd-catalog__swatch" aria-hidden="true" />{{ category.text }} <span>{{ category.count }}</span>
      </button>
    </div>

    <div v-if="visibleGroups.length" class="wd-catalog__groups">
      <section
        v-for="category in visibleGroups"
        :id="category.id"
        :key="category.id"
        class="wd-catalog__group"
        :data-category="category.id"
      >
        <div class="wd-catalog__group-head">
          <h2 class="wd-catalog__group-title">
            {{ category.text }}<span class="wd-catalog__group-count">{{ category.visibleItems.length }}</span>
          </h2>
          <p class="wd-catalog__group-desc">{{ category.description }}</p>
        </div>
        <div class="wd-catalog__grid">
          <a v-for="item in category.visibleItems" :key="item.id" class="wd-comp-card" :href="withBase(item.link)">
            <span class="wd-comp-card__main">
              <span class="wd-comp-card__name">{{ item.name }}</span>
              <span class="wd-comp-card__title">{{ item.title }}</span>
            </span>
            <svg class="wd-comp-card__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m13 6 6 6-6 6" />
            </svg>
          </a>
        </div>
      </section>
    </div>

    <div v-else class="wd-catalog__empty">
      <p>没有找到匹配的组件</p>
      <button type="button" @click="resetFilters">清除筛选条件</button>
    </div>
  </div>
</template>

<style scoped>
/* ---- 分类入口卡片（首页紧凑模式） ---- */
.wd-cat-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
  margin: 20px 0 24px;
}

.wd-cat-tile {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  text-decoration: none;
  transition: transform 0.2s, border-color 0.2s, box-shadow 0.2s, background-color 0.2s;
}

.wd-cat-tile:hover {
  border-color: var(--wd-cat-color, var(--vp-c-brand-1));
  background: var(--vp-c-bg);
  transform: translateY(-2px);
  box-shadow: var(--vp-shadow-2);
}

.wd-cat-tile__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.wd-cat-tile__name {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--vp-c-text-1);
}

.wd-cat-tile__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--wd-cat-color, var(--vp-c-brand-1)) 14%, transparent);
  color: var(--wd-cat-color, var(--vp-c-brand-1));
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.wd-cat-tile__desc {
  font-size: 13px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.wd-cat-tile__preview {
  overflow: hidden;
  font-size: 12px;
  line-height: 1.6;
  color: var(--vp-c-text-3);
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---- 完整目录（组件总览页） ---- */
.wd-catalog {
  margin-top: 18px;
}

.wd-catalog__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.wd-catalog__search {
  position: relative;
  display: flex;
  flex: 1 1 280px;
  align-items: center;
  max-width: 520px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg);
  transition: border-color 0.2s, box-shadow 0.2s;
}

.wd-catalog__search:focus-within {
  border-color: var(--vp-c-brand-1);
  box-shadow: 0 0 0 3px var(--vp-c-brand-soft);
}

.wd-catalog__search-icon {
  flex: none;
  width: 18px;
  height: 18px;
  margin-left: 12px;
  color: var(--vp-c-text-3);
}

.wd-catalog__input {
  width: 100%;
  padding: 10px 38px 10px 10px;
  border: 0;
  background: transparent;
  color: var(--vp-c-text-1);
  font-size: 14px;
  line-height: 22px;
  outline: 0;
}

.wd-catalog__input::placeholder {
  color: var(--vp-c-text-3);
}

.wd-catalog__input::-webkit-search-cancel-button {
  display: none;
}

.wd-catalog__clear {
  position: absolute;
  right: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.wd-catalog__clear:hover {
  color: var(--vp-c-text-1);
}

.wd-catalog__result {
  margin: 0;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.wd-catalog__result strong {
  color: var(--vp-c-text-1);
  font-weight: 600;
}

.wd-catalog__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 28px;
}

.wd-catalog__filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 999px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  cursor: pointer;
  transition: border-color 0.2s, color 0.2s, background-color 0.2s;
}

.wd-catalog__filter:hover {
  border-color: var(--wd-cat-color, var(--vp-c-brand-2));
  color: var(--wd-cat-color, var(--vp-c-brand-1));
}

.wd-catalog__filter.is-active {
  border-color: var(--wd-cat-color, var(--vp-c-brand-1));
  background: color-mix(in srgb, var(--wd-cat-color, var(--vp-c-brand-1)) 12%, transparent);
  color: var(--wd-cat-color, var(--vp-c-brand-1));
  font-weight: 600;
}

.wd-catalog__filter > span {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}

.wd-catalog__swatch {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--wd-cat-color, var(--vp-c-brand-1));
}

.wd-catalog__group {
  margin-bottom: 36px;
  scroll-margin-top: calc(var(--vp-nav-height) + 20px);
}

.wd-catalog__group-head {
  margin-bottom: 14px;
}

.wd-catalog__group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 0;
  border: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--vp-c-text-1);
  letter-spacing: normal;
}

.wd-catalog__group-title::before {
  content: '';
  width: 4px;
  height: 18px;
  border-radius: 2px;
  background: var(--wd-cat-color, var(--vp-c-brand-1));
}

.wd-catalog__group-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--wd-cat-color, var(--vp-c-brand-1)) 13%, transparent);
  color: var(--wd-cat-color, var(--vp-c-brand-1));
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.wd-catalog__group-desc {
  margin: 4px 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.wd-catalog__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 10px;
}

.wd-comp-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  text-decoration: none;
  transition: transform 0.18s, border-color 0.18s, box-shadow 0.18s, background-color 0.18s;
}

.wd-comp-card:hover {
  border-color: var(--wd-cat-color, var(--vp-c-brand-1));
  background: color-mix(in srgb, var(--wd-cat-color, var(--vp-c-brand-1)) 6%, var(--vp-c-bg));
  transform: translateY(-1px);
  box-shadow: 0 6px 18px -12px var(--vp-shadow-3);
}

.wd-comp-card__main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.wd-comp-card__name {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--vp-c-text-1);
}

.wd-comp-card__title {
  font-size: 12px;
  line-height: 1.4;
  color: var(--vp-c-text-3);
}

.wd-comp-card__arrow {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--vp-c-text-3);
  opacity: 0.35;
  transition: opacity 0.18s, transform 0.18s, color 0.18s;
}

.wd-comp-card:hover .wd-comp-card__arrow {
  color: var(--wd-cat-color, var(--vp-c-brand-1));
  opacity: 1;
  transform: translateX(2px);
}

.wd-catalog__empty {
  padding: 40px 20px;
  border: 1px dashed var(--vp-c-divider);
  border-radius: 16px;
  color: var(--vp-c-text-2);
  text-align: center;
}

.wd-catalog__empty p {
  margin: 0 0 12px;
}

.wd-catalog__empty button {
  padding: 6px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13px;
  cursor: pointer;
}

.wd-catalog__empty button:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

@media (max-width: 640px) {
  .wd-catalog__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .wd-comp-card {
    padding: 10px 12px;
  }

  .wd-comp-card__arrow {
    display: none;
  }

  .wd-catalog__filters {
    flex-wrap: nowrap;
    overflow-x: auto;
    margin-inline: -4px;
    padding: 0 4px 4px;
    scrollbar-width: thin;
  }

  .wd-catalog__filter {
    flex: none;
  }
}

@media (max-width: 520px) {
  .wd-cat-tiles {
    grid-template-columns: 1fr;
  }
}
</style>
