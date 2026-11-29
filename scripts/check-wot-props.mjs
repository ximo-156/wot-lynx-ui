/** Optional WOT-UI reference comparison; not part of the native verification gate. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  ROOT, LOCAL, LOCAL_ROOTS, ALL_LOCAL_ROOTS, CLOCK,
  createScopedLoader, componentContract, propsModule
} from './lib/runtime-props.mjs'
export {
  ROOT, LOCAL, LOCAL_ROOTS, ALL_LOCAL_ROOTS, CLOCK,
  createScopedLoader, componentContract, canonicalFunction, snapshotProps
} from './lib/runtime-props.mjs'
export const REFERENCE = join(ROOT, '.wot-ref/src-2.3.2')
export const FIXTURE = join(ROOT, 'packages/ui/test/fixtures/wot-ui-2.3.2-props.json')
const own = (value, name) => Object.prototype.hasOwnProperty.call(value, name)

function directories(path) {
  return readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
}

/**
 * 本地组件根（ADR-023 域包拆分后，清单驱动）。
 *
 * 这里曾硬编码 `join(local, 'components', name)`：primitives 迁移后 12 个基础件
 * 一律「找不到运行时 prop 定义」，被 catch 吞进 unverified，覆盖率从 101 静默掉到 89。
 * 之所以长期没人发现——承载它的测试文件 import 语法坏了，整个文件从未执行。
 * 域包拆分后根进一步多包化，故与 test/helpers/component-roots.ts 一样只读
 * docs/architecture/packages.json 这一份声明。
 */
function componentRoots() {
  return LOCAL_ROOTS
}

/** 按组件名定位本地目录；找不到时返回门面 components 路径，让 componentContract 抛原始错误 */
function resolveComponentDir(local, name) {
  for (const root of componentRoots()) {
    const dir = join(root, name)
    if (existsSync(dir)) return dir
  }
  return join(local, 'components', name)
}

export function buildOfficialFixture({ reference = REFERENCE, clock = CLOCK } = {}) {
  const loader = createScopedLoader(reference, { clock, allowVue: true })
  const components = {}
  const internals = {}
  const unverified = []
  const componentRoot = join(reference, 'components')
  const names = directories(componentRoot)
  for (const name of names) {
    try { components[name] = componentContract(join(componentRoot, name), loader, name) }
    catch (error) { unverified.push({ component: name, reason: error.message }) }
    function internalTypes(directory, prefix) {
      for (const child of directories(directory)) {
        const path = join(directory, child)
        const key = `${prefix}/${child}`
        if (existsSync(join(path, 'types.ts')) || existsSync(join(path, 'type.ts'))) {
          try {
            const contract = propsModule(path, loader)
            if (!contract) throw new Error('No exported runtime props in internal type module')
            internals[key] = contract
          } catch (error) { unverified.push({ component: key, reason: error.message }) }
        }
        internalTypes(path, key)
      }
    }
    internalTypes(join(componentRoot, name), name)
  }
  const fromTypeFiles = Object.values(components).filter((contract) => /\/types?\.ts$/.test(contract.source)).length
  return {
    schemaVersion: 1, version: '2.3.2',
    source: { path: '.wot-ref/src-2.3.2', description: 'Official offline release; runtime type.ts/types.ts exports, with SFC fallback. Never generated from local props.' },
    evaluation: { clock, timeZone: 'UTC', functionSource: 'TypeScript token stream; trivia stripped, string quotes normalized' },
    coverage: { officialComponents: names.length, verifiedComponents: Object.keys(components).length, fromTypeFiles, fromSFC: Object.keys(components).length - fromTypeFiles, verifiedInternals: Object.keys(internals).length, unverifiedCount: unverified.length },
    components, internals, unverified
  }
}

