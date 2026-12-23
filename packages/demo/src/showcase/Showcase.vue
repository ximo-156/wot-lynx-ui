/*
 * Showcase — 两个入口共用的全量目录（106/106 组件各占一页）。
 *
 * R19（2026-11-09）按组件分页：真机反馈「每一个组件都要能显示出来，按页分」。
 * 此前 54 个演示节把多个组件塞进同一节（一个「表单体系」节里十几件），
 * 目录按节走，单个组件没有自己的页面。现收敛为**一个组件一节**：
 * 节名即组件标签（name="wd-button"），标题与 component-checks.ts 的检查项
 * 同名，目录逐页浏览与 wot-ui demo 的组件列表一致。
 *
 * 普通浏览只挂载一个 DemoSection，未选中的 slot 不求值；切换后卸载其
 * 原生节点、定时器与观察器。填写值由本层保存，子组件临时状态不保活。
 * 全量挂载仍可显式进入压力模式，不复制一份缩水的「性能演示」。
 * 页面骨架（config-provider / scroll-view）保留在各自入口。
 *
 * device-test 入口可传入 checkMap：为该组件页渲染「真机检查」卡（检查项
 * 来自 component-checks.ts，与演示同页，不再是纯文字清单）。主 demo 不传。
 */
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue-lynx'
import { hasHostCapability, listIcons, useToast } from 'wot-lynx-ui'
import { demoBrokenImage, demoCropImage, demoImage } from '../assets/demo-images'
import { useDemoDialog } from '../useDemoDialog'
import UploadEvokeButton from './UploadEvokeButton.vue'
import ShowcaseLayout from './ShowcaseLayout'
import DemoSection from './DemoSection'
import type { TestItem } from '../device-test/checklist'

const layoutProps = withDefaults(defineProps<{
  columns?: number; contentWidth?: number; browse?: boolean; scrollTarget?: string
  header?: boolean; checkMap?: Record<string, TestItem>; checked?: Record<string, boolean>
  initialSection?: string
}>(), {
  columns: 1, contentWidth: 0, browse: false, scrollTarget: '',
  header: true, checkMap: () => ({}), checked: () => ({}), initialSection: 'wd-button'
})

const emit = defineEmits<{
  (e: 'check-toggle', item: TestItem): void
}>()

// 组件通过 wotLynxUI 插件全局注册（Tier 1：基础组件）
const count = ref(0)
const switchValue = ref(true)
const radioValue = ref('a')
// wd-radio-group 页独立选中值：不与 wd-radio 页的 radioValue 共享
const radioGroupValue = ref('a')
const checkboxValues = ref<string[]>(['a'])
// wd-checkbox-group 页独立选中值：不与 wd-checkbox 页的 checkboxValues 共享
const checkboxGroupValues = ref<string[]>(['a'])
const inputValue = ref('')
// search 独立 ref：与 Input 共用同一 ref 时，在 Input 输入后清空会让
// wd-search 的封面占位与原生 input 同时在场（双占位缺陷，组件侧已加复位，
// demo 层仍拆开避免歧义）
const searchValue = ref('')
const searchStatus = ref('点击搜索框输入；取消可清空并收起键盘')
function onSearchCancel() {
  searchValue.value = ''
  searchStatus.value = '已取消搜索'
}
function onSearch(event: { value: string }) {
  searchStatus.value = event.value ? `搜索：${event.value}` : '请输入搜索关键词'
}
const textareaValue = ref('')
const numberValue = ref(5)
const numberChangeCount = ref(0)
const sliderValue = ref(50)
const rateValue = ref(3)
const segmentedValue = ref('日')
const pickerVisible = ref(false)
const pickerValue = ref<string[]>(['a'])
const pickerColumns = ref([
  ['a', 'b', 'c'],
  ['x', 'y', 'z']
])
// PickerView 独立值：与弹出式 Picker 分开，压力模式两页同显时互不串写
const pickerViewValue = ref<string[]>(['a'])
const datetimeVisible = ref(false)
const datetimeValue = ref(Date.now())
const calendarVisible = ref(false)
const calendarValue = ref<number | null>(null)
const keyboardVisible = ref(false)
const payValue = ref('')
// ---- Keyboard 键盘 Demo 状态（默认数字 / 自定义 / 车牌三种模式） ----
// 数字键盘独立值：wd-password-input 页的 payValue 与这里分开
const numberKeyboardVisible = ref(false)
const numberKeyboardValue = ref('')
const customKeyboardVisible = ref(false)
const customKeyboardValue = ref('')
const carKeyboardVisible = ref(false)
const carKeyboardValue = ref('')
const verifyPassed = ref(false)
const slideVerifyRef = ref<any>(null)
const uploadFiles = ref<any[]>([])

/**
 * 宿主选图能力探测（公开 API hasHostCapability，实时读取 NativeModules /
 * lynx.getJSModule / configureHost）。真机上 Lynx 引擎不内置相册：只有宿主
 * 注册了 WotMediaPicker（或 WotLynxUI 的 chooseMedia）时点「+」才会弹系统
 * 相册。这里把结论显示在演示区，用来区分「宿主没装模块」和「模块装了但链路
 * 坏了」——官方 LynxExplorer 扫码加载的 bundle 永远显示未接入。
 */
const uploadHostReady = ref(false)
function refreshUploadHostStatus() {
  uploadHostReady.value = hasHostCapability('chooseMedia')
}
onMounted(refreshUploadHostStatus)

/**
 * 演示上传方法（wd-upload 的 uploadMethod 扩展点）：模拟 0→100 进度后成功。
 * demo 的 action="" 没有真实端点，不注入实现时上传会停在 fail 态并显示
 * "uploadFile:fail not supported in lynx"——那是给真实宿主的降级语义，
 * 不是演示效果。真实宿主请注入自己的上传实现（docs/guide/quick-start.md）。
 */
function demoUploadMethod(file: any, formData: any, options: any) {
  console.warn('[demo] uploadMethod 为演示桩（模拟进度与成功），未发起真实网络请求')
  let progress = 0
  const timer = setInterval(() => {
    progress = Math.min(100, progress + 20)
    options.onProgress({ progress, totalBytesSent: progress, totalBytesExpectedToSend: 100 }, file)
    if (progress >= 100) {
      clearInterval(timer)
      options.onSuccess({ statusCode: 200, data: { url: file.url } }, file, formData)
    }
  }, 150)
  return {
    abort: () => clearInterval(timer)
  }
}

// 相册由宿主提供；缺失能力、取消或权限错误都应明确反馈，不能转成输入框。
function onUploadChooseError(e: any) {
  refreshUploadHostStatus()
  const errMsg = String(e?.error?.errMsg || e?.error?.message || '')
  console.warn('[demo] upload chooseerror', e)
  if (/cancel/i.test(errMsg)) {
    toast.info('已取消选择')
    return
  }
  if (errMsg.includes('宿主未注册')) {
    toast.error('当前宿主未接入相册/拍照能力：需安装带 WotMediaPicker 原生模块的 Lynx 宿主 APK（扫码用的官方 Explorer 不含该模块）')
    return
  }
  toast.error(errMsg || '选择图片失败，请检查相册权限')
}
const tabValue = ref(0)
// wd-tab 页独立选中值：不与 wd-tabs 页的 tabValue 共享
const tabPanelValue = ref(0)
const sidebarValue = ref('a')
// wd-sidebar-item 页独立选中值
const sidebarItemValue = ref('a')
const progressValue = ref(60)
const pageValue = ref(1)
const qrText = ref('https://wot-ui.cn')
const barText = ref('1234567890128')
const collapseActive = ref<string[]>(['1'])
const accordionActive = ref('1')
// wd-collapse-item 页独立展开值
const collapseItemActive = ref<string[]>(['1'])
const tableData = ref([
  { name: '张三', age: 28, city: '北京' },
  { name: '李四', age: 34, city: '上海' }
])
const swiperList2 = ref([
  { value: demoImage, text: '1' },
  { value: demoImage, text: '2' }
])
const { dialogRef, dialogEvent, showDialog } = useDemoDialog()
const actionSheetRef = ref<any>(null)
const notifyRef = ref<any>(null)
const asVisible = ref(false)

// 内置图标画廊：当前全部注册图标经 wd-pagination 分页展示（每页 30 个 = 5 列 × 6 行）
const allIcons = listIcons()
const iconPageSize = 30
const iconTotalPage = Math.ceil(allIcons.length / iconPageSize)
const iconPage = ref(1)
const selectedIcon = ref('')
const pagedIcons = computed(() => allIcons.slice((iconPage.value - 1) * iconPageSize, iconPage.value * iconPageSize))

function showDemoActionSheet() {
  actionSheetRef.value?.open()
}

function showDemoNotify() {
  notifyRef.value?.showNotify({ message: '这是一条消息通知', type: 'primary' })
}

function onTapButton() {
  count.value++
}

// ---- Form 校验示例 ----
const formRef = ref<any>(null)
const formModel = ref({ name: '', phone: '' })
// wd-form-item 页独立模型：不与 wd-form 页的 schema 校验模型共享
const formItemModel = ref({ name: '', phone: '', memo: '' })
const formSchema = {
  validate(model: Record<string, any>) {
    const issues: Array<{ path: string[]; message: string }> = []
    if (!model.name) issues.push({ path: ['name'], message: '请输入姓名' })
    if (!/^1\d{10}$/.test(model.phone || '')) issues.push({ path: ['phone'], message: '手机号格式不正确' })
    return issues
  }
}

async function onValidate() {
  const result = await formRef.value?.validate()
  console.log('[demo] form validate result:', result)
}

function onReset() {
  formRef.value?.reset()
}

// ---- 导航类组件 Demo 状态（Tier 5 补齐） ----
// IndexBar 索引数据（anchor 的 index 必填，按此注册右侧索引条）
const indexBarData = ref([
  { index: 'A', cities: ['北京', '蚌埠', '保定'] },
  { index: 'B', cities: ['重庆', '成都'] },
  { index: 'C', cities: ['长沙', '长春'] },
  { index: 'D', cities: ['大连', '东莞'] }
])
// SortButton 排序状态：-1 升序 / 0 无 / 1 降序
const sortValue = ref(0)
const sortResetValue = ref(0)
const sortDescValue = ref(0)
const sortLineValue = ref(1)
// SwiperNav 是轮播指示器；控制按钮发 change({ dir, source })，由父层更新 current。
const swiperNavTypes = ['dots', 'dots-bar', 'fraction'] as const
const swiperNavTotal = 3
const swiperNavIndex = ref(0)
const swiperNavEvent = ref('尚未操作')
function onSwiperNavChange(event: { dir: 'prev' | 'next'; source: string }) {
  const offset = event.dir === 'prev' ? -1 : 1
  swiperNavIndex.value = (swiperNavIndex.value + offset + swiperNavTotal) % swiperNavTotal
  swiperNavEvent.value = `${event.source}: ${event.dir}`
}
// Tabbar 选中值（与既有 tabValue 区分）
const tabbarValue = ref(0)
const tabbarRoundValue = ref(1)
// TabbarItem 演示选中值
const tabbarItemValue = ref(2)
// Loadmore 状态循环切换：loading -> error -> finished
const loadmoreState = ref<'loading' | 'error' | 'finished'>('loading')
function cycleLoadmoreState() {
  loadmoreState.value = loadmoreState.value === 'loading' ? 'error' : loadmoreState.value === 'error' ? 'finished' : 'loading'
}
// Fab 展开状态（v-model:active）
const fabActive = ref(false)
const fabActiveLeft = ref(false)
// 悬浮按钮是否挂载：fixed 节点会一直浮在整页之上，演示页默认不渲染
const fabDemoVisible = ref(false)

