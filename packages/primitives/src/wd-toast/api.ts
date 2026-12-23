import { inject, onUnmounted, provide, ref } from 'vue-lynx'
import type { Toast, ToastOptions } from './types'
import { deepMerge } from '@wot-lynx/core/common/util'
import { useAlive } from '@wot-lynx/core/composables/useAlive'

/**
 * useToast 用到的 key
 */
const toastDefaultOptionKey = '__TOAST_OPTION__'

// 默认模板
export const defaultOptions: ToastOptions = {
  duration: 2000,
  show: false
}

const None = Symbol('None')

// 相同 selector 可以存在于不同提供者下，计时器跟随实际共享的消息 ref。
const toastTimerMap = new WeakMap<object, ReturnType<typeof setTimeout>>()

function clearTimer(option: object) {
  const timer = toastTimerMap.get(option)
  if (timer !== undefined) {
    clearTimeout(timer)
    toastTimerMap.delete(option)
  }
}

export function useToast(selector: string = ''): Toast {
  const toastOptionKey = getToastOptionKey(selector)
  const toastOption = inject(toastOptionKey, ref<ToastOptions | typeof None>(None))
  if (toastOption.value === None) {
    toastOption.value = defaultOptions
    provide(toastOptionKey, toastOption)
    onUnmounted(() => clearTimer(toastOption))
  }

  // 页面卸载后不再响应命令式调用：useToast 常被消费方在组件/页面 setup 里
  // 调用，遗留引用在卸载后继续 show() 会向已销毁页面提供的 ref 写状态
  // （真机 9902 晚到 patch 家族）。onUnmounted 仅在本 composable 所在
  // 组件（通常是页面根）卸载时触发。
  const isAlive = useAlive()

  const createMethod = (toastOptions: ToastOptions) => {
    return (options: ToastOptions | string) => {
      return show(deepMerge(toastOptions, typeof options === 'string' ? { msg: options } : options) as ToastOptions)
    }
  }

  const show = (option: ToastOptions | string) => {
    if (!isAlive()) return
    const options = deepMerge(defaultOptions, typeof option === 'string' ? { msg: option } : option) as ToastOptions
    toastOption.value = deepMerge(options, { show: true }) as ToastOptions
    clearTimer(toastOption)
    if (options.duration && options.duration > 0) {
      // 消息可以由短生命周期的子组件发起，到期关闭不依赖调用者仍然挂载。
      const timer = setTimeout(() => {
        toastTimerMap.delete(toastOption)
        toastOption.value = { show: false }
      }, options.duration)
      toastTimerMap.set(toastOption, timer)
    }
  }

  const loading = createMethod({
    iconName: 'loading',
    duration: 0,
    cover: true
  })
  const success = createMethod({
    iconName: 'success',
    duration: 1500
  })
  const error = createMethod({ iconName: 'error' })
  const warning = createMethod({ iconName: 'warning' })
  const info = createMethod({ iconName: 'info' })

  const close = () => {
    if (!isAlive()) return
    clearTimer(toastOption)
    toastOption.value = { show: false }
  }

  return {
    show,
    loading,
    success,
    error,
    warning,
    info,
    close
  }
}

export const getToastOptionKey = (selector: string) => {
  return selector ? `${toastDefaultOptionKey}${selector}` : toastDefaultOptionKey
}

export const toastIcon = {
  success: 'check-circle',
  warning: 'exclamation-circle',
  info: 'info-circle',
  error: 'close-circle'
}
