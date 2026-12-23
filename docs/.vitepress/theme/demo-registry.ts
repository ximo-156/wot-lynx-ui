/**
 * demo-registry — 组件文档页 H5 预览的演示装载器。
 *
 * 解析优先级：
 * 1. 手工编写的高保真演示：`./demos/<slug>.vue`（slug 与文档文件名一致，
 *    如 button.md → demos/button.vue）；
 * 2. 通用兜底演示：按组件 props 推断示例值渲染真实组件。受控弹层可通过
 *    按钮反复打开，容器子组件自动套上典型
 *    父组件（tab → tabs、grid-item → grid…），使每个文档页都有可见预览。
 *
 * 新增手工演示只需在 demos/ 下新建 <slug>.vue 并默认导出一个组件，
 * 无需改动本文件（import.meta.glob 自动发现）。
 */
import { h, onMounted, ref, type Component } from 'vue'
import { previewButtonAttrs } from './lynx-dom'

// 父子配合才能演示的交互共用一份示例；同名手工演示仍优先。
const sharedDemos: Record<string, string> = {
  checkbox: 'checkbox-group',
  radio: 'radio-group',
  'index-anchor': 'index-bar',
  'navbar-capsule': 'navbar',
  'sticky-box': 'sticky'
}

const curatedDemos = import.meta.glob<{ default: Component }>('./demos/*.vue')
// ADR-023：基础件与业务域包均已迁出 ui 门面，兜底演示也要覆盖实际组件根。
const componentModules = import.meta.glob<{ default: Component }>([
  '../../../packages/primitives/src/wd-*/wd-*.vue',
  '../../../packages/ui-*/src/wd-*/wd-*.vue',
  '../../../packages/ui/src/components/wd-*/wd-*.vue'
])

export const componentLoader = (slug: string) => Object.entries(componentModules)
  .find(([file]) => file.endsWith(`/wd-${slug}/wd-${slug}.vue`))?.[1]

/** 常见文本类 props 的示例值（兜底演示用） */
const SAMPLE_TEXT: Record<string, string> = {
  text: '按钮文字',
  title: '标题',
  label: '描述信息',
  placeholder: '请输入内容',
  value: '内容',
  tip: '暂无数据',
  content: '内容',
  msg: '消息内容',
  message: '消息内容',
  name: '姓名',
  'error-text': '错误提示',
  'loading-text': '努力加载中...',
  'finished-text': '没有更多了',
  'error-message': '加载失败',
  'confirm-button-text': '确定',
  'cancel-button-text': '取消'
}

/** 内联 SVG 占位图（离线可渲染，避免外链图片 404） */
const PLACEHOLDER_IMG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#1C64FD"/><text x="320" y="172" font-size="36" fill="#fff" text-anchor="middle">预览图片</text></svg>'
  )

const PICKER_COLUMNS = ['选项一', '选项二', '选项三', '选项四']
const SELECT_COLUMNS = [
  { value: 'fruit', label: '水果' },
  { value: 'veg', label: '蔬菜' },
  { value: 'meat', label: '肉类' }
]
const CASCADER_OPTIONS = [
  {
    value: 'zj',
    text: '浙江省',
    children: [
      { value: 'hz', text: '杭州市', children: [{ value: 'xh', text: '西湖区' }] },
      { value: 'nb', text: '宁波市' }
    ]
  },
  { value: 'js', text: '江苏省', children: [{ value: 'nj', text: '南京市' }] }
]

const SAMPLE_COUPONS = [
  { id: 1, name: '满 100 减 20', value: 20, unit: 'yuan', condition: '满 100 元可用', reason: '2026.10.01 - 2026.12.31' },
  { id: 2, name: '8 折优惠', value: 8, unit: 'discount', condition: '满 200 元可用', reason: '2026.10.01 - 2026.12.31' }
]

/** 兜底演示规格：props 示例值 / 父组件包裹 / 默认插槽文本 */
interface FallbackSpec {
  trigger?: string
  /** 弹层打开前展示示例场景、交互提示或当前已确认的值。 */
  heading?: string
  hint?: string
  selection?: (value: unknown) => string
  props?: Record<string, unknown>
  /** 包裹父组件 slug（如 tab → tabs） */
  wrap?: string
  wrapProps?: Record<string, unknown>
  /** 默认插槽文本 */
  childText?: string
}

