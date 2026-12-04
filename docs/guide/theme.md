# 主题与设计令牌

wot-lynx-ui 沿用 WOT-UI 2.3.2 的 `--wot-*` 令牌命名与原始刻度作为设计参考，自行定义品牌色与亮 / 暗主题的语义映射。

品牌原色 `--wot-brand-6` 是 `#755FFE`，不等于所有场景下的主色。浅色强调色 `--wot-primary-6` 是 `#5F48D9`，深色强调色是 `#9A89FF`；浅色主文字是 `#2D273D`、次文字是 `#6B7085`。成功、危险、警告仍以绿、红、橙表示。

## 令牌体系

| 层 | 文件 | 内容 | 示例 |
| --- | --- | --- | --- |
| 原始刻度 | `packages/core/src/styles/theme/base/` | 色阶 / 数值 / 圆角 / 字体 / 排版 / 透明度 / 描边 / 间距，主题无关 | `--wot-blue-6`、`--wot-n-16` |
| 独立品牌 | `packages/core/src/styles/theme/base/color.scss` | 单独定义品牌紫色与浅色文字令牌，不覆盖原始刻度 | `--wot-brand-6`、`--wot-brand-text-main` |
| 语义令牌 | `packages/core/src/styles/theme/light.scss`、`packages/core/src/styles/theme/dark.scss` | 对应浅 / 深色下的界面角色 | `--wot-primary-6`、`--wot-primary-solid`、`--wot-text-main` |
| 组件令牌 | `packages/primitives/src/` 和各域包 `packages/ui-*/src/` 的组件样式 | 组件变量，回退到语义／原始刻度 | `--wot-button-primary-bg` |

主题入口：`import 'wot-lynx-ui/theme'`。需要自行编译时使用包内发布的 SCSS 源码，见下文；不要将 `wot-lynx-ui/theme/scss` 当作已声明的包导出。

## 语义色

| 角色 | 令牌 | 用途与默认值 |
| --- | --- | --- |
| 主色强调 | `--wot-primary-1` ~ `--wot-primary-10` / `--wot-primary-main` | 链接、选中指示、非实心按钮等。常用 `--wot-primary-6`：浅色 `#5F48D9`，深色 `#9A89FF` |
| 次主题色 | `--wot-primary-secondary` | `#9A89FF` |
| 危险、成功、警告 | `--wot-danger-main`、`--wot-success-main`、`--wot-warning-main`，各有 `-hover`、`-clicked`、`-disabled`、`-particular`、`-surface` | 红、绿、橙色阶；`-main` 用于强调前景，`-surface` 用于浅填充或深色衬底 |
| 实心底色 | `--wot-primary-solid`、`--wot-success-solid`、`--wot-warning-solid`、`--wot-danger-solid`，各有对应的 `-solid-clicked` | 用在承载白字的实心背景上；深色模式不直接拿较浅的强调色当白字底色 |
| 文字 | `--wot-text-main`、`--wot-text-secondary`、`--wot-text-auxiliary`、`--wot-text-disabled`、`--wot-text-placeholder`、`--wot-text-white` | 浅色主文字 `#2D273D`、次文字 `#6B7085`；深色走适合深底的浅灰阶 |
| 图标 | `--wot-icon-main` 等 | 图标主、次色与主、次文字语义对应 |
| 边框与分割线 | `--wot-border-main`、`--wot-divider-main` 等 | 随浅、深色改变的层级线条 |
| 填充 | `--wot-filled-bottom`、`--wot-filled-oppo`、`--wot-filled-content` 等 | 分别用于页面底、卡片／弹层表面、内容填充等 |
| 反馈 | `--wot-feedback-hover`、`--wot-feedback-active`、`--wot-feedback-accent` | 悬停、按下与强调反馈 |

## 原始刻度

- **原始色阶**：`blue` / `lightblue` / `pink` / `red` / `volcano` / `orange` / `yellow` / `green` / `cyan` / `grape` / `purple` / `coolgrey` / `neutralgrey` / `warmgrey`，各 10 档 + `-opac` 透明色（如 `--wot-blue-1` ~ `--wot-blue-10`、`--wot-blue-opac`）；透明度阶 `--wot-opac-*` / `--wot-opacwhite-*`。原始 `--wot-blue-6` 仍为官方 `#1C64FD`，不能因为默认品牌改紫就重写这套蓝色刻度。
- **独立品牌色阶**：`--wot-brand-1` ~ `--wot-brand-10` / `--wot-brand-opac`，另有 `--wot-brand-secondary`、`--wot-brand-text-main`、`--wot-brand-text-secondary`；亮色 `--wot-primary-*` 和主 / 次文字语义引用这些令牌。
- **数值**：`--wot-n-0` ~ `--wot-n-248`、`--wot-n-full`（9999px）。
- **圆角**：`--wot-radius-zero` / `-small`(2) / `-main`(4) / `-large`(8) / `-extra-large`(12) / `-super-large`(16) / `-ultra-large`(20) / `-full`。
- **排版**：`--wot-typography-title-*` / `-body-*` / `-label-*`（字号 / 行高 / 字重 / 字体族）。
- **字重**：`--wot-font-weight-ultra-light` ~ `-bold`。
- **间距**：`--wot-padding-*` / `--wot-spacing-*`（ultra-tight 2px ~ ultra-spacious 48px）。
- **描边**：`--wot-stroke-light`(0.5) / `-zero` / `-main`(1) / `-bold`(2)。
- **透明度**：`--wot-opacity-disabled`(0.4) / `-dimmer`(0.6) / `-overlay`(0.75) / `-backdrop`(0.3)。
- **选择器视图遮罩**：`--wot-picker-view-mask-start-color` / `-end-color`。

