import type { ComponentPublicInstance, ExtractPropTypes, PropType } from 'vue-lynx'
import { baseProps, makeStringProp } from '@wot-lynx/core/common/props'
import type { CheckboxDirection, CheckboxPlacement, CheckboxType } from '@wot-lynx/core/composables/useCheckboxGroup'
import { CHECKBOX_GROUP_KEY } from '@wot-lynx/core/composables/useCheckboxGroup'

// 兼容历史从 wd-checkbox/types、wd-checkbox-group/types 深度导入的用法
export { CHECKBOX_GROUP_KEY }
export type { CheckboxDirection, CheckboxPlacement, CheckboxType }

export const checkboxProps = {
  ...baseProps,
  /**
   * 单选框选中时的值
   * 默认值: false
   */
  modelValue: {
    type: [String, Number, Boolean],
    default: false
  },
  /**
   * 标识符（group 模式下作为选中值）
   */
  name: {
    type: [String, Number, Boolean],
    default: ''
  },
  /**
   * 单选框形状
   * 可选值: circle | square | button | dot
   * 默认值: 继承自 wd-checkbox-group
   */
  type: String as PropType<CheckboxType>,
  /**
   * 选中的颜色
   * 默认值: 继承自 wd-checkbox-group
   */
  checkedColor: String,
  /**
   * 未选中时的颜色
   * 默认值: 继承自 wd-checkbox-group
   */
  uncheckedColor: String,
  /**
   * 禁用
   * 默认值: 继承自 wd-checkbox-group
   */
  disabled: {
    type: [Boolean, null] as PropType<boolean | null>,
    default: null
  },
  /**
   * 是否为不确定状态（样式优先级最高）
   * 默认值: false
   */
  indeterminate: {
    type: Boolean,
    default: false
  },
  /**
   * 只读
   * 默认值: 继承自 wd-checkbox-group
   */
  readonly: {
    type: [Boolean, null] as PropType<boolean | null>,
    default: null
  },
  /**
   * 选中值，在 checkbox-group 中使用无效，需同 false-value 一块使用
   * 默认值: true
   */
  trueValue: {
    type: [String, Number, Boolean],
    default: true
  },
  /**
   * 非选中时的值，在 checkbox-group 中使用无效，需同 true-value 一块使用
   * 默认值: false
   */
  falseValue: {
    type: [String, Number, Boolean],
    default: false
  },
  /**
   * 设置大小，large 使用大号文字和图标；单项可覆盖分组
   * 可选值: large
   * 默认值: 继承自 wd-checkbox-group
   */
  size: String,
  /**
   * 标签最大宽度，支持 CSS 长度；设置后文本单行省略
   */
  maxWidth: String,
  /**
   * 文本位置
   * 可选值: left | right
   * 默认值: 继承自 wd-checkbox-group
   */
  placement: String as PropType<CheckboxPlacement>,
  /**
   * 布局方向
   * 可选值: horizontal | vertical
   * 默认值: 继承自 wd-checkbox-group
   */
  direction: String as PropType<CheckboxDirection>,
  /**
   * 自定义label文本类名
   */
  customLabelClass: String
}

export type CheckboxProps = ExtractPropTypes<typeof checkboxProps>

export type CheckboxExpose = {
  /**
   * 切换当前选中状态
   */
  toggle: () => void
}

export type CheckboxInstance = ComponentPublicInstance<CheckboxProps, CheckboxExpose>
