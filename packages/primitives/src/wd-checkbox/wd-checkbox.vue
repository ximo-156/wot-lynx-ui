/*
 * wd-checkbox — 多选框
 *
 * Lynx 实现说明（相对 wot-ui 2.3.2 的适配点）：
 * - 根元素为 view，`@click` → `@tap`，并在 emits 声明 'tap' 转发原生事件
 *   （CONVENTIONS §6 事件映射 / §14 同名事件）；
 * - 圆形、方形、dot、按钮及不确定态使用 wot-ui 2.3.2 原始字体字形；
 *   原生 text 渲染官方随包字体，不再以近似图标或 CSS 轮廓替代；
 * - size 支持 large 并继承分组尺寸；maxWidth 限制标签宽度并显示单行省略；
 * - 颜色与自定义样式使用对象出口，状态切换时显式清除旧值。
 */
<script lang="ts" setup>
import './index.css'

import { computed, getCurrentInstance, onBeforeMount, watch } from 'vue-lynx'
import WdIcon from '../wd-icon/wd-icon.vue'
import { checkboxProps, type CheckboxDirection, type CheckboxExpose, type CheckboxPlacement, type CheckboxType } from './types'
import { useCheckboxGroup } from '@wot-lynx/core/composables/useCheckboxGroup'
import { useFormDisabled } from '@wot-lynx/core/composables/useFormDisabled'
import { addUnit, getPropByPath, isDef, parseStyle } from '@wot-lynx/core/common/util'
import { createStyleResolver, resolveStyle } from '@wot-lynx/core/common/style'
import { WdTextSlot } from '@wot-lynx/core/common/textSlot'

const props = defineProps(checkboxProps)
const emit = defineEmits(['change', 'update:modelValue', 'tap'])

defineExpose<CheckboxExpose>({
  toggle
})

const { checkboxGroup } = useCheckboxGroup()
const formDisabled = useFormDisabled(props)
const { proxy } = getCurrentInstance() as any

const isChecked = computed(() => {
  if (checkboxGroup.value) {
    // 共享层 CheckboxGroupProvide 将 modelValue 声明为可选，group 实际恒为数组，
    // 此处做空值兜底（不修改共享层）
    const groupValue = checkboxGroup.value.props.modelValue || []
    return groupValue.indexOf(props.name) > -1
  }
  return props.modelValue === props.trueValue
})

const typeValue = computed(() => {
  return (props.type || getPropByPath(checkboxGroup.value, 'props.type') || 'circle') as CheckboxType
})

const isButton = computed(() => {
  return typeValue.value === 'button'
})

const iconValue = computed(() => {
  // indeterminate 状态下，且非 button 类型，使用 minus-circle-fill
  if (props.indeterminate && !isButton.value) {
    return 'minus-circle-fill'
  }
  let icon = ''
  switch (typeValue.value) {
    case 'circle':
      icon = isChecked.value ? 'check-circle-fill' : 'uncheck-circle'
      break
    case 'square':
      icon = isChecked.value ? 'check-square-fill' : 'uncheck-square'
      break
    case 'dot':
      icon = isChecked.value ? 'check-circle-radio-fill' : 'uncheck-circle'
      break
    case 'button':
      icon = isChecked.value ? 'check' : ''
      break
  }
  return icon
})

const checkedColorValue = computed(() => {
  return props.checkedColor || getPropByPath(checkboxGroup.value, 'props.checkedColor')
})

const uncheckedColorValue = computed(() => {
  return props.uncheckedColor || getPropByPath(checkboxGroup.value, 'props.uncheckedColor')
})

const disabledValue = computed(() => {
  if (formDisabled.value) {
    return true
  }
  if (isDef(props.disabled)) {
    return props.disabled
  }
  if (checkboxGroup.value) {
    const { max, min, disabled } = checkboxGroup.value.props
    const groupValue = checkboxGroup.value.props.modelValue || []
    if ((max && groupValue.length >= max && !isChecked.value) || (min && groupValue.length <= min && isChecked.value) || disabled) {
      return true
    }
  }
  return false
})

const readonlyValue = computed(() => {
  if (isDef(props.readonly)) {
    return props.readonly
  }
  return getPropByPath(checkboxGroup.value, 'props.readonly') || false
})

