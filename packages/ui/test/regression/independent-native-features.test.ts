import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue-lynx'
import Checkbox from '@wot-lynx/primitives/wd-checkbox'
import CheckboxGroup from '@wot-lynx/primitives/wd-checkbox-group'
import DatetimePickerView from '@wot-lynx/ui-picker/wd-datetime-picker-view'
import type { DatetimePickerViewExpose } from '@wot-lynx/ui-picker/wd-datetime-picker-view/types'
import { pause } from '@wot-lynx/core/common/util'
import { cleanup, render } from '../render'
import { fireEvent } from '../fire-event'

afterEach(cleanup)
const frames = async () => { await pause(); await pause() }

describe('independent native checkbox features', () => {
  it('reacts to inherited size and supports per-checkbox overrides on the same instance', async () => {
    const size = ref<string | undefined>('large')
    const ownSize = ref<string | undefined>()
    const model = ref<Array<string>>([])
    const { container } = render({ setup: () => () => h(CheckboxGroup, {
      size: size.value, modelValue: model.value,
      'onUpdate:modelValue': (value: string[]) => { model.value = value }
    }, { default: () => [h(Checkbox, { name: 'a', size: ownSize.value }, { default: () => 'Label' })] }) })
    await frames()
    const checkbox = container.querySelector('.wd-checkbox')!
    expect(checkbox.classList.contains('is-large')).toBe(true)
    ownSize.value = ''
    await frames()
    expect(checkbox.classList.contains('is-large')).toBe(false)
    ownSize.value = undefined
    await frames()
    expect(checkbox.classList.contains('is-large')).toBe(true)
    size.value = undefined
    await frames()
    expect(checkbox.classList.contains('is-large')).toBe(false)
    fireEvent.tap(checkbox)
    await frames()
    expect(model.value).toEqual(['a'])
    expect(checkbox.classList.contains('is-checked')).toBe(true)
  })

  it('clears removed label widths and dynamic root styles without contaminating another instance', async () => {
    const width = ref<string | undefined>('96px')
    const customStyle = ref<Record<string, string>>({ marginTop: '7px' })
    const { container } = render({ setup: () => () => h('view', null, [
      h(Checkbox, { maxWidth: width.value, customStyle: customStyle.value }, { default: () => 'Long label' }),
      h(Checkbox, { maxWidth: '40px' }, { default: () => 'Other' })
    ]) })
    const roots = container.querySelectorAll<HTMLElement>('.wd-checkbox')
    const labels = container.querySelectorAll<HTMLElement>('.wd-checkbox__label')
    expect(labels[0].style.maxWidth).toBe('96px')
    expect(roots[0].style.marginTop).toBe('7px')
    width.value = undefined
    customStyle.value = {}
    await frames()
    expect(labels[0].style.maxWidth).toBe('')
    expect(roots[0].style.marginTop).toBe('')
    expect(labels[1].style.maxWidth).toBe('40px')
    width.value = '120px'
    await frames()
    expect(labels[0].style.maxWidth).toBe('120px')
  })

  it('keeps native tap forwarding while disabled or readonly blocks model changes', () => {
    const update = vi.fn(), tap = vi.fn()
    const { container } = render(Checkbox, { disabled: true, size: 'large', 'onUpdate:modelValue': update, onTap: tap })
    fireEvent.tap(container.querySelector('.wd-checkbox')!)
    expect(tap).toHaveBeenCalledOnce()
    expect(update).not.toHaveBeenCalled()
  })
})

const day = (date: number) => new Date(2026, 10, date).getTime()
function mountDate(initial: Record<string, unknown>) {
  const state = ref(initial)
  let exposed: DatetimePickerViewExpose | null = null
  const updates = vi.fn()
  render({ setup: () => () => h(DatetimePickerView, {
    type: 'date', modelValue: day(15), minDate: day(1), maxDate: day(30), ...state.value,
    ref: (value: unknown) => { exposed = value as DatetimePickerViewExpose | null },
    'onUpdate:modelValue': updates
  }) })
  return { state, updates, instance: () => exposed! }
}

describe('standalone native datetime view bounds', () => {
  it('intersects dynamic and global bounds for columns and value correction', async () => {
    const mounted = mountDate({ boundaryMinDate: day(10), boundaryMaxDate: day(20) })
    await frames()
    expect(mounted.instance().getOriginColumns().find((column) => column.type === 'date')?.values).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    expect(mounted.instance().correctValue(day(2))).toBe(day(10))
    expect(mounted.instance().correctValue(day(29))).toBe(day(20))
    expect(mounted.instance().correctValue('bad date')).toBe(day(10))
    expect(mounted.instance().correctValue(Infinity)).toBe(day(10))
  })

  it('recomputes selected values and columns as bounds tighten, clear, and tighten again', async () => {
    const mounted = mountDate({})
    await frames()
    mounted.state.value = { boundaryMinDate: day(18), boundaryMaxDate: day(20) }
    await frames()
    expect(mounted.updates).toHaveBeenLastCalledWith(day(18))
    expect(mounted.instance().getOriginColumns().find((column) => column.type === 'date')?.values).toEqual([18, 19, 20])
    mounted.state.value = {}
    await frames()
    expect(mounted.instance().correctValue(day(2))).toBe(day(2))
    expect(mounted.instance().getOriginColumns().find((column) => column.type === 'date')?.values).toHaveLength(30)
    mounted.state.value = { boundaryMaxDate: day(12) }
    await frames()
    expect(mounted.updates).toHaveBeenLastCalledWith(day(12))
  })

  it('resolves empty intersections and ignores non-finite optional bounds', async () => {
    const mounted = mountDate({ boundaryMinDate: day(25), boundaryMaxDate: day(10) })
    await frames()
    expect(mounted.instance().correctValue(day(15))).toBe(day(25))
    expect(mounted.instance().getOriginColumns().find((column) => column.type === 'date')?.values).toEqual([25])
    mounted.state.value = { boundaryMinDate: NaN, boundaryMaxDate: Infinity }
    await frames()
    expect(mounted.instance().correctValue(day(15))).toBe(day(15))
    mounted.state.value = { boundaryMinDate: day(40) }
    await frames()
    expect(mounted.instance().correctValue(day(15))).toBe(day(30))
  })

  it('retains standalone time mode bounds and seconds behavior', async () => {
    const mounted = mountDate({ type: 'time', modelValue: '12:30:45', useSecond: true, minHour: 9, maxHour: 17, boundaryMinDate: day(25) })
    await frames()
    expect(mounted.instance().correctValue('05:15:30')).toBe('09:15:30')
    expect(mounted.instance().getOriginColumns().map((column) => column.type)).toEqual(['hour', 'minute', 'second'])
  })
})