export const EXCEPTIONS = Object.freeze([
  { component: '*', prop: 'customStyle', field: 'type', official: ['String'], local: ['String', 'Object'], reason: 'CONVENTIONS §19: accept Lynx object styles as well as official strings.' },
  { component: 'wd-circle', prop: 'color', field: 'default', official: { kind: 'value', value: '#1C64FD' }, local: { kind: 'value', value: '#755FFE' }, reason: 'Explicit local branding color exception.' }
])
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export function compareProps(component, official, actual) {
  const differences = []
  const additions = Object.keys(actual).filter((prop) => !own(official, prop)).sort()
  for (const [prop, expected] of Object.entries(official)) {
    if (!own(actual, prop)) { differences.push({ component, prop, field: 'name', official: 'present', local: 'missing' }); continue }
    for (const field of ['type', 'required', 'default', 'validator']) {
      if (equal(expected[field], actual[prop][field])) continue
      const excepted = EXCEPTIONS.some((exception) => (exception.component === '*' || exception.component === component) && exception.prop === prop && exception.field === field && equal(exception.official, expected[field]) && equal(exception.local, actual[prop][field]))
      if (!excepted) differences.push({ component, prop, field, official: expected[field], local: actual[prop][field] })
    }
  }
  // Additive local APIs do not remove the official migration contract. They are
  // reported, not hidden or copied into the official fixture as expectations.
  return { differences, additions }
}

export function auditProps(expected, { local = LOCAL } = {}) {
  if (expected.version !== '2.3.2' || expected.schemaVersion !== 1) throw new Error('Unsupported official prop fixture')
  const loader = createScopedLoader(local, {
    clock: expected.evaluation.clock,
    extraRoots: ALL_LOCAL_ROOTS
  })
  const differences = []
  const additions = []
  const unverified = [...expected.unverified]
  let verifiedComponents = 0
  let verifiedInternals = 0
  for (const [kind, contracts] of [['components', expected.components], ['internals', expected.internals]]) {
    for (const [component, official] of Object.entries(contracts)) {
      try {
        const actual = componentContract(resolveComponentDir(local, component), loader)
        const result = compareProps(component, official.props, actual.props)
        differences.push(...result.differences)
        if (result.additions.length) additions.push({ component, props: result.additions })
        if (kind === 'components') verifiedComponents++
        else verifiedInternals++
      } catch (error) { unverified.push({ component, reason: error.message }) }
    }
  }
  const localNames = [...new Set(componentRoots().filter((root) => existsSync(root)).flatMap(directories))]
  const localOnly = localNames.filter((name) => !own(expected.components, name) && !expected.unverified.some((item) => item.component === name))
  return { version: expected.version, coverage: expected.coverage, verifiedComponents, verifiedInternals, differences, additions, unverified, localOnly: localOnly.map((component) => ({ component, reason: 'No component in the offline official 2.3.2 archive; official props unverified.' })), exceptions: EXCEPTIONS }
}

export function formatDifference(difference) {
  return `${difference.component}.${difference.prop} ${difference.field}: official=${JSON.stringify(difference.official)} local=${JSON.stringify(difference.local)}`
}

export function main(args = process.argv.slice(2)) {
  if (args.some((arg) => !['--update-fixture', '--json'].includes(arg))) throw new Error('Usage: node scripts/check-wot-props.mjs [--update-fixture] [--json]')
  let expected
  if (args.includes('--update-fixture')) {
    expected = buildOfficialFixture()
    // Do not silently replace a good fixture with partial/failed extraction.
    if (expected.unverified.length) throw new Error(`Official extraction incomplete:\n${expected.unverified.map((item) => `${item.component}: ${item.reason}`).join('\n')}`)
    if (existsSync(FIXTURE)) readFileSync(FIXTURE, 'utf8')
    writeFileSync(FIXTURE, JSON.stringify(expected, null, 2) + '\n')
  } else expected = JSON.parse(readFileSync(FIXTURE, 'utf8'))
  const result = auditProps(expected)
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2))
  else {
    console.log(`Official 2.3.2 props: ${result.verifiedComponents}/${expected.coverage.officialComponents} components (${expected.coverage.fromTypeFiles} type modules + ${expected.coverage.fromSFC} SFCs), ${result.verifiedInternals} internal modules.`)
    for (const difference of result.differences) console.log(formatDifference(difference))
    for (const item of result.unverified) console.log(`UNVERIFIED ${item.component}: ${item.reason}`)
    for (const item of result.additions) console.log(`ADDITIVE ${item.component}: ${item.props.join(', ')}`)
    for (const item of result.localOnly) console.log(`UNVERIFIED LOCAL-ONLY ${item.component}: absent from official archive`)
    console.log(`Differences: ${result.differences.length}; unverified official contracts: ${result.unverified.length}; local-only unverified components: ${result.localOnly.length}.`)
  }
  if (result.differences.length || result.unverified.length) process.exitCode = 1
  return result
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
