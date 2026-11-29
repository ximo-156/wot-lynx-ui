# 与 wot-ui 的差异

wot-lynx-ui 是基于 Vue Lynx 的独立原生组件库，WOT-UI 仅作为设计与交互参考。本项目不承诺复现 WOT-UI 的全部 API、实现细节或缺陷；当前公开 API 由自身源码、meta 与本地运行时契约定义。下列对照用于说明平台能力和存量调用方式，不是强制兼容清单；真机行为必须另行验证。

## 使用方式差异

> **标签兼容**：安装 [`pluginWotLynxTags`](./quick-start.md#沿用-wot-ui-的-kebab-case-标签写法-可选) 后，
> 业务代码可完全沿用 wot-ui 的 `<wd-button>` 标签写法，插件会在构建时自动改写。

| 项目 | wot-ui | wot-lynx-ui |
| --- | --- | --- |
| 组件标签 | `<wd-button>` | `<WdButton>`（PascalCase）；或安装 `pluginWotLynxTags` 插件后继续使用 `<wd-button>` |
| 引入方式 | `import WdButton from 'wot-ui/components/wd-button/wd-button.vue'` | `import { Button as WdButton } from 'wot-lynx-ui'` |
| 主题引入 | `@import '@/uni_modules/wot-ui/styles/theme/index.scss'` | `import 'wot-lynx-ui/theme'` |
| 样式定制 | SCSS 变量覆盖 | CSS 变量覆盖（保留 `--wot-*` 名称，品牌与亮暗语义由本项目维护） |

## 废弃工具导出移除

原生实现清理移除了 `isH5` 与 `objToStyle`，主包和 `@wot-lynx/core/common/util` 均不再导出这两个工具。仓库内已无调用者，但外部项目若仍有导入，需要同步迁移：

- `isH5` 原本恒为 `false`，不能用于判断宿主能力；按实际需求使用原生能力或宿主适配接口。
- `objToStyle` 将对象转换为字符串并过滤空值，不适用于 Lynx 原生内联样式。直接使用样式对象，并显式复位需要清除的键；消费者传入的 `customStyle` 字符串仍由组件解析。

## 页面滚动（应用骨架必读）

Lynx 页面默认不可滚动，长页面需自建 `scroll-view`，且**高度链路必须逐级确定**：

```
页面根容器（屏幕高，确定）
└─ 包裹 view（height: 100%）   ← 任意中间层（含 WdConfigProvider 根 view）必须是确定高度
   └─ scroll-view（height: 100%）
      └─ 业务内容
```

Lynx 的百分比高度只相对「已确定高度」的父级解析：中间层若为 auto（内容高度），其下
`scroll-view` 的 `height: 100%` 会解析成内容高度而非屏幕高度——滚动容器与内容等高即
无可滚动范围（页面「滚不动」，超出部分被页面根裁剪）。`WdConfigProvider` 的根 view 已内置
`height: 100%`（布局中立化，父级不确定时按 auto 处理，行为不变）；自建包裹层时记得同样
挂上确定高度。

## 实现机制差异

| 能力 | wot-ui | wot-lynx-ui |
| --- | --- | --- |
| 图标 | iconfont 字体 | 内置 .ttf 字体图标（wot-ui 2.3.2 官方 305 字形优先，另保留 180 个历史 iconfont 字形；`<text>` 字形，随包发布无网络请求）；可 `registerIconSet` 注册 SVG path 集 |
| 按压缩态 | `hover-class` | CSS `:active` 伪类（渲染器原生处理） |
| 细线边框 | `::after` + `scale(0.5)` | 原生 `border` + `1ppx` 物理像素 |
| 伪元素装饰 | `::before` / `::after` | 模板中的真实元素（`__bar` / `__hairline` / `__line` 等类名） |
| 多行省略 | `-webkit-line-clamp` | `<text text-maxline="N">` 属性 |
| 弹层传送 | `root-portal` / teleport | `position: fixed` 节点自动提升至根节点 |
| 圆环进度 | canvas 2D | SVG（`stroke-dasharray` / `stroke-dashoffset`） |
| 二维码 / 条形码 | canvas 2D | SVG（矩阵 → `rect` / `circle` / `path`） |
| 手写签名 | canvas 2D | 原生连续贝塞尔笔迹（MTS 跟手、撤销/恢复；导出标准 SVG data URI 或可选宿主 Canvas 2D 位图） |
| 水印 | canvas `toDataURL` | 平铺层（重复水印单元 + 旋转文本） |
| 页面跳转 | `uni.navigateTo` | 原生 `navigate` 事件 + 宿主模块（`configureHost({ navigateTo })` / `NativeModules.WotLynxUI`）；无宿主时只抛事件，由业务自行路由 |
| 安全区 | `uni.getSystemInfoSync` | `useSafeArea` 统一读取宿主视口 inset、扩展 SystemInfo 字段或原生 env；缺失数据不等同于零遮挡 |
| 小程序标签 | `<block>` / `<rich-text>` / `data-*` 属性 | `<template>` / `<text>`（Lynx `__SetAttribute` 不支持任意 `data-*`） |
| 内联 CSS 变量 | `:style="{ '--x': v }"` 或字符串 | `ev.style[key]` 通道会丢弃 `--x`；主题变量改由**根节点 `style` 属性串**下发（见下节），普通样式仍走对象语法 |
| 主线程 worklet | 无此概念 | 声明式 MTS（`'main thread'`），且 worklet 之间禁止互相引用（真机会 TDZ，见 `CONVENTIONS.md` §21） |

## 安全区与弹层扩展

`Popup.safeAreaInsetTop` 是本库针对 Lynx 的扩展，默认 `true`：顶部预留安全距离，底部/侧边弹层的最大高度也相应限界；显式 `false` 可关闭。它与宽屏 `responsive` 一样，纳入本项目完整运行时契约。原有 `safeAreaInsetBottom` 的默认值保持不变，日历确认区域另保留普通 UI 间距。

精确安全区以当前 LynxView 内的剩余遮挡为准，宿主已经避让时返回明确 `0`。屏幕安全矩形只能在窗口原点确知时换算；缺失原点不能把兼容默认的零当成真实坐标。iOS 的 CSS env 可能是窗口级，Android 宿主未必填充；详见[真机测试指南](<./device-testing.md>)的两端接入与复验步骤。

## 主题变量与内联样式通道（已实测）

Lynx 的 `SET_STYLE` 是**逐属性合并**（`Object.assign(el.style, value)` 语义），浏览器
CSSOM 对 `el.style['--custom-property'] = …` 的赋值会**静默丢弃**自定义属性；同理
`@lynx-js/testing-environment` 的 DOM shim 与 jsdom 也丢弃。因此 `WdConfigProvider` /
`WdRootPortal` 把主题变量拼成声明串，直接写到根节点的 `style` 属性上：

```
style="--wot-primary-6:#FF8800;"    ← 变量通道（自定义属性）
:style="{ padding: '12px' }"        ← 对象通道（普通属性，Style Funnel 管理）
```

两条通道按「`--*` / 普通键」分工，互不覆盖；变量被撤回时输出空声明（`--k:;`）以清除
继承值。已在真实 Lynx Web 预览（`__web_preview` + 设备模拟）核实：
`getComputedStyle(provider).getPropertyValue('--wot-primary-6')` 返回 `#FF8800`，
主题按钮背景随之变化。

注意：

- 变量宿主用一次性 `wd-css-vars="<uuid>"` 自定义属性定位（`data-*` 在 vue-lynx 里走
  dataset 专用 PAPI，测试环境会抛错），不要改为 `data-*`；
- 单元测试环境（jsdom）不计算 CSS 变量，断言请读取 `style` 属性字符串，而不是
  `getComputedStyle`；
- 纯原生渲染宿主（无 `document`）跳过属性写入，此时由 `wot-theme-light` /
  `wot-theme-dark` 类提供语义令牌兜底；`themeVars` 的自定义覆盖在该宿主上不生效。

## 布局引擎差异（业务侧必读）

Lynx 3.x 启用新 CSS 引擎后 **view 的默认布局是 Lynx 自研的 `linear` 布局，不是 flex**，
且只识别 `display: flex` / `none` / `linear` 三个取值。业务代码写横向排列时：

- **必须显式 `display: flex`**，`flex-direction: row` 才会生效；否则元素纵向逐行排列
  （web/小程序里"view 默认就是 flex 行容器"的经验在 Lynx 不成立）；
- **不要使用 `display: inline-flex` / `inline-block`**（不被识别，回落纵向堆叠）；
  由 web 语义改写为 `flex` 时，记得补 `flex-direction: row`；
- `align-items` / `justify-content` / `gap` 在 linear 下仍生效——"能居中、有间距、
  但方向错"正是这类问题的典型现象；
- **`justify-content` 只有 `center` 可用**（真机 2026-11-05 复测）：`flex-start` /
  `flex-end` 被按 `center` 处理，`flex-direction` 两个方向都一样。需要"贴某条边"
  时不要用主轴对齐，改用 `flex-grow: 1` 的空占位 view 把目标元素挤到该侧
  （`flex-grow` 可用，wd-cell 的两端对齐即此机制）；`position: fixed` +
  `display: flex` 的节点还会按内容尺寸收缩，宽高要按窗口像素显式下发
  （组件库的 `.wd-popup-harness` / `.wd-overlay` 即这两条规则的产品化）。

```vue
<template>
  <!-- 正确：横向排列的容器显式声明 display:flex -->
  <view :style="{ display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', gap: '10px' }">
    <wd-button>主要按钮</wd-button>
    <wd-button>成功</wd-button>
  </view>
</template>
```

组件库内部已按同一规则整改（按钮根节点、评分星标、步骤条、开关轨道等）；
详见仓库根目录 `CONVENTIONS.md` §14。

## 原生能力模型（没有 uni 兼容层）

ADR-022 起，本库**删除了 `common/uni.ts` 兼容层**（`configureUniAdapter` 一并移除）。
能力分两类，判定来源都是真实存在的实现，不做「假装可用」：

| 能力 | 来源 | 缺失时 |
| --- | --- | --- |
| 节点度量 / 原生 UIMethod | `lynx.createSelectorQuery()` | 零尺寸兜底 + 一次 warning |
| 交叉观察（sticky） | `lynx.createIntersectionObserver()` | 退回纯 CSS `position: sticky` |
| 屏幕信息 | 标准 `SystemInfo` 全局对象 | 组件使用已有尺寸兜底，实际视口应由应用上报 |
| 安全区 | 宿主 `getSafeAreaInsets()`、扩展 `SystemInfo` 字段、裸 CSS env | 保留普通 UI 留白；未知仍需真机/宿主确认，不伪造精确零 |
| 原生 `<video>` | 引擎版本 ≥ 4.1，或宿主 `supportsVideoElement()` | 降级为封面占位 |
| 路由 / 媒体选择 / 上传 / 页面滚动 / 振动 / 拨号 | `NativeModules.WotLynxUI`、`lynx.getJSModule('WotLynxUI')` 或 `configureHost()` | 只 warning + 事件，不伪造成功 |
| Canvas 2D 导出 | 宿主 `createCanvasContext` + `canvasToTempFilePath` | 降级为 SVG / 直接失败回调 |

```ts
import { configureHost } from 'wot-lynx-ui'

configureHost({
  navigateTo: (options) => router.push(options.url),
  chooseMedia: (options) => myMediaPicker.pick(options),
  uploadFile: (options) => myUploader.upload(options)
})
```

宿主专属能力的完整契约见 `packages/core/src/common/host.ts`；`configureHost(null)`
撤回注入，回到 Native Module 探测。

### 视频播放的宿主要求

[官方 video 文档](https://lynxjs.org/api/elements/built-in/video.md)标明 Android、iOS 和 Harmony 的原生视频元素从 **Lynx 4.1** 起实验性支持；4.0 不能按「主版本同为 4」直接放行。版本缺失或非法时保守降级，宿主 `supportsVideoElement()` 的显式结果优先。

- 4.0 宿主需要升级到实际包含 `video` 的 SDK/应用，或在原生工程中接入契约兼容的播放器。只升级 npm 包、重新打 JS bundle、把 `supportsVideoElement` 写成恒真，都不会安装原生播放器。
- 宿主裁掉该元素时应返回 `false`；只有已注册并支持该元素的属性、事件及 UIMethod 时才声明 `true`。不要用创建未知节点来试探支持情况，节点创建异常可能发生在 JS 无法捕获的原生侧。
- `WdVideoPreview` 无能力时显示原因而非可点击的假播放按钮；支持时由原生 `playing` / `paused` 等事件驱动状态，`firstframe` 后撤掉封面。调用失败或媒体 `error` 会显示提示，可点击播放重试。原生内置 `video` 当前只承诺在线网络资源，不把本地临时路径当作已支持。
- `fullScreen` 表示铺满预览层并自动播放，不代表宿主横屏或系统全屏。真机仍需检查有画面/声音、暂停后重播、关闭后无残留声音、快速重开与换片；无崩溃或封面可见不等于播放验收通过。

## 能力降级的组件

| 组件 | 状态 | 说明 |
| --- | --- | --- |
| `WdImgCropper` 图片裁剪 | 接口保留 | Lynx 无 Canvas 2D API：宿主注册 `createCanvasContext` + `canvasToTempFilePath` 时走真实位图导出（`fileType` / `quality` 生效）；未注册时降级为 SVG data URI 导出（`tempFilePath` 以 `data:image/svg+xml` 开头），`confirm` 链路不断。裁剪框拖动 / 双指缩放 / 旋转与 wot-ui 一致 |
| `WdUpload` 上传 | 依赖宿主选图 | 通过宿主 `chooseMedia` / `uploadFile`（或自定义 `uploadMethod`）提供真实能力。Demo 用 view 唤起标准选择与校验链路，不渲染 `input type="file"`，避免真机弹输入法；宿主未接入会提示。`uploadMethod` 只模拟网络上传；Web 文件选择也需宿主适配，不能把 x-input 的 fakepath 当可用文件 |
| `WdVideoPreview` | 依赖原生 video | Android/iOS/Harmony 原生 `<video>` 自 Lynx 4.1 起实验性支持；4.0/无能力宿主显示不支持提示而不创建视频节点。调用失败或媒体错误可见并可重试；只有收到原生播放事件才显示播放态，首帧后撤封面，关闭/换片/卸载停止旧播放器 |
| `WdSwiper` / `WdImagePreview` 轮播 | 自研实现 | `swiper` / `swiper-item` 并非 Lynx 引擎内置元素，其 BehaviorController 由宿主链接的 LynxUI 注册；宿主缺失时引擎抛 "No BehaviorController defined for class swiper"（错误码 9902）致命异常且 JS 侧无法捕获。故轮播改用引擎内置元素（scroll-view / view / image）+ scroll-left 分页自研实现，任何宿主均可用；`adjust-height` / `adjust-vertical-height`（支付宝小程序专有能力）随之失效 |
| `WdTour` 富文本内容 | 纯文本 | `rich-text` 节点降级为 `<text>` 展示 |
| `WdWatermark` 文字宽度 | 近似换行 | Lynx 无 `measureText`，按字符宽度估算换行位置 |
| `WdCircle` 渐变色 / `WdQrCode` 渐变 | 降级为纯色 | Lynx 引擎 SVG content 仅支持 `svg`/`g`/`path`/`rect`/`circle`/`polyline`，`linearGradient`/`stop`/`defs` 会触发真机 `PaintingContext.insertNode` "unknown child signature" 致命异常（错误码 9902），渲染路径取首个色标作为纯色（导出 data URI 仍为标准 SVG 渐变） |
| `WdQrCode` / `WdBarCode` | SVG 实现 | 二维码编码器（Byte 模式 / 版本 1-10 / Reed-Solomon 纠错 / 掩码评估）在后台线程运行，产出模块矩阵后以 SVG `rect` 平铺；条形码为 Code128 编码 |

## 原生功能与历史属性

- `Checkbox.size="large"` 实际设置大号文字与图标；未设置时继承 CheckboxGroup.size，显式空串可恢复单项普通尺寸。`maxWidth` 约束标签宽度并单行省略；撤回属性会清除覆盖。
- `DatetimePickerView.boundaryMinDate` / `boundaryMaxDate` 在日期模式下与 minDate/maxDate 取交集，动态更新列与修正值；边界无交集时下界优先。time 模式继续使用 minHour/maxHour 等时分秒配置。
- `Button.openType` 及相关信息经宿主 `openType` 能力处理；缺少宿主能力时不会伪造成功。按压反馈使用原生 CSS，历史小程序 hover 时序参数不代表 Lynx 具备相同平台行为。
- `Cell.to` / `replace` 通过导航事件与宿主能力处理；未接入宿主路由时由业务消费事件。
- Signature / ImgCropper 的位图格式与质量需要宿主 Canvas 2D；SVG 导出仍保留自己的能力边界。

本项目不再为了模仿参考实现而故意保留可实现功能的空操作。小程序专属元数据仍可能作为历史属性保留，具体支持范围见属性说明；不要由“类型存在”推导平台能力可用。

## 已适配保留的能力

- 全部 106 个公开组件及 5 个内部 props 模块使用本项目的运行时契约；`check:contracts` 与 `check:native` 参与默认验证。可选 `reference:wot` 仅输出历史对照，不决定功能实现。完整类型、交互和真机行为分别验证
- 16 种语言包（`Locale`）
- `useToast` / `useNotify` 等函数式 API
- BEM 类名结构（`wd-xxx__element--modifier`）
- `--wot-*` 设计令牌完整级联（组件变量 → 语义变量 → 原始刻度 → 字面值）