// ---- 展示 / 布局类组件 Demo 状态（Tier 5 补齐） ----
// Skeleton 骨架屏
const skeletonLoading = ref(true)
const skeletonRowCol = ref<Array<number | Record<string, string>>>([
  { width: '40%' },
  3,
  { width: '96px', height: '96px' }
])
// CountTo 数字滚动（无 expose 方法，重新播放用 :key 强制重挂载）
const countToKey = ref(0)
const countToDone = ref(false)
function onCountToFinish() {
  countToDone.value = true
}
function replayCountTo() {
  countToKey.value++
  countToDone.value = false
}
// Backtop 回到顶部（scrollTop 必填）。
// 「位置回显」与「滚动指令」必须分成两个 ref：scroll-top 是程序化指令通道，
// 把 @scroll 的实时位置写回它，引擎就会按事件值反复瞬移——真机上 BG→MT
// 属性补丁滞后于触摸/惯性，Web 上 rAF 里的 scrollTo 也晚于当前帧，滚动中
// 列表按过时位置来回闪跳。回显只喂 wd-backtop 的显隐与文案；指令只在点击
// 回顶时写，用户滚动期间属性不动，原生滚动全程不受干扰。
const backtopScrollPos = ref(0)
const backtopScrollCmd = ref(0)
function onBacktopScroll(e: any) {
  const value = Number(e?.detail?.scrollTop)
  // Lynx Web 的 scroll 事件在 scrollTop===0 时上报 -scrollHeight/2，归一为 0
  backtopScrollPos.value = Number.isFinite(value) ? Math.max(0, value) : 0
}
function onBacktopTap() {
  console.log('[demo] backtop tap, 回到顶部')
  backtopScrollPos.value = 0
  // scroll-top 只在值变化时生效：先 -1 复位再置 0，重复回顶也触发
  // （wd-select-picker 同款指令写法）
  backtopScrollCmd.value = -1
  nextTick(() => {
    backtopScrollCmd.value = 0
  })
}
// Resize 尺寸监听
const resizeHeight = ref(60)
const resizeCount = ref(0)
function onResize(e: any) {
  resizeCount.value++
  console.log('[demo] resize', e)
}
function toggleResizeHeight() {
  resizeHeight.value = resizeHeight.value === 60 ? 140 : 60
}

// ---- 选择器 / 表单类组件 Demo 状态（Tier 5 补齐） ----
// Cascader 级联选择
const cascaderVisible = ref(false)
// 静态级联的 v-model 是叶子值；完整路径来自 confirm.selectedOptions。
type RegionSelection = { selectedOptions: { text: string }[] }
const cascaderValue = ref('')
const cascaderLabel = ref('未选择')
const cascaderOptions = ref([
  {
    value: 'zj',
    text: '浙江省',
    children: [
      {
        value: 'hz',
        text: '杭州市',
        children: [
          { value: 'xh', text: '西湖区' },
          { value: 'bh', text: '滨江区' }
        ]
      },
      { value: 'nb', text: '宁波市', children: [{ value: 'jb', text: '江北区' }] }
    ]
  },
  {
    value: 'js',
    text: '江苏省',
    children: [
      {
        value: 'nj',
        text: '南京市',
        children: [
          { value: 'xw', text: '玄武区' },
          { value: 'gl', text: '鼓楼区' }
        ]
      }
    ]
  },
  {
    value: 'gd', text: '广东省',
    children: [{ value: 'sz', text: '深圳市', children: [{ value: 'ns', text: '南山区' }] }]
  }
])
function onCascaderConfirm({ selectedOptions }: RegionSelection) {
  cascaderLabel.value = selectedOptions.map(option => option.text).join(' / ')
}
// SelectPicker 下拉选择
const selectPickerVisible = ref(false)
const selectPickerValue = ref<string[]>(['fruit'])
const selectPickerColumns = ref([
  { value: 'fruit', label: '水果' },
  { value: 'veg', label: '蔬菜' },
  { value: 'meat', label: '肉类' },
  { value: 'drink', label: '饮品' }
])
// DropMenu 下拉菜单
const dropSortValue = ref('')
const dropPriceValue = ref('')
const dropSortOptions = ref([
  { value: 'new', label: '最新发布' },
  { value: 'sales', label: '销量优先' },
  { value: 'price', label: '价格从低到高' }
])
const dropPriceOptions = ref([
  { value: '0-50', label: '50 元以下' },
  { value: '50-100', label: '50 - 100 元' },
  { value: '100+', label: '100 元以上' }
])
const dropSortLabel = ref('')
const dropPriceLabel = ref('')
function onSortChange(e: any) {
  dropSortLabel.value = dropSortOptions.value.find((o) => o.value === e.value)?.label || ''
}
function onPriceChange(e: any) {
  dropPriceLabel.value = dropPriceOptions.value.find((o) => o.value === e.value)?.label || ''
}
// DropMenuItem 自定义字段
const dropCustomValue = ref('')
const dropCustomOptions = ref([
  { id: 1, name: '选项一' },
  { id: 2, name: '选项二' },
  { id: 3, name: '选项三' }
])
const dropDisabledValue = ref('')
const dropCustomLabel = ref('')
function onCustomChange(e: any) {
  dropCustomLabel.value = dropCustomOptions.value.find((o) => o.id === e.value)?.name || ''
}
// CalendarView / DateTimePickerView 内嵌视图
const calendarViewValue = ref<number | null>(null)
const datetimePickerViewValue = ref(Date.now())
// ImgCropper 图片裁剪
const cropperVisible = ref(false)
const cropperResult = ref('')
function onCropperConfirm(e: any) {
  // 无宿主 canvas 能力时组件降级为 SVG data URI（tempFilePath 前缀可区分）
  const kind = String(e.tempFilePath).startsWith('data:image/svg+xml') ? 'SVG' : '文件'
  cropperResult.value = `缩放 ${e.scale} · ${e.width}×${e.height} · ${kind}`
}
// SwipeAction 滑动操作
const swipeCells = ref([
  { title: '单元格一', status: 'close' },
  { title: '单元格二', status: 'close' },
  { title: '单元格三', status: 'close' }
])
const swipeTip = ref('左右横滑单元格，点击两侧按钮')
// TableColumn 作用域插槽自定义列
const tableColData = ref([
  { name: '张三', status: '进行中', score: 92 },
  { name: '李四', status: '已完成', score: 85 },
  { name: '王五', status: '未开始', score: 78 }
])

// ---- 弹层反馈类组件 Demo 状态（Tier 5 补齐） ----
// Popup 弹出层（实际 API 为 modelValue / update:modelValue，无 visible prop）
const popupVisible = ref(false)
const popupPosition = ref<'center' | 'top' | 'bottom' | 'left' | 'right'>('center')
function openPopup(position: 'center' | 'top' | 'bottom' | 'left' | 'right') {
  popupPosition.value = position
  popupVisible.value = true
}
// Overlay 遮罩（仅 show prop）
const overlayVisible = ref(false)
// Popover 气泡弹出
const popoverVisible = ref(false)
const popoverMenu = ref([
  { iconClass: 'setting', content: '选项一' },
  { iconClass: 'picture', content: '选项二' },
  { iconClass: 'film', content: '选项三' }
])
// Tooltip 文字提示
const tooltipVisible = ref(false)
// Tour 新手引导
const tourVisible = ref(false)
const tourSteps = ref([
  { element: '#tour-target-1', title: '第一步', content: '这里是第一步的引导说明' },
  { element: '#tour-target-2', title: '第二步', content: '这里是第二步的引导说明' }
])
// Curtain 幕帘
const curtainVisible = ref(false)
// FloatingPanel 浮动面板（无 modelValue，:height 受控 + @height-change 回写）
const panelVisible = ref(false)
const panelHeight = ref(200)
function onPanelHeightChange(e: any) {
  panelHeight.value = e.height
}
// Toast 轻提示（命令式 hook，与 wd-toast 的 selector 配对）
const toast = useToast('demo-toast')
// ImagePreview / VideoPreview 命令式 API（ref + selector）
const imagePreviewRef = ref<any>(null)
const previewImages = ref([
  demoImage,
  demoImage,
  demoImage
])
function showImagePreview() {
  imagePreviewRef.value?.open({ images: previewImages.value, startPosition: 0 })
}
const videoPreviewRef = ref<any>(null)
const demoVideoUrl = 'https://www.w3schools.com/html/mov_bbb.mp4'
function showVideoPreview() {
  videoPreviewRef.value?.open({ url: demoVideoUrl, poster: demoImage, title: '示例视频' })
}
// RootPortal 根节点容器
const portalBarVisible = ref(false)

// ---------- 补充组件（全量覆盖：此前主 demo 未出现的 6 个组件）----------
// 真机巡检要求「106 个组件全部有可渲染实例」，这 6 个此前只在文档里，
// 真机上从未被看过一眼，R19 起各自成为独立组件页。
const iconSizes = ref([16, 20, 24, 32])
const addressInfo = ref({
  name: '张三',
  tel: '13800138000',
  province: '广东省',
  city: '深圳市',
  county: '南山区',
  addressDetail: '科技园路 1 号',
  isDefault: true
})
const addressAreaVisible = ref(false)
const addressAreaValue = ref('ns')
function openAddressArea(draft: typeof addressInfo.value) {
  // change-area 带回尚未保存的表单，回填地区时必须保留这份草稿。
  addressInfo.value = draft
  addressAreaVisible.value = true
}
function onAddressAreaConfirm({ selectedOptions }: RegionSelection) {
  const [province, city, county] = selectedOptions.map(option => option.text)
  addressInfo.value = { ...addressInfo.value, province, city, county }
}
const coupons = ref([
  { id: 1, name: '满 100 减 20', value: 20, unit: 'yuan', condition: '满 100 元可用', reason: '2026.10.01 - 2026.12.31' },
  { id: 2, name: '8 折优惠', value: 8, unit: 'discount', condition: '满 200 元可用', reason: '2026.10.01 - 2026.12.31' }
])
const chosenCoupon = 0
const pullRefreshing = ref(false)
const pullRefreshCount = ref(0)
function onPullRefresh() {
  pullRefreshCount.value++
  setTimeout(() => { pullRefreshing.value = false }, 800)
}
const shareVisible = ref(false)
const shareOptions = ref([
  { name: '微信好友', icon: 'chat' },
  { name: '朋友圈', icon: 'picture' },
  { name: '复制链接', icon: 'link' }
])
const submitPrice = (12880 / 100).toFixed(2)
const submitCount = ref(0)

// Values live in this catalog; transient surfaces must not reopen on return.
// Sections themselves are not kept alive (offscreen timers/observers stop).
function resetTransientDemos() {
  for (const visible of [pickerVisible, datetimeVisible, calendarVisible, keyboardVisible,
    numberKeyboardVisible, customKeyboardVisible, carKeyboardVisible, asVisible, fabDemoVisible, fabActive, fabActiveLeft,
    cascaderVisible, addressAreaVisible, selectPickerVisible, cropperVisible, popupVisible, overlayVisible,
    popoverVisible, tooltipVisible, tourVisible, curtainVisible, panelVisible, portalBarVisible, shareVisible]) {
    visible.value = false
  }
  verifyPassed.value = false
  slideVerifyRef.value?.reset()
  toast.close()
  notifyRef.value?.closeNotify()
  dialogRef.value?.close()
  imagePreviewRef.value?.close()
  videoPreviewRef.value?.close()
}
</script>