## 按钮与选中态形状

普通按钮默认使用官方的方圆角（`--wot-button-radius-main`）；只有传了 `round`
（或全局 `button.round: true`）才是胶囊，图标按钮配 `round` 才是正圆，
`block` 只改宽度不改形状。全局默认 `button.round` 为 `false`，需要胶囊风格
可在 `WdConfigProvider` 上统一开启。只调整按钮形状，不会把卡片、弹层等
组件的基础圆角一起放大。

日历的单选、多选及范围起止日期使用居中的圆形高亮，多选的相邻日期也保持独立圆形；
范围选择则在圆形后方保留浅色连接带。月份选择默认同样为圆形。完整日期格的
点击区域与行距不变，上下辅助信息在圆形之外显示，避免白字落在白底上。

可通过样式表中的组件变量定制（也支持具备变量下发能力的宿主使用 `themeVars`）：

| CSS 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `--wot-calendar-view-day-size` | `40px` | 日期圆形直径、范围连接带高度 |
| `--wot-calendar-view-day-size-with-info` | `28px` | 带顶部或底部辅助信息时的圆形直径 |
| `--wot-calendar-view-border-radius-active` | `var(--wot-radius-full)` | 日期与月份高亮的圆角；可覆盖为普通圆角 |

`calendarViewDaySize` / `calendarViewDaySizeWithInfo` 对应上面的两个尺寸变量。
自定义尺寸时请保持圆形能放入日期列宽与行高，带辅助信息时需为上下说明留出空间。

## 暗色模式

```vue
<template>
  <WdConfigProvider theme="dark">
    <App />
  </WdConfigProvider>
</template>
```

`WdConfigProvider` 给根 view 挂 `wot-theme-light` 或 `wot-theme-dark`，未显式指定的嵌套 Provider 会继承外层配置。暗色主题保留较浅的品牌强调色；实心白字背景单独使用 `*-solid`，不随强调色一起提亮。使用 `WdRootPortal` 的固定弹层会在容器上携带自己的有效主题类和自定义变量，不依赖外层页面的主题。

文档站的外观开关只控制文档本身；预览画布有独立的亮暗开关，便于交叉检查。

## 自定义主题变量

```vue
<template>
  <WdConfigProvider :theme-vars="{
    primary6: '#623DC7',
    primarySolid: '#5C3ACB',
    primarySolidClicked: '#4B2BAF'
  }">
    <App />
  </WdConfigProvider>
</template>
```

`themeVars` 用驼峰键：`primary6` 映射为 `--wot-primary-6`，不要传 `var(--wot-primary-6)`。`primary6` 调整主色强调，`primarySolid` / `primarySolidClicked` 分别调整实心白字控件的普通和按下底色。浅色主题在同一 Provider 上默认将普通实心主色指向 `primary6`，所以只覆盖 `primary6` 也可能改变实心底；深色主题默认将二者分开。要让两种主题都使用指定的强调色和实心底色，像上例一样分别覆盖，也可以在样式表同一主题节点上直接设置 `--wot-primary-6` 与 `--wot-primary-solid`。只定制某一个组件时，可以覆盖它自己的令牌。自定义颜色时请分别检查亮、暗主题下的文字对比度。支持的键见 `packages/core/src/composables/global-config.ts` 与 `packages/core/src/composables/theme-vars.ts`。

`ConfigProvider` 和 `RootPortal` 将主题变量和普通自定义样式合并到各自根节点的对象式 `:style`，撤回覆盖时显式复位旧键；不依赖浏览器 DOM 或额外的字符串属性通道。消费端应按[快速开始](./quick-start.md)启用 `enableCSSInlineVariables` 和 `enableCSSInheritance`。自定义变量在具体的 Lynx 宿主／引擎版本上仍需要验收；文档站的 DOM 预览不能替代 Android/iOS 真机。

## 设计参考与本项目契约

WOT-UI 仅作设计和交互参考，不是运行时依赖或强制 API 兼容目标。组件能力和默认值以本项目源码、API 文档和本地运行时契约为准；版本差异与验证边界见 [ADR-024](../adr/024-native-owned-contracts.md)。

## SCSS 深度定制

一般业务直接引入 `wot-lynx-ui/theme` 并覆盖 `--wot-*` 即可。仓库的主题 SCSS 位于 `packages/core/src/styles/theme/`，基础件和业务样式随各自包发布。维护者可在仓库根运行 `pnpm build:css`；`wot-lynx-ui/theme/scss` 不是公开导出。
