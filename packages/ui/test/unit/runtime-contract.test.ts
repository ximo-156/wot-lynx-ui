import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import {
  ROOT, ALL_LOCAL_ROOTS, CLOCK, LOCAL, canonicalFunction,
  componentContract, createScopedLoader, snapshotProps, sfcProps
} from '../../../../scripts/lib/runtime-props.mjs'
import { CONTRACT_FILE, buildRuntimeContract, compareProps, formatDifference } from '../../../../scripts/gen-runtime-contract.mjs'
import { compDir } from '../helpers/component-roots'
import { checkNativeBoundary, inspectDependencies, inspectModule } from '../../../../scripts/check-native-boundary.mjs'

const pinned = JSON.parse(readFileSync(CONTRACT_FILE, 'utf8'))
const meta = JSON.parse(readFileSync(join(ROOT, 'packages/ui/meta.json'), 'utf8'))
const loader = createScopedLoader(LOCAL, { extraRoots: ALL_LOCAL_ROOTS })
const contracts = [...Object.entries(pinned.components), ...Object.entries(pinned.internals)] as [string, any][]
function localProps(component: string) { return componentContract(compDir(component), loader).props }
function synthetic(source: string) { return loader.evaluate(source, join(LOCAL, 'runtime-prop-synthetic.ts')) }

describe('Vue Lynx production dependency boundary', () => {
  it('rejects upstream runtimes in imports, re-exports, dynamic imports and package dependencies', () => {
    for (const code of [
      "import { Button } from 'wot-ui'", "export * from 'wot-design-uni'",
      "const module = import('@dcloudio/uni-app')", "import '../../.wot-ref/source'",
      "import { ref } from 'vue'", "export * from 'vue/dist/vue.runtime.esm-bundler.js'",
      "const module = require('@vue/runtime-dom')", "import('@vue/runtime-dom/dist/runtime-dom.esm-bundler.js')"
    ]) expect(inspectModule(code, 'component.ts')).toHaveLength(1)
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      const blocked = ['wot-ui', '@dcloudio/uni-app', '@vue/runtime-dom', ...(field === 'peerDependencies' ? [] : ['vue'])]
      for (const name of blocked) {
        expect(inspectDependencies({ [field]: { [name]: '1.0.0' } }, 'fixture')).toEqual([`fixture: forbidden ${field}: ${name}`])
      }
    }
    expect(inspectDependencies({ dependencies: { 'vue-lynx': '0.0.0', '@wot-lynx/core': 'workspace:*' }, peerDependencies: { vue: '^3.5.0' }, devDependencies: { vue: '3.5.0' } }, 'fixture')).toEqual([])
    expect(inspectModule("<script setup>import { ref } from 'vue-lynx'</script><template><text>Label</text></template>", 'native.vue')).toEqual([])
    expect(inspectModule("// import { ref } from 'vue'\nconst text = 'wot-ui'", 'comment.ts')).toEqual([])
  })

  it('checks all production package sources without imposing DOM preview rules', () => {
    expect(checkNativeBoundary()).toMatchObject({ packages: 9 })
  })
})

describe('Vue Lynx own runtime contract', () => {
  it('covers every public component, including components without an upstream counterpart', () => {
    expect(pinned.framework).toBe('vue-lynx')
    expect(pinned.schemaVersion).toBe(1)
    expect(pinned.evaluation).toMatchObject({ clock: CLOCK, timeZone: 'UTC' })
    expect(Object.keys(pinned.components).sort()).toEqual(Object.keys(meta).sort())
    expect(Object.keys(pinned.components)).toHaveLength(106)
    expect(Object.keys(pinned.internals)).toHaveLength(5)
    for (const name of ['wd-address-edit', 'wd-bar-code', 'wd-coupon', 'wd-pull-refresh', 'wd-share-sheet', 'wd-submit-bar']) {
      expect(pinned.components[name]).toBeDefined()
    }
  })

  it.each(contracts)('%s preserves its own constructors, defaults, validators and required flags', (component, expected) => {
    expect(compareProps(component, expected.props, localProps(component)).differences.map(formatDifference)).toEqual([])
  })

  it('checks the real SFC declarations and stable output, not only exported type objects', () => {
    expect(buildRuntimeContract()).toEqual(pinned)
  }, 60_000)

  it('ignores props on nested helper components when extracting a script-setup SFC', () => {
    const contract = sfcProps(join(compDir('wd-collapse'), 'wd-collapse.vue'), loader)
    expect(Object.keys(contract.props).sort()).toEqual(Object.keys(pinned.components['wd-collapse'].props).sort())
    expect(contract.props.lineNum.default).toEqual({ kind: 'value', value: 2 })
  })
})