<template>
  <ShowcaseLayout :columns="layoutProps.columns" :content-width="layoutProps.contentWidth" :browse="layoutProps.browse" :scroll-target="layoutProps.scrollTarget" :initial-section="layoutProps.initialSection" :check-map="layoutProps.checkMap" :checked="layoutProps.checked" @check-toggle="(item: TestItem) => emit('check-toggle', item)" @section-change="resetTransientDemos">
      <view v-if="layoutProps.header" class="page__header">
        <text class="page__title">wot-lynx-ui</text>
        <text class="page__subtitle">Vue Lynx 组件库 · Lynx / Web · {{ layoutProps.columns }} 列 · {{ count }}</text>
        <text class="demo-tag">build R19 · 106 组件逐页浏览；默认按项挂载</text>
      </view>

      <!-- ============ 基础件 ============ -->
      <DemoSection name="wd-button" title="Button 按钮" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">类型</text>
          <view class="demo-row">
            <wd-button type="primary" @tap="onTapButton">主要按钮</wd-button>
            <wd-button type="success">成功</wd-button>
            <wd-button type="danger">危险</wd-button>
          </view>
          <view class="demo-row">
            <wd-button type="warning">警告</wd-button>
            <wd-button type="info">信息</wd-button>
          </view>

          <text class="demo-panel__label">变体</text>
          <view class="demo-row">
            <wd-button type="primary" variant="plain">朴素</wd-button>
            <wd-button type="primary" variant="dashed">虚线</wd-button>
            <wd-button type="primary" variant="soft">柔和</wd-button>
            <wd-button type="primary" variant="subtle">淡雅</wd-button>
            <wd-button type="primary" variant="text">文字</wd-button>
          </view>

          <text class="demo-panel__label">尺寸</text>
          <view class="demo-row">
            <wd-button type="primary" size="large">大按钮</wd-button>
            <wd-button type="primary" size="medium">中按钮</wd-button>
            <wd-button type="primary" size="small">小按钮</wd-button>
            <wd-button type="primary" size="mini">迷你</wd-button>
          </view>

          <text class="demo-panel__label">图标与状态</text>
          <view class="demo-row">
            <wd-button type="primary" icon="setting">设置</wd-button>
            <wd-button type="primary" loading>加载中</wd-button>
            <wd-button disabled>禁用</wd-button>
            <wd-button type="danger" round>圆角</wd-button>
          </view>

          <text class="demo-panel__label">块级按钮</text>
          <view class="demo-row demo-row--block">
            <wd-button type="primary" block>主要按钮</wd-button>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-cell" title="Cell 单元格" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">标题 / 右侧值 / 描述 / 图标 / 箭头</text>
          <wd-cell-group border>
            <wd-cell title="单元格" value="内容" />
            <wd-cell title="图标 + 箭头" prefix-icon="setting" is-link value="跳转" />
            <wd-cell title="描述文本" label="这是描述信息" value="内容" />
          </wd-cell-group>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-cell-group" title="CellGroup 单元格组" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">卡片分组（insert）+ 标题宽度 + 垂直布局</text>
          <wd-cell-group title="卡片分组" insert>
            <wd-cell title="左侧标题宽度" value="内容" title-width="120" />
            <wd-cell title="垂直布局" label="上下排列" value="内容" layout="vertical" />
          </wd-cell-group>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-icon" title="Icon 图标" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">内置图标（{{ allIcons.length }} 个，wd-pagination 分页展示）</text>
          <wd-grid :column="5">
            <wd-grid-item v-for="name in pagedIcons" :key="name" :icon="name" :text="name" ellipsis @click="selectedIcon = name" />
          </wd-grid>
          <view class="demo-row" :style="{ 'justify-content': 'center', 'margin-top': '4px' }">
            <wd-pagination v-model="iconPage" :total-page="iconTotalPage" show-icon />
          </view>
          <text class="demo-panel__label">size / color 实时生效</text>
          <view class="demo-row">
            <view v-for="s in iconSizes" :key="s" class="demo-icon-action" accessibility-role="button" :accessibility-label="'设置图标 ' + s + 'px'" @tap="selectedIcon = 'setting · ' + s + 'px'">
              <wd-icon name="setting" :size="s + 'px'" color="#755ffe" />
            </view>
          </view>
          <text class="demo-panel__label">{{ selectedIcon ? '已点击：' + selectedIcon : '点击图标查看名称' }}</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-img" title="Img 图片" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">mode 裁剪模式</text>
          <view class="demo-row">
            <wd-img :src="demoImage" width="110" height="80" mode="aspectFill" />
            <wd-img :src="demoImage" width="110" height="80" mode="aspectFit" />
            <wd-img :src="demoImage" width="110" height="80" mode="widthFix" />
          </view>
          <text class="demo-panel__label">圆形 / 圆角 / 懒加载 / 预览</text>
          <view class="demo-row">
            <wd-img :src="demoImage" width="72" height="72" round />
            <wd-img :src="demoImage" width="72" height="72" radius="8" />
            <wd-img :src="demoImage" width="72" height="72" lazy-load />
            <wd-img :src="demoImage" width="72" height="72" enable-preview show-menu-by-longpress @load="(e: any) => console.log('[demo] img load', e)" />
          </view>
          <text class="demo-panel__label">错误态 / 点击</text>
          <view class="demo-row">
            <wd-img :src="demoBrokenImage" width="72" height="72" @error="(e: any) => console.log('[demo] img error', e)" />
            <wd-img :src="demoImage" width="72" height="72" round @tap="(e: any) => console.log('[demo] img tap', e)" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-input" title="Input 输入框" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">clearable 清除 + 受控回显</text>
          <view class="demo-row">
            <wd-input v-model="inputValue" placeholder="请输入" clearable :style="{ flex: '1' }" />
          </view>
          <text class="demo-tag">已输入：{{ inputValue || '（空）' }}</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-textarea" title="Textarea 文本域" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">多行 + 字数统计（showWordLimit / maxlength）</text>
          <view class="demo-row">
            <wd-textarea v-model="textareaValue" placeholder="多行输入" :show-word-limit="true" :maxlength="50" :style="{ flex: '1' }" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-loading" title="Loading 加载" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">四种类型</text>
          <view class="demo-row">
            <wd-loading type="circular" size="24px" />
            <wd-loading type="spinner" size="24px" />
            <wd-loading type="dots" size="24px" />
            <wd-loading type="wave" size="24px" />
          </view>
          <text class="demo-panel__label">颜色 / 文字 / 方向</text>
          <view class="demo-row">
            <wd-loading type="circular" size="20px" color="#755FFE" text="加载中" />
            <wd-loading type="dots" size="20px" direction="horizontal" text="横向" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-overlay" title="Overlay 遮罩" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">基础遮罩（:show 控制，点击遮罩关闭）</text>
          <view class="demo-row">
            <wd-button size="small" @tap="overlayVisible = true">显示遮罩</wd-button>
            <text class="demo-tag">show: {{ overlayVisible }}</text>
          </view>
        </view>
      </view>
      <wd-overlay :show="overlayVisible" @click="overlayVisible = false">
        <!-- 遮罩内容不能用 position: fixed：Lynx 会把 fixed 节点提升到页面根节点，
             它就不再是遮罩的子节点——遮罩隐藏时它照样常驻、点击也不会冒泡到遮罩
             （2026-10-19 演示页实测「点任意处关闭」失效）。这里用撑满 + flex 居中。 -->
        <view class="overlay-center">
          <view class="overlay-box">
            <text class="demo-panel__label">遮罩内容（点击任意处关闭）</text>
          </view>
        </view>
      </wd-overlay>
      </DemoSection>

      <DemoSection name="wd-popup" title="Popup 弹出层" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">弹出位置（v-model 受控，round + closable）</text>
          <view class="demo-row">
            <wd-button size="small" @tap="openPopup('top')">top</wd-button>
            <wd-button size="small" @tap="openPopup('bottom')">bottom</wd-button>
            <wd-button size="small" @tap="openPopup('center')">center</wd-button>
            <wd-button size="small" @tap="openPopup('left')">left</wd-button>
            <wd-button size="small" @tap="openPopup('right')">right</wd-button>
          </view>
          <view class="demo-row">
            <text class="demo-tag">position: {{ popupPosition }}</text>
            <text class="demo-tag">visible: {{ popupVisible }}</text>
          </view>
        </view>
      </view>
      <wd-popup v-model="popupVisible" :position="popupPosition" safe-area-inset-bottom round closable>
        <view :style="{ padding: '24px', 'min-width': '200px' }">
          <text class="demo-panel__label">position = {{ popupPosition }}</text>
          <text class="demo-panel__label">点击遮罩或关闭按钮退出</text>
        </view>
      </wd-popup>
      </DemoSection>

      <DemoSection name="wd-root-portal" title="RootPortal 根节点容器" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">fixed 内容经 RootPortal 提升至页面根节点，主题令牌保持继承</text>
          <view class="demo-row">
            <wd-button size="small" @tap="portalBarVisible = !portalBarVisible">{{ portalBarVisible ? '隐藏' : '显示' }}底部固定条</wd-button>
          </view>
          <wd-root-portal v-if="portalBarVisible">
            <view :style="{ position: 'fixed', left: '0', right: '0', bottom: '0', padding: '12px', 'background-color': 'var(--wot-primary-solid)' }">
              <text :style="{ color: 'var(--wot-text-white)', 'font-size': '13px' }">经 RootPortal 挂载的底部固定条</text>
            </view>
          </wd-root-portal>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-transition" title="Transition 过渡" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">弹层三件套的组合用法随 Popup/Dialog 演示回归</text>
          <view class="demo-row">
            <wd-transition :show="count > 0" name="fade-up">
              <view class="demo-transition-box">
                <text class="demo-transition-box__text">fade-up 过渡（点击主要按钮计数 > 0 时显示）</text>
              </view>
            </wd-transition>
          </view>
        </view>
      </view>
      </DemoSection>

      <!-- ============ 表单 ============ -->
      <DemoSection name="wd-form" title="Form 表单" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">schema 校验（错误提示出现在对应项下方）</text>
          <wd-form ref="formRef" :model="formModel" :schema="formSchema" error-type="message">
            <wd-form-item prop="name" title="姓名" required>
              <wd-input v-model="formModel.name" placeholder="请输入姓名" />
            </wd-form-item>
            <wd-form-item prop="phone" title="手机号" required>
              <wd-input v-model="formModel.phone" placeholder="请输入手机号" />
            </wd-form-item>
            <view class="demo-row">
              <wd-button type="primary" size="small" @tap="onValidate">校验</wd-button>
              <wd-button size="small" @tap="onReset">重置</wd-button>
            </view>
          </wd-form>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-form-item" title="FormItem 表单项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">必填星号 / 标题宽度 / 描述标签 / 垂直布局</text>
          <wd-form :model="formItemModel">
            <wd-form-item prop="name" title="姓名" required>
              <wd-input v-model="formItemModel.name" placeholder="请输入姓名" />
            </wd-form-item>
            <wd-form-item prop="phone" title="手机号" label="11 位手机号" title-width="96">
              <wd-input v-model="formItemModel.phone" placeholder="请输入手机号" />
            </wd-form-item>
            <wd-form-item prop="memo" title="备注" layout="vertical">
              <wd-input v-model="formItemModel.memo" placeholder="标题在上的垂直布局" />
            </wd-form-item>
          </wd-form>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-input-number" title="InputNumber 步进器" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">min / max 边界 + change 事件</text>
          <view class="demo-row">
            <wd-input-number v-model="numberValue" :min="0" :max="10" @change="numberChangeCount++" />
          </view>
          <text class="demo-tag">步进次数 {{ numberChangeCount }} · 当前值 {{ numberValue }}</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-search" title="Search 搜索框" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">搜索 / 取消（取消即清空并收起键盘）</text>
          <view class="demo-row">
            <wd-search v-model="searchValue" placeholder="搜索" :style="{ flex: '1' }" @cancel="onSearchCancel" @search="onSearch" />
          </view>
          <text class="demo-tag">{{ searchStatus }}</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-switch" title="Switch 开关" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-switch v-model="switchValue" />
            <text class="demo-tag">当前：{{ switchValue ? '开' : '关' }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-radio" title="Radio 单选框" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">未选中圆环 / 选中圆点</text>
          <view class="demo-row">
            <wd-radio-group v-model="radioValue">
              <wd-radio value="a">选项A</wd-radio>
              <wd-radio value="b">选项B</wd-radio>
            </wd-radio-group>
            <text class="demo-tag">当前：{{ radioValue }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-radio-group" title="RadioGroup 单选框组" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">横向排列（direction="horizontal"）</text>
          <view class="demo-row">
            <wd-radio-group v-model="radioGroupValue" direction="horizontal">
              <wd-radio value="a">选项A</wd-radio>
              <wd-radio value="b">选项B</wd-radio>
            </wd-radio-group>
            <text class="demo-tag">当前：{{ radioGroupValue }}</text>
          </view>
          <text class="demo-panel__label">整组禁用（子项不可点）</text>
          <view class="demo-row">
            <wd-radio-group model-value="a" disabled>
              <wd-radio value="a">选项A</wd-radio>
              <wd-radio value="b">选项B</wd-radio>
            </wd-radio-group>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-checkbox" title="Checkbox 多选框" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">未选中方框 / 选中勾</text>
          <view class="demo-row">
            <wd-checkbox-group v-model="checkboxValues">
              <wd-checkbox name="a">多选A</wd-checkbox>
              <wd-checkbox name="b">多选B</wd-checkbox>
            </wd-checkbox-group>
            <text class="demo-tag">已选：{{ checkboxValues.join('、') || '无' }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-checkbox-group" title="CheckboxGroup 多选框组" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">横向排列（换行后每行对齐）</text>
          <view class="demo-row">
            <wd-checkbox-group v-model="checkboxGroupValues" direction="horizontal">
              <wd-checkbox name="a">多选A</wd-checkbox>
              <wd-checkbox name="b">多选B</wd-checkbox>
              <wd-checkbox name="c">多选C</wd-checkbox>
            </wd-checkbox-group>
          </view>
          <text class="demo-tag">已选：{{ checkboxGroupValues.join('、') || '无' }}</text>
          <text class="demo-panel__label">整组禁用</text>
          <view class="demo-row">
            <wd-checkbox-group :model-value="['a']" disabled>
              <wd-checkbox name="a">多选A</wd-checkbox>
              <wd-checkbox name="b">多选B</wd-checkbox>
            </wd-checkbox-group>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-slider" title="Slider 滑块" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">单滑块（拖动跟手、气泡显示当前值）</text>
          <view class="demo-row">
            <wd-slider v-model="sliderValue" :style="{ flex: '1' }" />
            <text class="demo-tag">当前 {{ sliderValue }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-rate" title="Rate 评分" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-rate v-model="rateValue" />
            <text class="demo-tag">{{ rateValue }} 分</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-segmented" title="Segmented 分段器" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-segmented v-model:value="segmentedValue" :options="['日', '周', '月']" :style="{ flex: '1' }" />
          </view>
          <text class="demo-tag demo-segmented-value">分段选择：{{ segmentedValue }}</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-keyboard" title="Keyboard 键盘" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">默认数字键盘</text>
          <view class="demo-row">
            <wd-input v-model="numberKeyboardValue" placeholder="点右侧按钮弹起数字键盘" readonly :style="{ flex: '1' }" />
            <wd-button size="small" @tap="numberKeyboardVisible = true">弹起键盘</wd-button>
          </view>
          <view class="demo-row">
            <text class="demo-tag">已输入：{{ numberKeyboardValue || '（空）' }}</text>
          </view>

          <text class="demo-panel__label">自定义键盘（mode="custom"，extraKey 左侧小数点，右侧删除/关闭）</text>
          <view class="demo-row">
            <wd-input v-model="customKeyboardValue" placeholder="点右侧按钮弹起自定义键盘" readonly :style="{ flex: '1' }" />
            <wd-button size="small" @tap="customKeyboardVisible = true">弹起键盘</wd-button>
          </view>
          <view class="demo-row">
            <text class="demo-tag">已输入：{{ customKeyboardValue || '（空）' }}</text>
          </view>

          <text class="demo-panel__label">车牌键盘（mode="car"，autoSwitchLang 输入首位后自动切换英文）</text>
          <view class="demo-row">
            <wd-input v-model="carKeyboardValue" placeholder="点右侧按钮弹起车牌键盘" readonly :style="{ flex: '1' }" />
            <wd-button size="small" @tap="carKeyboardVisible = true">弹起键盘</wd-button>
          </view>
          <view class="demo-row">
            <text class="demo-tag">车牌：{{ carKeyboardValue || '（空）' }}</text>
          </view>
        </view>
      </view>
      <wd-keyboard v-model="numberKeyboardValue" v-model:visible="numberKeyboardVisible" />
      <wd-keyboard v-model="customKeyboardValue" v-model:visible="customKeyboardVisible" mode="custom" extra-key="." close-text="关闭" />
      <wd-keyboard v-model="carKeyboardValue" v-model:visible="carKeyboardVisible" mode="car" :maxlength="8" auto-switch-lang />
      </DemoSection>

      <DemoSection name="wd-password-input" title="PasswordInput 密码输入框" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">支付密码场景（length=6，配数字键盘）</text>
          <view class="demo-row">
            <wd-password-input :model-value="payValue" :length="6" :focused="keyboardVisible" />
            <wd-button type="primary" size="small" @tap="keyboardVisible = true">弹出键盘</wd-button>
          </view>
          <!-- 回显位数：键盘面板弹出时会盖住页面下行的密码框，没有这行就无法
               确认「输入是否保留」。密码场景只显位数不显明文。 -->
          <text class="demo-tag">已输入 {{ payValue.length }}/6 位</text>
        </view>
      </view>
      <wd-keyboard v-model="payValue" v-model:visible="keyboardVisible" :maxlength="6" />
      </DemoSection>

      <DemoSection name="wd-slide-verify" title="SlideVerify 滑动验证" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">按住左侧滑块拖到最右松手</text>
          <view class="demo-row">
            <wd-slide-verify ref="slideVerifyRef" :style="{ flex: '1' }" @success="verifyPassed = true" @fail="verifyPassed = false" />
          </view>
          <text class="demo-tag">验证通过：{{ verifyPassed }}</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-signature" title="Signature 签名" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">画布可绘制，笔迹跟手</text>
          <view class="demo-row">
            <wd-signature :style="{ flex: '1' }" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-img-cropper" title="ImgCropper 图片裁剪" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">基础裁剪（横图，aspectRatio="1:1"，可拖动 / 双指缩放 / 旋转）</text>
          <view class="demo-row">
            <wd-button type="primary" size="small" @tap="cropperVisible = true">打开裁剪</wd-button>
            <text class="demo-tag">{{ cropperResult || '未裁剪' }}</text>
          </view>
        </view>
      </view>
      <wd-img-cropper
        v-model="cropperVisible"
        :img-src="demoCropImage"
        aspect-ratio="1:1"
        @confirm="onCropperConfirm"
      />
      </DemoSection>

      <DemoSection name="wd-upload" title="Upload 上传" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">选图 / 进度 / 删除（limit=3）</text>
          <text class="demo-tag">宿主选图能力：{{ uploadHostReady ? '已接入' : '未接入（需带 WotMediaPicker 模块的宿主）' }}</text>
          <view class="demo-row">
            <!-- 视觉卡片不含 input；一次 tap 由 Upload 选择/校验并调用宿主
                 chooseMedia。缺少能力会提示；uploadMethod 仅模拟网络上传。 -->
            <wd-upload
              v-model:file-list="uploadFiles"
              :limit="3"
              action=""
              :auto-upload="true"
              :upload-method="demoUploadMethod"
              @chooseerror="onUploadChooseError"
            >
              <UploadEvokeButton :count="uploadFiles.length" :limit="3" />
            </wd-upload>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-calendar" title="Calendar 日历" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-button size="small" @tap="calendarVisible = true">打开日历</wd-button>
            <text class="demo-tag">calendar: {{ calendarValue ? new Date(calendarValue).toLocaleDateString() : '未选择' }}</text>
          </view>
        </view>
      </view>
      <wd-calendar
        v-model="calendarValue"
        v-model:visible="calendarVisible"
        type="date"
        title="日历"
        @confirm="(e: any) => console.log('[demo] calendar confirm', e)"
      />
      </DemoSection>

      <DemoSection name="wd-calendar-view" title="CalendarView 日历视图" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">内嵌视图（type="date"，无弹层）</text>
          <wd-calendar-view v-model="calendarViewValue" :style="{ height: '400px' }" />
          <view class="demo-row">
            <text class="demo-tag">选中：{{ calendarViewValue ? new Date(calendarViewValue).toLocaleDateString() : '未选择' }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <!-- ============ 选择器 ============ -->
      <DemoSection name="wd-picker" title="Picker 选择器" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-button type="primary" size="small" @tap="pickerVisible = true">单列选择</wd-button>
            <text class="demo-tag">picker: {{ pickerValue.join('/') }}</text>
          </view>
        </view>
      </view>
      <wd-picker
        v-model="pickerValue"
        v-model:visible="pickerVisible"
        :columns="pickerColumns"
        title="选择器"
        @confirm="(e: any) => console.log('[demo] picker confirm', e)"
      />
      </DemoSection>

      <DemoSection name="wd-picker-view" title="PickerView 选择器视图" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">内嵌视图（无弹层，拖动跟手）</text>
          <wd-picker-view v-model="pickerViewValue" :columns="pickerColumns" />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-datetime-picker" title="DatetimePicker 日期时间" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-button size="small" @tap="datetimeVisible = true">日期时间</wd-button>
            <text class="demo-tag">当前：{{ new Date(datetimeValue).toLocaleString() }}</text>
          </view>
        </view>
      </view>
      <wd-datetime-picker
        v-model="datetimeValue"
        v-model:visible="datetimeVisible"
        type="datetime"
        title="日期时间"
        @confirm="(e: any) => console.log('[demo] datetime confirm', e)"
      />
      </DemoSection>

      <DemoSection name="wd-datetime-picker-view" title="DatetimePickerView 视图" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">内嵌视图（type="datetime"，无弹层）</text>
          <view :style="{ height: '280px' }">
            <wd-datetime-picker-view v-model="datetimePickerViewValue" />
          </view>
          <view class="demo-row">
            <text class="demo-tag">{{ new Date(datetimePickerViewValue).toLocaleString() }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-select-picker" title="SelectPicker 下拉选择" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">多选弹层（type="checkbox"，v-model:visible）</text>
          <view class="demo-row">
            <wd-button type="primary" size="small" @tap="selectPickerVisible = true">选择分类</wd-button>
            <text class="demo-tag">已选：{{ selectPickerValue.join('、') || '无' }}</text>
          </view>
        </view>
      </view>
      <wd-select-picker
        v-model="selectPickerValue"
        v-model:visible="selectPickerVisible"
        :columns="selectPickerColumns"
        title="选择分类"
        @confirm="(e: any) => console.log('[demo] select-picker confirm', e)"
      />
      </DemoSection>

      <DemoSection name="wd-cascader" title="Cascader 级联选择" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">弹层形态（v-model:visible，三级选项）</text>
          <view class="demo-row">
            <wd-button type="primary" size="small" @tap="cascaderVisible = true">选择地区</wd-button>
            <text class="demo-tag">当前：{{ cascaderLabel }}</text>
          </view>
        </view>
      </view>
      <wd-cascader
        v-model="cascaderValue"
        v-model:visible="cascaderVisible"
        :options="cascaderOptions"
        title="选择地区"
        @confirm="onCascaderConfirm"
      />
      </DemoSection>

      <DemoSection name="wd-drop-menu" title="DropMenu 下拉菜单" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-drop-menu>
              <wd-drop-menu-item
                v-model="dropSortValue"
                title="排序方式"
                :options="dropSortOptions"
                @change="onSortChange"
              />
              <wd-drop-menu-item
                v-model="dropPriceValue"
                title="价格区间"
                :options="dropPriceOptions"
                @change="onPriceChange"
              />
            </wd-drop-menu>
          </view>
          <view class="demo-row">
            <text class="demo-tag">排序：{{ dropSortLabel || '未选择' }}</text>
            <text class="demo-tag">价格：{{ dropPriceLabel || '未选择' }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-drop-menu-item" title="DropMenuItem 下拉菜单项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-drop-menu>
              <wd-drop-menu-item
                v-model="dropCustomValue"
                title="自定义字段"
                :options="dropCustomOptions"
                value-key="id"
                label-key="name"
                @change="onCustomChange"
              />
              <wd-drop-menu-item v-model="dropDisabledValue" title="禁用项" :options="dropSortOptions" disabled />
            </wd-drop-menu>
          </view>
          <view class="demo-row">
            <text class="demo-tag">valueKey/labelKey：id / name</text>
            <text class="demo-tag">已选：{{ dropCustomLabel || '未选择' }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-sort-button" title="SortButton 排序按钮" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-sort-button v-model="sortValue" title="价格" @change="(e: any) => console.log('[demo] sort change', e)" />
            <text class="demo-tag">当前状态：{{ sortValue }}</text>
          </view>
          <text class="demo-panel__label">allow-reset 可重置 / desc-first 降序优先 / line 下划线</text>
          <view class="demo-row">
            <wd-sort-button v-model="sortResetValue" title="可重置" allow-reset />
            <wd-sort-button v-model="sortDescValue" title="降序优先" desc-first />
            <wd-sort-button v-model="sortLineValue" title="带下划线" line />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-pagination" title="Pagination 分页器" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-pagination v-model="pageValue" :total-page="5" />
            <text class="demo-tag">当前第 {{ pageValue }} 页</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tabs" title="Tabs 选项卡" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">标签可横向滚动；下划线跟随当前项</text>
          <wd-tabs v-model="tabValue">
            <wd-tab title="标签一"><text class="demo-panel__label">标签一内容</text></wd-tab>
            <wd-tab title="标签二"><text class="demo-panel__label">标签二内容</text></wd-tab>
          </wd-tabs>
          <view class="demo-row">
            <text class="demo-tag">当前：{{ tabValue }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tab" title="Tab 选项卡面板" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">面板内容 / 禁用项 / 懒加载</text>
          <wd-tabs v-model="tabPanelValue">
            <wd-tab title="标签一"><text class="demo-panel__label">标签一内容</text></wd-tab>
            <wd-tab title="标签二">
              <wd-cell title="面板内单元格" value="内容" is-link />
            </wd-tab>
            <wd-tab title="禁用" disabled />
          </wd-tabs>
          <view class="demo-row">
            <text class="demo-tag">当前：{{ tabPanelValue }}（面板按需渲染）</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <!-- ============ 展示 ============ -->
      <DemoSection name="wd-avatar" title="Avatar 头像" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">文字 / 图片 / 图标 / 尺寸 / 形状</text>
          <view class="demo-row">
            <wd-avatar size="36" text="A" />
            <wd-avatar size="36" text="B" bg-color="#755FFE" color="#FFFFFF" />
            <wd-avatar size="36" :src="demoImage" />
            <wd-avatar size="36" icon="user" />
            <wd-avatar size="48" text="方" shape="square" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-avatar-group" title="AvatarGroup 头像组" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">层叠叠加（max-count=3 折叠，cascading 默认 left-up，超出收进折叠头像）</text>
          <view class="demo-row">
            <wd-avatar-group :max-count="3" :size="40" collapse-avatar="+5">
              <wd-avatar v-for="name in ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']" :key="name" :size="40" :text="name" bg-color="#755FFE" />
            </wd-avatar-group>
          </view>
          <text class="demo-panel__label">方形层叠（shape="square" 统一形状）</text>
          <view class="demo-row">
            <wd-avatar-group shape="square" :size="40">
              <wd-avatar :size="40" :src="demoImage" />
              <wd-avatar :size="40" :src="demoImage" />
              <wd-avatar :size="40" :src="demoImage" />
            </wd-avatar-group>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-badge" title="Badge 徽标" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">数字 / 上限 / 圆点 / showZero</text>
          <view class="demo-row">
            <wd-badge :value="8"><wd-avatar size="36" text="A" /></wd-badge>
            <wd-badge :value="200" :max="99"><wd-avatar size="36" text="B" /></wd-badge>
            <wd-badge is-dot><wd-avatar size="36" text="C" /></wd-badge>
            <wd-badge :value="0" show-zero><wd-avatar size="36" text="D" /></wd-badge>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tag" title="Tag 标签" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">类型 / 变体 / 圆角 / 可关闭</text>
          <view class="demo-row">
            <wd-tag type="primary">主标签</wd-tag>
            <wd-tag type="success" variant="plain">朴素</wd-tag>
            <wd-tag type="danger" round closable>可关</wd-tag>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-progress" title="Progress 进度条" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-progress :percentage="progressValue" :style="{ flex: '1' }" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-circle" title="Circle 环形进度" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">SVG 方案（圆环 + 百分比文字）</text>
          <view class="demo-row">
            <wd-circle :model-value="65" :size="80" text="65%" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-count-down" title="CountDown 倒计时" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-count-down :time="60000" format="mm:ss" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-count-to" title="CountTo 数字滚动" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">type 主题 / prefix + suffix / decimals</text>
          <view class="demo-row">
            <wd-count-to :key="countToKey" type="primary" :start-val="0" :end-val="2024" :duration="2000" prefix="¥" @finish="onCountToFinish" />
            <wd-count-to type="success" :start-val="0" :end-val="99.99" :decimals="2" :duration="2000" suffix="%" />
            <wd-count-to type="error" :start-val="0" :end-val="666" :duration="2000" />
          </view>
          <text class="demo-panel__label">separator 千分位 / color / autoStart 手动开始</text>
          <view class="demo-row">
            <wd-count-to :start-val="0" :end-val="1234567" :duration="3000" color="#755FFE" />
            <wd-count-to :auto-start="false" :start-val="0" :end-val="8888" :duration="1500" separator="," />
          </view>
          <view class="demo-row">
            <wd-button size="small" @tap="replayCountTo">重新播放</wd-button>
            <text class="demo-tag">finish 已触发：{{ countToDone }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-skeleton" title="Skeleton 骨架屏" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">animation 动画类型</text>
          <view class="demo-row" :style="{ 'align-items': 'flex-start' }">
            <wd-skeleton animation="gradient" :style="{ flex: '1' }" />
            <wd-skeleton animation="flashing" :style="{ flex: '1' }" />
            <wd-skeleton animation="pulse" :style="{ flex: '1' }" />
            <wd-skeleton animation="none" :style="{ flex: '1' }" />
          </view>
          <text class="demo-panel__label">rowCol 行列配置 / round</text>
          <wd-skeleton :row-col="skeletonRowCol" animation="flashing" round />
          <text class="demo-panel__label">loading 控制真实内容</text>
          <wd-skeleton :loading="skeletonLoading" :row-col="[2]">
            <text class="demo-tag">内容加载完成</text>
          </wd-skeleton>
          <view class="demo-row">
            <wd-button size="small" @tap="skeletonLoading = !skeletonLoading">切换 loading</wd-button>
            <text class="demo-tag">loading: {{ skeletonLoading }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-empty" title="Empty 空状态" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">基础用法</text>
          <wd-empty tip="暂无数据" />
          <text class="demo-panel__label">icon / iconSize 自定义</text>
          <view class="demo-row" :style="{ 'align-items': 'flex-start' }">
            <wd-empty icon="delete" :icon-size="56" tip="购物车是空的" :style="{ flex: '1' }" />
            <wd-empty icon="setting" :icon-size="56" tip="没有搜索结果" :style="{ flex: '1' }" />
          </view>
          <text class="demo-panel__label">底部插槽</text>
          <wd-empty tip="还没有订单" icon="picture" :icon-size="56">
            <template #bottom>
              <wd-button size="small" type="primary">去下单</wd-button>
            </template>
          </wd-empty>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-loadmore" title="Loadmore 加载更多" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-button size="small" @tap="cycleLoadmoreState">切换状态</wd-button>
            <text class="demo-tag">state: {{ loadmoreState }}</text>
          </view>
          <wd-loadmore :state="loadmoreState" loading-text="努力加载中..." finished-text="没有更多了" error-text="加载失败，点击重试" @reload="() => console.log('[demo] loadmore reload')" />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-notice-bar" title="NoticeBar 通知栏" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">横向滚动 + 左图标</text>
          <wd-notice-bar text="这是一条通知栏提示" prefix="notification" />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-divider" title="Divider 分割线" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">位置 / 虚线</text>
          <wd-divider>分割线</wd-divider>
          <wd-divider content-position="left">左对齐</wd-divider>
          <wd-divider dashed />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-text" title="Text 文本" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">语义色 / 粗体</text>
          <view class="demo-row">
            <wd-text text="主文本" />
            <wd-text text="品牌色" type="primary" />
            <wd-text text="成功" type="success" />
            <wd-text text="危险" type="error" />
            <wd-text text="粗体" bold />
          </view>
          <text class="demo-panel__label">mode：price 千分位 / phone 脱敏 / date 格式化</text>
          <view class="demo-row">
            <wd-text mode="price" text="1234567.89" />
            <wd-text mode="phone" format text="22644212509" />
            <wd-text mode="date" text="1735689600000" />
          </view>
          <text class="demo-panel__label">lines 行数省略</text>
          <wd-text text="这是一段用于验证行数省略的长文本，需要在容器宽度受限时于第二行末尾显示省略号。" :lines="2" />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-gap" title="Gap 间距" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">垂直 / 水平间距与传入值一致</text>
          <wd-gap height="12" bg-color="#F7F8FA" />
          <text class="demo-tag">height=12</text>
          <wd-gap height="24" bg-color="#F7F8FA" />
          <text class="demo-tag">height=24</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-card" title="Card 卡片" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <wd-card title="卡片标题">卡片内容</wd-card>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-watermark" title="Watermark 水印" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">文字水印（content，固定高度容器）</text>
          <view :style="{ height: '180px', 'border-radius': '12px', overflow: 'hidden' }">
            <!-- opacity 不传：默认走 --wot-watermark-opacity（0.6）。此前显式传
                0.15，灰字叠白底在真机上几乎不可见，被误判为「水印不渲染」 -->
          <wd-watermark content="wot-lynx-ui" :font-size="14" :full-screen="false" :style="{ height: '100%' }">
              <view :style="{ padding: '12px' }">
                <text class="demo-panel__label">被水印覆盖的内容区域</text>
              </view>
            </wd-watermark>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-table" title="Table 表格" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">列是 wd-table-column 子组件（无 columns prop，传了会被当作透传属性静默忽略、整表只剩序号列）</text>
          <!-- 列宽使用容器比例，不能只把外框设为 100% 后仍写死像素列宽。 -->
          <wd-table :data="tableData" :custom-style="{ 'margin-bottom': '8px' }">
            <wd-table-column prop="name" label="姓名" width="35%" />
            <wd-table-column prop="age" label="年龄" width="30%" />
            <wd-table-column prop="city" label="城市" width="35%" />
          </wd-table>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-table-column" title="TableColumn 表格列" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">作用域插槽自定义列（status 渲染为标签）</text>
          <!-- 自定义单元格：在具体列上写 #value 作用域插槽（row 为该行数据）；
               wd-table 的默认插槽用于摆放列组件，不是带 row/column 参数的作用域插槽 -->
          <wd-table :data="tableColData">
            <wd-table-column prop="name" label="姓名" width="30%" />
            <wd-table-column prop="status" label="状态" width="40%">
              <template #value="{ row }">
                <text class="demo-tag">{{ row.status }}</text>
              </template>
            </wd-table-column>
            <wd-table-column prop="score" label="得分" width="30%" />
          </wd-table>
          <view class="demo-row">
            <text class="demo-tag">插槽参数：row / index</text>
            <text class="demo-tag">TableColumn：prop / label / width</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-qr-code" title="QRCode 二维码" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">SVG 方案（完整可扫，无缺块）</text>
          <view class="demo-row">
            <wd-qr-code :text="qrText" :size="120" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-bar-code" title="BarCode 条形码" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">SVG 方案（条码清晰，下方文字可读）</text>
          <view class="demo-row">
            <wd-bar-code :text="barText" :width="160" :height="60" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-image-preview" title="ImagePreview 图片预览" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">命令式 API：ref.open({ images, startPosition })</text>
          <view class="demo-row">
            <wd-button size="small" @tap="showImagePreview">预览图片</wd-button>
            <text class="demo-tag">共 {{ previewImages.length }} 张</text>
          </view>
          <view class="demo-row">
            <wd-img :src="demoImage" width="64" height="64" mode="aspectFill" round />
          </view>
        </view>
      </view>
      <wd-image-preview ref="imagePreviewRef" selector="demo-image-preview" />
      </DemoSection>

      <DemoSection name="wd-video-preview" title="VideoPreview 视频预览" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">命令式 API：ref.open({ url, poster, title })</text>
          <view class="demo-row">
            <wd-button size="small" @tap="showVideoPreview">播放视频</wd-button>
            <text class="demo-tag">closePosition: right-top</text>
          </view>
          <text class="demo-panel__label">原生视频需要 Lynx 4.1+ 或已接入兼容 video 的宿主；4.0 仅提示不支持，不能播放。</text>
          <text class="demo-panel__label">点击播放后应看到视频首帧；再次点击可暂停，关闭后应停止声音。失败会显示原因，可点击重试。</text>
        </view>
      </view>
      <wd-video-preview ref="videoPreviewRef" selector="demo-video-preview" close-position="right-top" />
      </DemoSection>

      <DemoSection name="wd-curtain" title="Curtain 幕帘" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">横幅幕布广告（src + width + closePosition + to）</text>
          <view class="demo-row">
            <wd-button size="small" @tap="curtainVisible = true">打开幕帘</wd-button>
            <text class="demo-tag">closePosition: bottom</text>
          </view>
        </view>
      </view>
      <wd-curtain
        v-model="curtainVisible"
        :src="demoImage"
        :width="260"
        close-position="bottom"
        to="/pages/demo/index"
      />
      </DemoSection>

      <!-- ============ 布局与导航 ============ -->
      <DemoSection name="wd-row" title="Row 行布局" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">gutter 列间距</text>
          <wd-row :gutter="12" :style="{ 'margin-bottom': '8px' }">
            <wd-col v-for="n in 3" :key="n" :span="8" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">span 8</text></wd-col>
          </wd-row>
          <text class="demo-panel__label">justify 水平排列</text>
          <wd-row justify="space-between" :style="{ 'margin-bottom': '8px' }">
            <wd-col :span="6" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">span 6</text></wd-col>
            <wd-col :span="6" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">span 6</text></wd-col>
          </wd-row>
          <wd-row justify="center">
            <wd-col :span="8" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">居中</text></wd-col>
          </wd-row>
          <text class="demo-panel__label">align 垂直对齐</text>
          <wd-row align="bottom" :style="{ height: '64px', background: 'var(--wot-filled-bottom)' }">
            <wd-col :span="12" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">底部对齐</text></wd-col>
            <wd-col :span="12" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">align="bottom"</text></wd-col>
          </wd-row>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-col" title="Col 列布局" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">span 占据数（24 制）</text>
          <wd-row :style="{ 'margin-bottom': '8px' }">
            <wd-col :span="24" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">span 24</text></wd-col>
          </wd-row>
          <wd-row :style="{ 'margin-bottom': '8px' }">
            <wd-col :span="12" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">span 12</text></wd-col>
            <wd-col :span="12" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">span 12</text></wd-col>
          </wd-row>
          <text class="demo-panel__label">offset 左侧偏移</text>
          <wd-row :style="{ 'margin-bottom': '8px' }">
            <wd-col :span="6" :offset="6" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">offset 6</text></wd-col>
            <wd-col :span="6" :offset="6" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">offset 6</text></wd-col>
          </wd-row>
          <wd-row>
            <wd-col :span="4" :offset="4" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">4</text></wd-col>
            <wd-col :span="4" :offset="8" :style="{ background: 'var(--wot-primary-1)', padding: '8px', 'border-radius': '6px' }"><text class="demo-tag">4</text></wd-col>
          </wd-row>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-grid" title="Grid 宫格" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">按 column 均分（3 列）</text>
          <wd-grid :column="3">
            <wd-grid-item icon="picture" text="图片" />
            <wd-grid-item icon="film" text="视频" />
            <wd-grid-item icon="file" text="文件" />
          </wd-grid>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-grid-item" title="GridItem 宫格子项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">图标 + 文字 / 角标 / 圆点 / 省略</text>
          <wd-grid :column="3">
            <wd-grid-item icon="picture" text="图片" />
            <wd-grid-item icon="film" text="视频" :value="8" />
            <wd-grid-item icon="file" text="文件" is-dot />
            <wd-grid-item icon="delete" text="超长文字省略测试文本" ellipsis />
          </wd-grid>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-sidebar" title="Sidebar 侧边导航" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">选中项左侧竖条与高亮背景</text>
          <view class="demo-row" :style="{ height: '120px' }">
            <wd-sidebar v-model="sidebarValue" :style="{ height: '100%' }">
              <wd-sidebar-item label="选项一" value="a" />
              <wd-sidebar-item label="选项二" value="b" />
            </wd-sidebar>
            <view :style="{ flex: '1', padding: '12px' }">
              <text class="demo-panel__label">当前：{{ sidebarValue }}</text>
            </view>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-sidebar-item" title="SidebarItem 侧边导航项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">角标 / 红点 / 禁用</text>
          <view class="demo-row" :style="{ height: '180px' }">
            <wd-sidebar v-model="sidebarItemValue" :style="{ height: '100%' }">
              <wd-sidebar-item label="选项一" value="a" />
              <wd-sidebar-item label="选项二" value="b" badge="8" />
              <wd-sidebar-item label="红点" value="c" is-dot />
              <wd-sidebar-item label="禁用" value="d" disabled />
            </wd-sidebar>
            <view :style="{ flex: '1', padding: '12px' }">
              <text class="demo-panel__label">当前：{{ sidebarItemValue }}</text>
            </view>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-steps" title="Steps 步骤条" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">连接线贯通；三态颜色</text>
          <wd-steps :active="1">
            <wd-step title="步骤一" />
            <wd-step title="步骤二" />
            <wd-step title="步骤三" />
          </wd-steps>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-step" title="Step 步骤条子项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">序号圆 / 标题 / 描述（description 在标题下方）</text>
          <wd-steps :active="1">
            <wd-step title="步骤一" description="这是步骤一的描述信息" />
            <wd-step title="步骤二" description="这是步骤二的描述信息" />
            <wd-step title="步骤三" description="这是步骤三的描述信息" />
          </wd-steps>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-navbar" title="Navbar 导航栏" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">标题 + 左侧箭头 + 下边框</text>
          <wd-navbar title="标题" left-arrow bordered @click-left="() => console.log('[demo] navbar 左侧')" @click-right="() => console.log('[demo] navbar 右侧')" />
          <text class="demo-panel__label">左侧文字 + 右侧文字</text>
          <wd-navbar title="标题" left-text="返回" right-text="设置" @click-left="() => console.log('[demo] navbar 左侧')" @click-right="() => console.log('[demo] navbar 右侧')" />
          <text class="demo-panel__label">胶囊按钮（capsule 插槽）</text>
          <wd-navbar title="标题">
            <template #capsule>
              <wd-navbar-capsule @back="() => console.log('[demo] navbar 胶囊返回')" @home="() => console.log('[demo] navbar 胶囊首页')" />
            </template>
          </wd-navbar>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-navbar-capsule" title="NavbarCapsule 导航胶囊" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">返回 + 首页 / 仅返回（show-home=false + border）</text>
          <view class="demo-row">
            <wd-navbar-capsule @back="() => console.log('[demo] capsule 返回')" @home="() => console.log('[demo] capsule 首页')" />
            <wd-navbar-capsule :show-home="false" border @back="() => console.log('[demo] capsule 返回')" />
          </view>
          <text class="demo-panel__label">自定义颜色（bg-color / color）</text>
          <view class="demo-row">
            <wd-navbar-capsule bg-color="#755FFE" color="#FFFFFF" />
            <wd-navbar-capsule :show-back="false" bg-color="#9A89FF" color="#2D273D" />
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tabbar" title="Tabbar 标签栏" v-slot="{ title, all }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">{{ all ? '压力模式：内嵌标签栏' : '固定底部，预留占位与底部安全区' }}</text>
          <wd-tabbar v-model="tabbarValue" :fixed="!all" placeholder safe-area-inset-bottom bordered @change="(e: any) => console.log('[demo] tabbar change', e)">
            <wd-tabbar-item title="首页" icon="home" />
            <wd-tabbar-item title="消息" icon="comment" />
            <wd-tabbar-item title="我的" icon="user" />
          </wd-tabbar>
          <text class="demo-panel__label">圆角形状（shape="round"）+ 自定义激活色</text>
          <wd-tabbar v-model="tabbarRoundValue" shape="round" active-color="#755FFE" :style="{ 'margin-top': '8px' }">
            <wd-tabbar-item title="首页" icon="home" active-icon="home-filling" />
            <wd-tabbar-item title="消息" icon="comment" />
            <wd-tabbar-item title="我的" icon="user" />
          </wd-tabbar>
          <view class="demo-row">
            <text class="demo-tag">当前：{{ tabbarValue }} / {{ tabbarRoundValue }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tabbar-item" title="TabbarItem 标签栏项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">icon / active-icon / value 徽标 / is-dot 圆点 / max 上限</text>
          <wd-tabbar v-model="tabbarItemValue">
            <wd-tabbar-item title="首页" icon="home" active-icon="home-filling" />
            <wd-tabbar-item title="相机" icon="camera" />
            <wd-tabbar-item title="消息" icon="comment" :value="8" />
            <wd-tabbar-item title="通知" icon="notification" is-dot />
            <wd-tabbar-item title="我的" icon="user" :name="99" :value="150" :max="99" />
          </wd-tabbar>
          <view class="demo-row">
            <text class="demo-tag">当前选中：{{ tabbarItemValue }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-index-bar" title="IndexBar 索引栏" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">城市列表（外层容器固定 300px，触摸右侧索引条跳转，sticky 吸顶）</text>
          <view :style="{ height: '300px' }">
            <wd-index-bar sticky>
              <wd-index-anchor v-for="group in indexBarData" :key="group.index" :index="group.index">
                <text class="demo-panel__label" :style="{ margin: '0' }">{{ group.index }}</text>
                <view v-for="city in group.cities" :key="city" :style="{ padding: '6px 0' }">
                  <text class="demo-tag">{{ city }}</text>
                </view>
              </wd-index-anchor>
            </wd-index-bar>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-index-anchor" title="IndexAnchor 索引锚点" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">index 必填；无插槽内容时回退显示索引字符</text>
          <view :style="{ height: '300px' }">
            <wd-index-bar>
              <wd-index-anchor index="A" />
              <wd-index-anchor index="B">
                <view class="demo-row">
                  <text class="demo-tag">北京</text>
                  <text class="demo-tag">蚌埠</text>
                </view>
              </wd-index-anchor>
            </wd-index-bar>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-sticky" title="Sticky 粘性布局" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">滚动容器内吸顶（zIndex / offsetTop）</text>
          <scroll-view scroll-orientation="vertical" :style="{ height: '200px', overflow: 'hidden' }">
            <view :style="{ padding: '12px' }">
              <view :style="{ height: '32px', 'background-color': 'var(--wot-filled-bottom)' }" />
              <wd-sticky :offset-top="0" :z-index="10">
                <view class="demo-sticky-label">
                  <text class="demo-sticky-label__text">吸顶标题 A（offsetTop 0）</text>
                </view>
              </wd-sticky>
              <view :style="{ height: '260px', 'background-color': 'var(--wot-filled-bottom)', padding: '12px' }"><text class="demo-tag">滚动内容区</text></view>
              <wd-sticky :offset-top="12" :z-index="9">
                <view class="demo-sticky-label demo-sticky-label--warning">
                  <text class="demo-sticky-label__text">吸顶标题 B（offsetTop 12）</text>
                </view>
              </wd-sticky>
              <view :style="{ height: '260px', 'background-color': 'var(--wot-filled-bottom)', padding: '12px' }"><text class="demo-tag">更多内容</text></view>
            </view>
          </scroll-view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-sticky-box" title="StickyBox 粘性容器" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">offsetTop 偏移（在 180px 滚动视口内验收）</text>
          <scroll-view scroll-orientation="vertical" :style="{ height: '180px', overflow: 'hidden' }">
            <wd-sticky-box>
              <view :style="{ padding: '12px' }">
                <wd-sticky :offset-top="0" :z-index="10">
                  <view class="demo-sticky-label">
                    <text class="demo-sticky-label__text">offsetTop 0</text>
                  </view>
                </wd-sticky>
                <view :style="{ height: '24px' }" />
                <view :style="{ height: '220px', 'background-color': 'var(--wot-filled-bottom)', padding: '12px' }"><text class="demo-tag">容器内滚动内容</text></view>
                <wd-sticky :offset-top="8">
                  <view class="demo-sticky-label demo-sticky-label--warning">
                    <text class="demo-sticky-label__text">offsetTop 8</text>
                  </view>
                </wd-sticky>
                <view :style="{ height: '220px', 'background-color': 'var(--wot-filled-bottom)', padding: '12px' }"><text class="demo-tag">继续滚动</text></view>
              </view>
            </wd-sticky-box>
          </scroll-view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-fab" title="Fab 悬浮按钮" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <view class="demo-row">
            <wd-button size="small" @tap="fabDemoVisible = !fabDemoVisible">{{ fabDemoVisible ? '隐藏悬浮按钮' : '显示悬浮按钮' }}</wd-button>
            <wd-button size="small" :disabled="!fabDemoVisible" @tap="fabActive = true">展开</wd-button>
            <wd-button size="small" :disabled="!fabDemoVisible" @tap="fabActive = false">收起</wd-button>
            <text class="demo-tag">active: {{ fabActive }}</text>
          </view>
          <text class="demo-panel__label">右下角按钮可拖动，松手后吸附边缘；左上角按钮向下展开</text>
          <!-- 悬浮按钮是 position: fixed，会固定悬浮在整页之上；演示页默认不挂载，
               避免它压住其它章节的内容（需要时点「显示悬浮按钮」） -->
          <text class="demo-panel__label">当前：{{ fabDemoVisible ? '已显示（页面右下 / 左上各一枚）' : '未显示' }}</text>
        </view>
        <!-- 定位容器：层级要**低于弹层**（wd-popup / wd-action-sheet 的 z-index 10），
             否则悬浮按钮会压在级联选择器、日期选择器等弹层上面（真机 2026-11-08 反馈）；
             但不能为 0，否则会被后续章节的内容条压住。 -->
        <view v-if="fabDemoVisible" :style="{ position: 'relative', 'z-index': '1', overflow: 'visible' }">
          <wd-fab v-model:active="fabActive" draggable>
            <wd-button size="small" @tap="() => console.log('[demo] fab 菜单一')">菜单一</wd-button>
            <wd-button size="small" @tap="() => console.log('[demo] fab 菜单二')">菜单二</wd-button>
          </wd-fab>
          <wd-fab v-model:active="fabActiveLeft" position="left-top" direction="bottom" type="warning" inactive-icon="edit">
            <wd-button size="small" type="warning" @tap="() => console.log('[demo] fab 左上菜单')">编辑</wd-button>
          </wd-fab>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-backtop" title="Backtop 回到顶部" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">scroll-view 滚动超过 top 阈值显示</text>
          <scroll-view scroll-orientation="vertical" :style="{ height: '220px' }" :scroll-top="backtopScrollCmd" @scroll="onBacktopScroll">
            <view :style="{ padding: '12px' }">
              <wd-backtop :scroll-top="backtopScrollPos" :top="60" text="顶部" shape="square" :bottom="24" :right="24" @tap="onBacktopTap" />
              <text class="demo-panel__label">scrollTop: {{ backtopScrollPos }}（阈值 60）</text>
              <view v-for="item in 12" :key="item" :style="{ padding: '10px 0' }">
                <text class="demo-tag">滚动内容 {{ item }}</text>
              </view>
            </view>
          </scroll-view>
          <view class="demo-row">
            <text class="demo-tag">shape="square"</text>
            <text class="demo-tag">text="顶部" / bottom / right 可配</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-swiper" title="Swiper 轮播图" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">自动轮播 / 左右滑动 / 指示点</text>
          <wd-swiper :list="swiperList2" :style="{ 'margin-top': '8px' }" />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-swiper-nav" title="SwiperNav 轮播导航" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">dots / dots-bar / fraction：点击左右按钮切换当前项</text>
          <view
            v-for="navType in swiperNavTypes"
            :key="navType"
            class="demo-swiper-nav-preview"
            :style="{ position: 'relative', width: '100%', height: '88px', 'margin-top': '8px', 'z-index': 0, 'background-color': 'var(--wot-primary-solid)', 'border-radius': '8px', display: 'flex', 'flex-direction': 'column', 'align-items': 'center', 'justify-content': 'center' }"
          >
            <text :style="{ color: 'var(--wot-text-white)', 'font-size': '14px' }">{{ navType }} · 第 {{ swiperNavIndex + 1 }} 项</text>
            <wd-swiper-nav :type="navType" :current="swiperNavIndex" :total="swiperNavTotal" show-controls @change="onSwiperNavChange" />
          </view>
          <view class="demo-row">
            <text class="demo-tag demo-swiper-nav-value">当前：{{ swiperNavIndex + 1 }}/{{ swiperNavTotal }}</text>
            <text class="demo-tag demo-swiper-nav-event">事件：{{ swiperNavEvent }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-collapse" title="Collapse 折叠面板" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">展开 / 收起动画</text>
          <wd-collapse v-model="collapseActive" :style="{ 'margin-top': '8px' }">
            <wd-collapse-item name="1" title="折叠面板一">内容一</wd-collapse-item>
            <wd-collapse-item name="2" title="折叠面板二">内容二</wd-collapse-item>
          </wd-collapse>
          <view class="demo-row">
            <text class="demo-tag">当前展开：{{ collapseActive.join('、') || '无' }}</text>
          </view>
          <text class="demo-panel__label">手风琴模式（同时最多展开一项）</text>
          <WdCollapse v-model="accordionActive" accordion>
            <WdCollapseItem name="1" title="手风琴一"><text class="demo-tag">内容一</text></WdCollapseItem>
            <WdCollapseItem name="2" title="手风琴二"><text class="demo-tag">内容二</text></WdCollapseItem>
          </WdCollapse>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-collapse-item" title="CollapseItem 折叠面板项" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">标题与箭头对齐；内容区展开后高度正确</text>
          <wd-collapse v-model="collapseItemActive" :style="{ 'margin-top': '8px' }">
            <wd-collapse-item name="1" title="面板一（默认展开）">内容一</wd-collapse-item>
            <wd-collapse-item name="2" title="面板二">内容二</wd-collapse-item>
            <wd-collapse-item name="3" title="面板三">内容三</wd-collapse-item>
          </wd-collapse>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-resize" title="Resize 尺寸监听" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">内容尺寸变化时触发 resize</text>
          <wd-resize @resize="onResize">
            <!-- 对象语法：字符串 :style 会被 vue-lynx 静默丢弃（CONVENTIONS §19），
                 高度变化必须真实生效才能触发 wd-resize -->
            <view :style="{ height: `${resizeHeight}px`, width: '100%', 'background-color': 'var(--wot-primary-1)', 'border-radius': '8px', padding: '12px', display: 'flex', 'flex-direction': 'column', 'justify-content': 'center' }">
              <text class="demo-tag">高度 {{ resizeHeight }}px · resize 触发 {{ resizeCount }} 次</text>
            </view>
          </wd-resize>
          <view class="demo-row">
            <wd-button size="small" @tap="toggleResizeHeight">切换高度</wd-button>
            <text class="demo-tag">事件参数含 width / height</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-config-provider" title="ConfigProvider 全局配置" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">themeVars 覆盖（未显式设置时继承外层主题）</text>
          <wd-config-provider :theme-vars="{ primarySolid: '#A94605', primarySolidClicked: '#813604' }">
            <view class="demo-row">
              <wd-button type="primary" size="small">themeVars 覆盖底色</wd-button>
              <text class="demo-tag">primarySolid → #A94605</text>
            </view>
          </wd-config-provider>
          <text class="demo-panel__label">暗色主题（theme="dark"）</text>
          <wd-config-provider theme="dark">
            <view class="demo-row">
              <wd-button type="primary" size="small">暗色主色按钮</wd-button>
              <wd-tag type="primary">暗色标签</wd-tag>
            </view>
          </wd-config-provider>
        </view>
      </view>
      </DemoSection>

      <!-- ============ 弹层与业务 ============ -->
      <DemoSection name="wd-dialog" title="Dialog 对话框" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">命令式 API：ref.alert / ref.confirm</text>
          <view class="demo-row">
            <WdButton size="small" @tap="showDialog('alert')">Dialog 提示</WdButton>
            <WdButton size="small" @tap="showDialog('confirm')">Dialog 确认</WdButton>
          </view>
          <text class="demo-tag">事件：{{ dialogEvent }}</text>
        </view>
      </view>
      <wd-dialog ref="dialogRef" selector="demo-dialog" />
      </DemoSection>

      <DemoSection name="wd-action-sheet" title="ActionSheet 动作面板" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">选项列表 / 取消独立成块</text>
          <view class="demo-row">
            <wd-button size="small" @tap="showDemoActionSheet">ActionSheet</wd-button>
            <text class="demo-tag">visible: {{ asVisible }}</text>
          </view>
        </view>
      </view>
      <wd-action-sheet ref="actionSheetRef" v-model="asVisible" :actions="[{ name: '选项一' }, { name: '选项二' }]" cancel-text="取消" />
      </DemoSection>

      <DemoSection name="wd-notify" title="Notify 消息通知" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">命令式 API：ref.showNotify</text>
          <view class="demo-row">
            <wd-button size="small" @tap="showDemoNotify">Notify</wd-button>
          </view>
        </view>
      </view>
      <wd-notify ref="notifyRef" selector="demo-notify" />
      </DemoSection>

      <DemoSection name="wd-toast" title="Toast 轻提示" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">命令式 API：useToast(selector)（模块级注入单例）</text>
          <view class="demo-row">
            <wd-button size="small" @tap="toast.success('保存成功')">success</wd-button>
            <wd-button size="small" @tap="toast.error('操作失败')">error</wd-button>
            <!-- loading 命令式语义为 cover + duration 0（需调用方主动 close）；遮罩会挡住
                 下方 close 按钮，演示页降级为两秒自动收起，避免把页面永久挡住 -->
            <wd-button size="small" @tap="toast.loading({ msg: '加载中', duration: 2000 })">loading</wd-button>
          </view>
          <view class="demo-row">
            <wd-button size="small" @tap="toast.warning('请注意规范')">warning</wd-button>
            <wd-button size="small" @tap="toast.info('这是一条提示')">info</wd-button>
            <wd-button size="small" @tap="toast.close()">close</wd-button>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-popover" title="Popover 气泡弹出" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">normal 模式（点击目标切换，Lynx 无 hover）</text>
          <view class="demo-row">
            <wd-popover v-model="popoverVisible" content="普通气泡内容" placement="top">
              <wd-button size="small">点我弹出</wd-button>
            </wd-popover>
          </view>
          <text class="demo-panel__label">menu 模式（content 为菜单项数组）</text>
          <view class="demo-row">
            <wd-popover mode="menu" :content="popoverMenu" placement="bottom" @menuclick="(e: any) => console.log('[demo] popover menuclick', e)">
              <wd-button size="small">菜单气泡</wd-button>
            </wd-popover>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tooltip" title="Tooltip 文字提示" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">纯文本提示（点击目标切换可见性）</text>
          <view class="demo-row">
            <wd-tooltip v-model="tooltipVisible" content="这是文字提示内容" placement="top">
              <wd-button size="small">显示提示</wd-button>
            </wd-tooltip>
            <text class="demo-tag">visible: {{ tooltipVisible }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-tour" title="Tour 新手引导" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">分步引导（steps: element / title / content）</text>
          <view class="demo-row">
            <wd-button size="small" @tap="tourVisible = true">开始引导</wd-button>
          </view>
          <view class="demo-row">
            <view id="tour-target-1" :style="{ padding: '8px 12px', 'background-color': 'var(--wot-primary-1)', 'border-radius': '8px' }">
              <text class="demo-tag">引导目标 1</text>
            </view>
            <view id="tour-target-2" :style="{ padding: '8px 12px', 'background-color': 'var(--wot-primary-1)', 'border-radius': '8px' }">
              <text class="demo-tag">引导目标 2</text>
            </view>
          </view>
        </view>
      </view>
      <wd-tour v-model="tourVisible" :steps="tourSteps" @finish="() => console.log('[demo] tour finish')" />
      </DemoSection>

      <DemoSection name="wd-floating-panel" title="FloatingPanel 浮动面板" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">拖动手柄改变高度，松手吸附到最近锚点</text>
          <view class="demo-row">
            <wd-button size="small" @tap="panelVisible = !panelVisible">{{ panelVisible ? '关闭面板' : '打开面板' }}</wd-button>
            <text class="demo-tag">height: {{ panelHeight }}px</text>
            <text class="demo-tag">anchors: 120 / 200 / 280</text>
          </view>
          <!-- 固定浮层仅在用户打开此项时挂载，避免常驻遮挡图标画廊和分页。 -->
          <view v-if="panelVisible" :style="{ 'border-width': '1px', 'border-style': 'solid', 'border-color': 'var(--wot-border-main)', 'border-radius': '12px', overflow: 'hidden' }">
            <wd-floating-panel :height="panelHeight" :anchors="[120, 200, 280]" safe-area-inset-bottom @height-change="onPanelHeightChange">
              <view :style="{ padding: '12px' }">
                <wd-button size="small" variant="text" @tap="panelVisible = false">关闭面板</wd-button>
                <text class="demo-panel__label">面板内容区（内容可滚动）</text>
                <text class="demo-panel__label">当前高度：{{ panelHeight }}</text>
              </view>
            </wd-floating-panel>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-swipe-action" title="SwipeAction 滑动操作" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-tag">{{ swipeTip }}</text>
          <wd-swipe-action v-for="(cell, index) in swipeCells" :key="index" v-model="cell.status">
            <template #left>
              <wd-button size="small" type="warning" @tap="swipeTip = cell.title + '：收藏'">收藏</wd-button>
            </template>
            <wd-cell :title="cell.title" :value="cell.status" />
            <template #right>
              <wd-button size="small" type="danger" @tap="swipeTip = cell.title + '：删除'">删除</wd-button>
            </template>
          </wd-swipe-action>
          <view class="demo-row">
            <text class="demo-tag">状态：{{ swipeCells.map((c) => c.status).join(' / ') }}</text>
          </view>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-share-sheet" title="ShareSheet 分享面板" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">选项图标与文字；点击回传对应项</text>
          <view class="demo-row">
            <wd-button size="small" @tap="shareVisible = true">打开分享面板</wd-button>
          </view>
        </view>
      </view>
      <wd-share-sheet
        v-model="shareVisible"
        :options="shareOptions"
        title="分享到"
        @select="(e: any) => console.log('[demo] share select', e)"
      />
      </DemoSection>

      <DemoSection name="wd-coupon" title="Coupon 优惠券" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">满减券 / 折扣券 / 首张选中</text>
          <!-- 注意：wd-coupon 只 emit change/exchange，没有 update:chosenCoupon，
               写 v-model:chosen-coupon 会静默无效，这里用单向 prop 展示选中态 -->
          <wd-coupon :chosen-coupon="chosenCoupon" :coupons="coupons" :show-exchange-bar="true" />
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-address-edit" title="AddressEdit 地址编辑" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">点击地区选择省市区，已编辑的内容应保留</text>
          <wd-address-edit :address-info="addressInfo" @change-area="openAddressArea" @save="addressInfo = $event" />
        </view>
      </view>
      <WdCascader
        v-model="addressAreaValue"
        v-model:visible="addressAreaVisible"
        :options="cascaderOptions"
        title="选择地区"
        @confirm="onAddressAreaConfirm"
      />
      </DemoSection>

      <DemoSection name="wd-submit-bar" title="SubmitBar 提交栏" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">示例先将 12880 分换算为元，再把两位小数的字符串传给 price</text>
          <wd-submit-bar :price="submitPrice" label="合计：" button-text="提交订单" @submit="submitCount++" />
          <text class="demo-tag">已提交 {{ submitCount }} 次</text>
        </view>
      </view>
      </DemoSection>

      <DemoSection name="wd-pull-refresh" title="PullRefresh 下拉刷新" v-slot="{ title }">
      <view class="demo-section">
        <text class="demo-section__title">{{ title }}</text>
        <view class="demo-panel">
          <text class="demo-panel__label">在框内下拉，已刷新 {{ pullRefreshCount }} 次</text>
          <view :style="{ height: '160px' }">
            <wd-pull-refresh v-model="pullRefreshing" @refresh="onPullRefresh">
              <view :style="{ padding: '12px' }">
                <text class="demo-panel__label">下拉试试：已刷新 {{ pullRefreshCount }} 次</text>
              </view>
            </wd-pull-refresh>
          </view>
        </view>
      </view>
      </DemoSection>

      <!-- 单份 Toast 宿主也服务于上传异常；其它弹层随所属项目挂载。 -->
      <wd-toast selector="demo-toast" />


  </ShowcaseLayout>
</template>

<style scoped>
/* 纵向容器：演示区块逐个堆叠，宽度撑满宿主（与原 App.vue 里直接挂在
   scroll-view 下的行为一致）。 */
.showcase {
  display: flex;
  flex-direction: column;
}

.page__header {
  padding: var(--wot-padding-extra-loose) var(--wot-padding-super-tight) var(--wot-padding-ultra-loose);
}

.page__title {
  font-size: var(--wot-n-28);
  font-weight: var(--wot-font-weight-medium);
  color: var(--wot-text-main);
}

.page__subtitle {
  font-size: var(--wot-typography-label-size-main);
  color: var(--wot-text-auxiliary);
  margin-top: var(--wot-spacing-super-tight);
}

.demo-section {
  margin-bottom: var(--wot-spacing-extra-loose);
}

.demo-section__title {
  font-size: var(--wot-typography-body-size-large);
  font-weight: var(--wot-font-weight-medium);
  line-height: var(--wot-typography-body-line-height-size-large);
  color: var(--wot-text-main);
  margin-bottom: var(--wot-spacing-tight);
}

.demo-panel {
  background: var(--wot-filled-oppo);
  border-radius: var(--wot-radius-extra-large);
  border-width: var(--wot-stroke-main);
  border-style: solid;
  border-color: var(--wot-border-main);
  padding: var(--wot-padding-loose);
}

.demo-panel__label {
  font-size: var(--wot-typography-label-size-main);
  line-height: var(--wot-typography-label-line-height-size-main);
  color: var(--wot-text-auxiliary);
  margin: var(--wot-spacing-tight) 0;
}

.demo-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--wot-spacing-tight);
  margin-bottom: var(--wot-spacing-tight);
}

.demo-row--block {
  display: block;
}

.demo-tag {
  font-size: var(--wot-typography-label-size-main);
  color: var(--wot-primary-6);
  background: var(--wot-primary-1);
  border-radius: var(--wot-radius-main);
  padding: var(--wot-padding-super-tight) var(--wot-padding-tight);
}

.demo-sticky-label {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: var(--wot-n-40);
  flex-shrink: 0;
  padding: var(--wot-padding-main);
  border-radius: var(--wot-radius-large);
  background-color: var(--wot-primary-solid);
}

.demo-sticky-label--warning {
  background-color: var(--wot-warning-solid);
}

.demo-sticky-label__text {
  color: var(--wot-text-white);
  font-size: var(--wot-typography-body-size-main);
  line-height: var(--wot-typography-body-line-height-size-main);
  text-align: center;
}

.demo-transition-box {
  background: var(--wot-primary-solid);
  border-radius: var(--wot-radius-extra-large);
  padding: var(--wot-padding-extra-loose);
}

.demo-transition-box__text {
  color: var(--wot-text-white);
  font-size: 13px;
}

/* Overlay 演示：撑满遮罩 + flex 居中（禁止对内容用 position: fixed） */
.overlay-center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.overlay-box {
  padding: 20px;
  background-color: var(--wot-filled-oppo);
  border-radius: 12px;
}
</style>