const FALLBACK_SPECS: Record<string, FallbackSpec> = {
  // ---- 弹层类 ----
  picker: {
    heading: '配送时段', trigger: '选择时段', selection: String,
    props: { columns: ['上午', '下午', '晚上'], modelValue: ['下午'], visible: true, title: '配送时段' }
  },
  'datetime-picker': {
    heading: '预约时间', trigger: '选择时间', selection: String,
    props: { visible: true, type: 'time', modelValue: '10:30', title: '预约时间', minHour: 9, maxHour: 18 }
  },
  calendar: { props: { visible: true, title: '日历' } },
  keyboard: { props: { visible: true, title: '数字键盘' } },
  overlay: { heading: '遮罩层', trigger: '显示遮罩', hint: '点击遮罩任意位置关闭。', props: { show: true } },
  curtain: {
    heading: '活动海报', trigger: '打开幕帘', hint: '点击海报或关闭图标收起。',
    props: { modelValue: true, value: false, width: 240, src: PLACEHOLDER_IMG }
  },
  'select-picker': {
    heading: '商品分类', trigger: '选择分类', selection: value => SELECT_COLUMNS.find(item => item.value === value)?.label ?? '未选择',
    props: { visible: true, columns: SELECT_COLUMNS, modelValue: 'fruit', type: 'radio', title: '商品分类' }
  },
  'share-sheet': {
    heading: '分享文章', trigger: '打开分享面板', hint: '选择分享方式，预览不会实际发送。',
    props: { modelValue: true, title: '分享至', options: [
      { icon: 'user', name: '好友' }, { icon: 'link', name: '复制链接' }
    ] }
  },
  cascader: { props: { visible: true, options: CASCADER_OPTIONS, title: '级联选择' } },
  'img-cropper': {
    heading: '裁剪头像', trigger: '打开图片裁剪', hint: '拖动图片调整位置，确认后查看裁剪结果。',
    props: { modelValue: true, imgSrc: PLACEHOLDER_IMG }
  },
  notify: {
    heading: '保存结果', trigger: '显示通知', hint: '通知常驻顶部，点击关闭图标收起。',
    props: { visible: true, duration: 0, closable: true, message: '修改已保存', type: 'success' }
  },
  'floating-panel': {
    // 组件会把 height 吸附到最近的锚点；只传 height 不传 anchors 会被吸到默认 100。
    props: { height: 280, anchors: [120, 200, 280] },
    childText: '浮动面板内容（可拖拽）'
  },
  popover: {
    heading: '订单详情', childText: '查看配送信息', hint: '点击按钮展开气泡，点击空白处收起。',
    props: { content: '预计明天下午送达', showClose: true }
  },
  tooltip: {
    heading: '安全码', childText: '在哪里查看？', hint: '点击按钮查看文字提示。',
    props: { content: '卡片背面的三位数字' }
  },
  // ---- 数据驱动类 ----
  'picker-view': { props: { columns: PICKER_COLUMNS, modelValue: ['选项一'] } },
  'calendar-view': { props: { modelValue: Date.now() } },
  'datetime-picker-view': { props: { modelValue: Date.now() } },
  'swiper-nav': {
    props: { current: 1, total: 4, showControls: true, type: 'dots' }
  },
  coupon: { props: { coupons: SAMPLE_COUPONS, chosenCoupon: 0 } },
  backtop: { props: { scrollTop: 200, top: 60, text: '顶部', shape: 'square' } },
  'count-to': { props: { startVal: 0, endVal: 2024, duration: 2000 } },
  'password-input': { props: { modelValue: '123456', length: 6 } },
  upload: { props: { fileList: [] } },
  watermark: { props: { content: 'wot-lynx-ui' } },
  loadmore: { props: { state: 'loading' } },
  'bar-code': { props: { text: '1234567890128', width: 180, height: 60 } },
  // ---- 需要插槽子节点 ----
  'swipe-action': { childText: '单元格（左右横滑）' },
  // ---- 容器子组件：套典型父组件 ----
  tab: { wrap: 'tabs', wrapProps: { modelValue: 0 }, props: { title: '标签一' }, childText: '标签一的内容' },
  'tabbar-item': {
    wrap: 'tabbar',
    wrapProps: { modelValue: 0 },
    props: { title: '首页', icon: 'home' }
  },
  'grid-item': { wrap: 'grid', wrapProps: { column: 3 }, props: { icon: 'picture', text: '图片' } },
  step: {
    wrap: 'steps',
    wrapProps: { active: 1 },
    props: { title: '步骤一', description: '填写信息' }
  },
  'collapse-item': { wrap: 'collapse', props: { name: '1', title: '折叠面板' }, childText: '折叠内容' },
  'sidebar-item': { wrap: 'sidebar', wrapProps: { modelValue: 'a' }, props: { label: '选项一', value: 'a' } },
  'drop-menu-item': {
    wrap: 'drop-menu',
    wrapProps: { modelValue: '' },
    props: { value: 'new', options: SELECT_COLUMNS }
  },
  'form-item': {
    wrap: 'form',
    wrapProps: {
      model: { name: '' },
      schema: {
        validate(model: Record<string, any>) {
          const issues: Array<{ path: string[]; message: string }> = []
          if (!model.name) issues.push({ path: ['name'], message: '请输入姓名' })
          return issues
        }
      }
    },
    props: { prop: 'name', title: '姓名', required: true },
    childText: '表单项内容'
  },
  'table-column': {
    wrap: 'table',
    // wd-table 没有 columns prop：列由 wd-table-column 子组件声明。
    // 这里只给包裹的 table 传 data，列由下面的 innerNode 提供。
    wrapProps: {
      data: [
        { name: '张三', age: 28 },
        { name: '李四', age: 34 }
      ]
    },
    props: { prop: 'name', label: '姓名' }
  }
}

