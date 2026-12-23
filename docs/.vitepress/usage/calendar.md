在底部弹层中选择日期、时间或区间。需要把日历直接放在页面里？使用 [CalendarView 日历视图](./calendar-view.md)。

<nav class="calendar-links" aria-label="日历文档导航">
  <a href="#component-preview" class="calendar-preview-link">交互预览</a>
  <a href="#values">选值规则</a>
  <a href="#commit">确认与取消</a>
  <a href="#props">Props</a>
  <a href="#events">Events</a>
  <a href="#slots">Slots</a>
</nav>

## 代码示例 {#examples}

用 `v-model:visible` 打开或关闭日历，用 `v-model` 接收确认后的值。日历不自带触发按钮，下面的示例使用原生 `tap` 打开弹层。

::: code-group

```vue [单日选择]
<script setup lang="ts">
import { ref } from 'vue-lynx'
import { Calendar } from '@wot-lynx/ui-picker'

const visible = ref(false)
const date = ref<number | null>(null)
</script>

<template>
  <view @tap="visible = true">
    <text>选择日期</text>
  </view>
  <Calendar
    v-model="date"
    v-model:visible="visible"
    title="选择日期"
    switch-mode="month"
  />
</template>
```

```vue [日期区间]
<script setup lang="ts">
import { ref } from 'vue-lynx'
import { Calendar } from '@wot-lynx/ui-picker'

const visible = ref(false)
const range = ref<number[] | null>(null)
</script>

<template>
  <view @tap="visible = true">
    <text>选择区间</text>
  </view>
  <Calendar
    v-model="range"
    v-model:visible="visible"
    title="选择区间"
    type="daterange"
    switch-mode="month"
  />
</template>
```

```vue [快捷选择]
<script setup lang="ts">
import { ref } from 'vue-lynx'
import { Calendar } from '@wot-lynx/ui-picker'

const visible = ref(false)
const date = ref<number | null>(null)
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
</script>

<template>
  <view @tap="visible = true">
    <text>快捷选择</text>
  </view>
  <Calendar
    v-model="date"
    v-model:visible="visible"
    title="快捷选择"
    :shortcuts="shortcuts"
    :on-shortcuts-click="pick"
  />
</template>
```

:::

## 选值规则 {#values}

请显式绑定 `v-model`，未选择时传 `null`。日期用**毫秒时间戳**表示，不要直接传日期字符串或 `Date` 对象。

| 选择方式 | `type` | 确认后的值 |
| --- | --- | --- |
| 单选 | `date`、`datetime`、`week`、`month` | 一个时间戳 |
| 多选 | `dates` | 时间戳数组 |
| 区间 | `daterange`、`datetimerange`、`weekrange`、`monthrange` | `[开始, 结束]` |

- **限制日期**：`minDate` 和 `maxDate` 默认取当前日期前后各六个月。`switch-mode="month"` 按月翻页，默认则连续滚动。
- **选择区间**：先选开始，再选结束。只选了起点时不能确认；允许起止为同一天时，添加 `allow-same-day`。
- **快捷选择**：`shortcuts` 提供选项，`onShortcutsClick` 接收 `{ item, index }`，返回与当前模式匹配的值。默认仍需点「确定」。

## 确认与取消 {#commit}

点选日期触发 `change({ value })`，此时可以预览暂选结果。需要提交表单或发起查询时，监听 `confirm({ value, type })`，这时 `v-model` 已更新。

未确认就关闭弹层会触发 `cancel`，保留上次确认的值。要在选完后直接提交，可设置 `:show-confirm="false"`。如需校验，`beforeConfirm` 返回 `false` 或解析为 `false` 的 Promise 可阻止提交。

也可以通过组件实例的 `open()`、`close()` 控制显隐。显示确认栏时，`confirm-left` 和 `confirm-right` 插槽分别位于确定按钮两侧。