const directionValue = computed(() => {
  if (isDef(props.direction)) {
    return props.direction
  }
  return (getPropByPath(checkboxGroup.value, 'props.direction') as CheckboxDirection) || 'vertical'
})

const placementValue = computed<CheckboxPlacement>(() => {
  if (isDef(props.placement)) {
    return props.placement
  }
  return getPropByPath(checkboxGroup.value, 'props.placement') || 'left'
})

const sizeValue = computed(() => props.size ?? checkboxGroup.value?.props.size)
const labelStyle = computed(() => resolveStyle({ maxWidth: '' }, { maxWidth: props.maxWidth ? addUnit(props.maxWidth) : '' }))
const iconStyle = computed(() => resolveStyle({ color: '' }, {
  color: isButton.value ? '' : (isChecked.value || props.indeterminate) ? checkedColorValue.value : uncheckedColorValue.value
}))

const rootClass = computed(() => {
  const classes = ['wd-checkbox', `wd-checkbox--${placementValue.value}`]
  classes.push(isButton.value ? 'is-button' : `wd-checkbox--${directionValue.value}`)
  if (isChecked.value) classes.push('is-checked')
  if (props.indeterminate) classes.push('is-indeterminate')
  if (sizeValue.value === 'large') classes.push('is-large')
  if (disabledValue.value) classes.push('is-disabled')
  if (props.customClass) classes.push(props.customClass)
  return classes.join(' ')
})

const resolveRootStyle = createStyleResolver()
const rootStyle = computed(() => resolveRootStyle(parseStyle(props.customStyle)))

watch(
  () => props.name,
  () => {
    // 组合使用走这个逻辑
    if (checkboxGroup.value) {
      checkName()
    }
  }
)

watch(
  () => props.type,
  (newValue) => {
    const type = ['circle', 'square', 'button', 'dot']
    if (isDef(newValue) && type.indexOf(newValue) === -1) console.error(`type must be one of ${type.toString()}`)
  }
)

onBeforeMount(() => {
  if (props.modelValue === null && !checkboxGroup.value) console.warn("checkbox's value must be set")
  if (checkboxGroup.value && !props.name) {
    console.warn("checkbox's name must be set when used in checkbox-group")
  }
})

/**
 * 检测checkbox绑定的value是否和其它checkbox的value冲突
 */
function checkName() {
  checkboxGroup.value &&
    checkboxGroup.value.children &&
    checkboxGroup.value.children.forEach((child: any) => {
      if (child.$.uid !== proxy.$.uid && child.name === props.name) {
        console.error(`The checkbox's bound value: ${props.name} has been used`)
      }
    })
}

/**
 * 点击checkbox的Event handle
 */
function toggle(event?: any) {
  // §14：tap 是根 view 原生事件的转发，必须无条件执行——
  // disabled/readonly 只拦「切换」，不拦事件上报（radio 同款）。
  emit('tap', event)
  if (disabledValue.value || readonlyValue.value) return
  // 复选框单独使用时点击反选，并且在checkbox上触发change事件
  if (checkboxGroup.value) {
    checkboxGroup.value.changeSelectState(props.name)
  } else {
    const newVal = props.modelValue === props.trueValue ? props.falseValue : props.trueValue
    emit('update:modelValue', newVal)
    emit('change', {
      value: newVal
    })
  }
}
</script>

<template>
  <view :class="rootClass" :style="rootStyle" @tap="toggle">
    <view v-if="$slots.default" :class="['wd-checkbox__label', customLabelClass]" :style="labelStyle">
      <WdTextSlot text-class="wd-checkbox__label-text" :text-maxline="isButton || maxWidth ? 1 : undefined"><slot /></WdTextSlot>
    </view>

    <template v-if="isButton">
      <slot name="icon" :is-checked="isChecked">
        <view v-if="isChecked" class="wd-checkbox__shape">
          <WdIcon custom-class="wd-checkbox__icon" :custom-style="iconStyle" :name="iconValue" />
        </view>
      </slot>
    </template>
    <view v-else class="wd-checkbox__shape">
      <slot name="icon" :is-checked="isChecked">
        <WdIcon custom-class="wd-checkbox__icon" :custom-style="iconStyle" :name="iconValue" />
      </slot>
    </view>
  </view>
</template>
