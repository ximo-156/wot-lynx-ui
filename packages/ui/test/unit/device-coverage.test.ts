import { describe, expect, it, onTestFinished } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { checkDeviceCoverage } from '../../../../scripts/check-device-coverage.mjs'
import { auditFile } from '../../../../scripts/audit-device-traps.mjs'

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'device-coverage-'))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  const roots = [join(dir, 'primitives'), join(dir, 'domain')]
  mkdirSync(join(roots[0], 'wd-button'), { recursive: true })
  mkdirSync(join(roots[1], 'wd-date-picker'), { recursive: true })
  function write(path: string, source: string) {
    const file = join(dir, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, source)
  }
  write('index.ts', 'import App from "./App.vue"')
  write('device-test/index.ts', `import '../App.vue'; import './component-checks'`)
  write('App.vue', `<script setup lang="ts">import { Picker } from "./pages"</script>
    <template><view><wd-button/><wd-button/><Picker/></view></template>`)
  write('pages/index.ts', `export { default as Picker } from '../Picker.vue'`)
  write('Picker.vue', '<template><WdDatePicker/></template>')
  write('device-test/component-checks.ts', `export const componentSections: TestSection[] = [
    { items: [{ id: 'r-wd-button' }, { "id" : "r-wd-date-picker" }] }
  ]`)
  return { write, roots, check: () => checkDeviceCoverage(dir, roots) }
}

describe('device-test coverage', () => {
  it('follows real imports and re-exports, allowing repeated renders and either tag spelling', () => {
    expect(fixture().check()).toEqual({ count: 2, problems: [] })
  })

  it('does not credit comments, script strings, type imports or an unreachable SFC', () => {
    const { write, check } = fixture()
    write('index.ts', `// import App from './App.vue'
      import type { Picker } from './pages'
      const example = "import App from './App.vue'"
      import('./Main.vue')`)
    write('Main.vue', `<script lang="ts">const tag = '<wd-date-picker/>'</script>
      <template><!-- <wd-date-picker/> --><wd-button/><wd-retired/></template>`)
    expect(check().problems).toEqual(['主 demo 模板缺少：wd-date-picker', '主 demo 模板指向不存在的组件：wd-retired'])
  })

  it('rejects duplicate directories and stale or repeated ids regardless of spacing and quotes', () => {
    const { write, roots, check } = fixture()
    mkdirSync(join(roots[1], 'wd-button'))
    write('device-test/component-checks.ts', `const example = { id: 'r-wd-date-picker' }
      export const componentSections = [{ items: [
        // { id: 'r-wd-date-picker' },
        { id: 'r-wd-button', expect: "id: 'r-wd-date-picker'" },
        { "id" : "r-wd-button" }, { id: 'r-wd-retired' }
      ] }] as const`)
    expect(check().problems).toEqual([
      '组件目录重复：wd-button', '检查项 id 重复：wd-button', '真机检查项缺少：wd-date-picker',
      '真机检查项指向不存在的组件：wd-retired'
    ])
  })

  it('does not accept a detached checklist or silently skip malformed input', () => {
    const { write, check } = fixture()
    write('device-test/index.ts', `import '../App.vue'`)
    expect(check().problems).toEqual(['device-test 未引入 component-checks.ts'])
    write('App.vue', '<template><view></template>')
    expect(check).toThrow(/App\.vue/)
  })
})

describe('device traps', () => {
  it('reports real style expressions and TS keys at their source lines, not examples or comments', () => {
    const issues = auditFile('Example.vue', `<script setup lang="ts">
const example = '<view :style="\\'bad\\'" />' // style['min-width']
const style: Record<string, string> = {}
style['min-width'] = '6px'
</script>
<template>
  <!-- <view :style="'bad'"/> -->
  <view :style="resolveStyle({ color: 'red' })"/>
  <view v-bind:style='
    "color:red"'/>
  <view :style="{ 'min-width': '1px' }"/>
  <view :style="\`width:\${width}px\`"/>
</template>`)
    expect(issues.map(({ rule, line }) => [rule, line])).toEqual([
      ['inline-min-width', 4], ['string-style', 10], ['inline-min-width', 11], ['string-style', 12]
    ])
  })

  it('isolates ignore lines per file and keeps clipping checks within a selector', () => {
    expect(auditFile('one.scss', `/* audit-ignore */
      .grid { flex-wrap: wrap; }
      .parent { overflow: hidden; .child { text-overflow: ellipsis; } }
      // display: inline-flex;`)).toEqual([])
    expect(auditFile('two.scss', `.grid { flex-wrap: wrap; }
      .title { overflow: hidden; text-overflow: ellipsis; }`)).toMatchObject([
      { rule: 'flex-wrap-grid', severity: 'warn', line: 1 },
      { rule: 'ellipsis-clip', severity: 'error', line: 2 }
    ])
  })
})
