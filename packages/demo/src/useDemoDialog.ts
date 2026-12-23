import { ref } from 'vue-lynx'
import type { DialogApi, DialogResult } from 'wot-lynx-ui'

/** 目录与交互验收共用同一套操作，各自持有独立的 Dialog 实例和结果。 */
export function useDemoDialog() {
  const dialogRef = ref<DialogApi | null>(null)
  const dialogEvent = ref('未触发')

  function showDialog(type: 'alert' | 'confirm') {
    const dialog = dialogRef.value
    if (!dialog) return
    const request = type === 'alert'
      ? dialog.alert({ title: '提示', msg: '这是一个对话框', closeOnClickModal: true })
      : dialog.confirm({ title: '确认操作', msg: '确定要执行该操作吗？', closeOnClickModal: false })
    // 确认时 resolve；取消、关闭或点击遮罩时 reject，不是 options.confirm/cancel 回调。
    request.then(
      result => { dialogEvent.value = `dialog ${type}: ${result.action}` },
      (result: DialogResult) => { dialogEvent.value = `dialog cancel: ${result.action}` }
    )
  }

  return { dialogRef, dialogEvent, showDialog }
}