describe('runtime prop extractor guardrails', () => {
  it('expands real shared helpers/spreads and preserves Boolean/String order and null unions', () => {
    const exports = synthetic(`
      import { baseProps, makeArrayProp, makeRequiredProp, numericProp, truthProp, unknownProp } from '@wot-lynx/core/common/props'
      export const props = {
        ...baseProps, rows: makeArrayProp<string>(), value: makeRequiredProp(numericProp),
        enabled: truthProp, unknown: unknownProp,
        ordered: { type: [Boolean, String], default: false },
        nullable: { type: [Number, Array, null], required: true }
      }
    `)
    const actual = snapshotProps(exports.props)
    expect(actual.customStyle.type).toEqual(['String', 'Object'])
    expect(actual.customClass.default).toEqual({ kind: 'value', value: '' })
    expect(actual.value).toMatchObject({ type: ['Number', 'String'], required: true, default: { kind: 'absent' } })
    expect(actual.enabled.default).toEqual({ kind: 'value', value: true })
    expect(actual.unknown.type).toBeNull()
    expect(actual.rows.default).toEqual({ kind: 'factory', source: '( ) => [ ]', value: [] })
    expect(actual.ordered.type).toEqual(['Boolean', 'String'])
    expect(actual.nullable.type).toEqual(['Number', 'Array', null])
    const changed = JSON.parse(JSON.stringify(actual))
    changed.ordered.type.reverse()
    expect(compareProps('sample', actual, changed).differences).toMatchObject([{ prop: 'ordered', field: 'type' }])
  })

  it('distinguishes missing, undefined, null and factory defaults; records functions without invoking them', () => {
    const exports = synthetic(`
      export const props = {
        absent: String, undef: { type: String, default: undefined }, nil: { type: String, default: null },
        record: { type: Object, default: () => ({ align: 'right', type: 'outer' }) },
        callback: { type: Function, default: () => { throw new Error('must not be called') } },
        checked: { type: Number, default: 0, validator(value: number) { return value >= 0 } }
      }
    `)
    const actual = snapshotProps(exports.props)
    expect(actual.absent.default).toEqual({ kind: 'absent' })
    expect(actual.undef.default).toEqual({ kind: 'value', value: { $type: 'undefined' } })
    expect(actual.nil.default).toEqual({ kind: 'value', value: null })
    expect(actual.record.default).toEqual({
      kind: 'factory', source: '( ) => ( { align : "right" , type : "outer" } )', value: { align: 'right', type: 'outer' }
    })
    expect(actual.callback.default.kind).toBe('function')
    expect(actual.callback.default.source).toContain('must not be called')
    expect(actual.checked.validator).toBe('validator ( value ) { return value >= 0 ; }')
    expect(canonicalFunction("() => ['album', 'camera']")).toBe(canonicalFunction('() => [ "album", /* trivia */ "camera" ]'))
  })

  it('detects factory-source and validator drift even when a sampled default value matches', () => {
    const first = snapshotProps(synthetic(`export const props = {
      rows: { type: Array, default: () => [] },
      count: { type: Number, validator(value: number) { return value >= 0 } }
    }`).props)
    const second = snapshotProps(synthetic(`export const props = {
      rows: { type: Array, default: () => { return [] } },
      count: { type: Number, validator(value: number) { return value > 0 } }
    }`).props)
    expect(first.rows.default.value).toEqual(second.rows.default.value)
    expect(compareProps('sample', first, second).differences.map((item: any) => [item.prop, item.field])).toEqual([
      ['count', 'validator'], ['rows', 'default']
    ])
  })

  it('uses an isolated fixed UTC clock for date defaults, without changing Node global Date', () => {
    const date = Date
    const snapshot = snapshotProps(synthetic(`export const props = {
      date: { type: Number, default: new Date().getTime() },
      min: { type: Number, default: new Date(new Date().getFullYear() - 10, 0, 1).getTime() },
      max: { type: Number, default: new Date(new Date().getFullYear() + 10, 11, 31, 23, 59, 59).getTime() }
    }`).props)
    expect(snapshot.date.default.value).toBe(Date.parse(CLOCK))
    expect(snapshot.min.default.value).toBe(Date.UTC(2014, 0, 1))
    expect(snapshot.max.default.value).toBe(Date.UTC(2034, 11, 31, 23, 59, 59))
    expect(Date).toBe(date)
    expect(pinned.components['wd-datetime-picker'].props.maxDate.default.value).toBe(Date.UTC(2034, 11, 31, 23, 59, 59))
    // Wrapper and standalone view retain their own different defaults.
    expect(pinned.components['wd-datetime-picker-view'].props.maxDate.default.value).toBe(Date.UTC(2034, 11, 31))
  })

  it('restricts runtime loading to source-tree TS and does not install global require hooks', () => {
    const nodeRequire = createRequire(join(LOCAL, '../package.json'))
    const extensions = { ...nodeRequire.extensions }
    expect(() => loader.load(join(LOCAL, '../vitest.config.ts'))).toThrow('outside its .ts scope')
    expect(() => synthetic(`import { readFileSync } from 'node:fs'; export const props = { read: readFileSync }`)).toThrow('refused external dependency')
    expect(() => synthetic(`import { ref } from 'vue'; export const props = { value: ref(0) }`)).toThrow('refused external dependency')
    expect(() => synthetic(`import { unsupportedPropHelper } from 'vue-lynx'; export const props = unsupportedPropHelper()`)).toThrow('Unverified Vue helper')
    expect(() => snapshotProps({ unsupported: new Map() as any })).not.toThrow() // Empty options are unrestricted in Vue.
    expect(() => snapshotProps({ custom: { type: Map } })).toThrow('Unverified runtime prop constructor')
    expect(nodeRequire.extensions).toEqual(extensions)
  })

  it('keeps branding and object styles as native contracts without upstream exceptions', () => {
    const style = localProps('wd-button').customStyle
    expect(style.type).toEqual(['String', 'Object'])
    expect(localProps('wd-circle').color.default).toEqual({ kind: 'value', value: '#755FFE' })
    for (const [field, value] of [
      ['type', ['String']], ['required', true], ['default', { kind: 'value', value: {} }], ['validator', 'different']
    ] as const) {
      expect(compareProps('sample', { customStyle: style }, { customStyle: { ...style, [field]: value } }).differences[0].field).toBe(field)
    }
    expect(compareProps('sample', { value: style }, {}).differences[0].field).toBe('name')
    expect(compareProps('sample', {}, { value: style }).differences[0].field).toBe('name')
  })
})