/** 读组件 props 声明，合并已知文本类示例值 */
function sampleProps(Comp: Component, extra?: Record<string, unknown>): Record<string, unknown> {
  const declared = (Comp as any).props || {}
  const sample: Record<string, unknown> = { ...(extra || {}) }
  for (const key of Object.keys(declared)) {
    if (!(key in sample) && key in SAMPLE_TEXT) sample[key] = SAMPLE_TEXT[key]
  }
  return sample
}

/** 与手工演示一样，在 loadDemo 返回前加载完依赖，不让异步占位节点抢先标记 ready。 */
export async function createGenericDemo(slug: string): Promise<Component> {
  const loader = componentLoader(slug)
  if (!loader) throw new Error(`未找到组件源码：wd-${slug}`)
  const spec = FALLBACK_SPECS[slug] || {}
  const wrapLoader = spec.wrap ? componentLoader(spec.wrap) : undefined
  const [component, wrapper, button] = await Promise.all([
    loader(), wrapLoader?.(), spec.heading ? componentLoader('button')?.() : undefined
  ])
  const Comp = component.default
  const WrapComp = wrapper?.default
  const props = sampleProps(Comp, spec.props)
  const openKey = props.show === true ? 'show' : props.visible === true ? 'visible' : props.modelValue === true ? 'modelValue' : null

  return {
    name: `GenericDemo-${slug}`,
    setup() {
      const open = ref(false)
      const selection = ref(props.modelValue)
      const image = ref(String(props.imgSrc || props.src || ''))
      const feedback = ref('')
      // 部分弹层的 visible watcher 无 immediate，挂载后才可以打开。
      if (openKey && !spec.trigger) onMounted(() => (open.value = true))
      const setOpen = (value: boolean) => { open.value = value }
      const action = (label: string) => h(button!.default, {
        ...previewButtonAttrs, type: 'primary', size: 'small', 'aria-expanded': String(open.value),
        // 气泡类由组件的 target 自行响应冒泡事件。
        onTap: spec.trigger ? () => setOpen(true) : undefined
      }, { default: () => label })

      return () => {
        const merged = { ...props }
        if (openKey) {
          merged[openKey] = open.value
          if (openKey === 'show') merged.onClick = () => setOpen(false)
          else merged[`onUpdate:${openKey}`] = setOpen
        } else if (slug === 'popover' || slug === 'tooltip') {
          merged.modelValue = open.value
          merged['onUpdate:modelValue'] = setOpen
        }
        if (spec.selection) {
          merged.modelValue = selection.value
          merged['onUpdate:modelValue'] = (value: unknown) => { selection.value = value }
        }
        if (slug === 'share-sheet') merged.onSelect = ({ option }: { option: { name: string } }) => {
          feedback.value = `已选择：${option.name}`
          setOpen(false)
        }
        if (slug === 'img-cropper') merged.onConfirm = ({ tempFilePath }: { tempFilePath: string }) => {
          image.value = tempFilePath
          feedback.value = '已更新头像'
        }
        const { childText } = spec
        const innerNode = () => h(Comp, merged, childText ? {
          default: () => spec.heading ? action(childText) : h('text', childText)
        } : undefined)
        const node = WrapComp
          ? h(WrapComp, sampleProps(WrapComp, spec.wrapProps), { default: innerNode })
          : innerNode()
        if (!spec.heading) return h('view', { class: 'wd-h5-generic' }, [node])

        return h('scroll-view', { class: 'wd-h5-demo', 'scroll-orientation': 'vertical' }, [
          h('text', { class: 'wd-h5-demo__section-title' }, spec.heading),
          h('view', { class: 'wd-h5-demo__panel' }, [
            image.value && h('image', { src: image.value, alt: spec.heading, class: 'wd-h5-demo__image' }),
            h('text', { class: 'wd-h5-demo__panel-label', role: 'status' },
              spec.selection ? `当前选择：${spec.selection(selection.value)}` : feedback.value || spec.hint),
            spec.trigger ? action(spec.trigger) : node
          ]),
          spec.trigger && node
        ])
      }
    }
  }
}

/** 装载指定组件的预览演示（优先手工演示，其次通用兜底） */
export async function loadDemo(slug: string): Promise<Component> {
  const curated = curatedDemos[`./demos/${slug}.vue`] ?? curatedDemos[`./demos/${sharedDemos[slug]}.vue`]
  if (curated) return (await curated()).default
  return createGenericDemo(slug)
}
