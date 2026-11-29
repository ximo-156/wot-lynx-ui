/** 本项目的 Vue Lynx 运行时 props 契约；--check 只读，更新须显式生成。 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  ROOT, LOCAL, LOCAL_ROOTS, ALL_LOCAL_ROOTS, CLOCK,
  componentContract, createScopedLoader, sfcProps
} from './lib/runtime-props.mjs'

export const CONTRACT_FILE = join(ROOT, 'packages/ui/test/fixtures/vue-lynx-props.json')
const slash = (path) => path.split(sep).join('/')
const directories = (path) => readdirSync(path, { withFileTypes: true })
  .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()

/** 严格比较自身契约，无第三方特例；新增属性也须进入显式契约评审。 */
export function compareProps(component, expected, actual) {
  const differences = []
  for (const prop of [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort()) {
    if (!(prop in expected) || !(prop in actual)) {
      differences.push({ component, prop, field: 'name', expected: prop in expected ? 'present' : 'missing', actual: prop in actual ? 'present' : 'missing' })
      continue
    }
    for (const field of ['type', 'required', 'default', 'validator']) {
      if (JSON.stringify(expected[prop][field]) !== JSON.stringify(actual[prop][field])) {
        differences.push({ component, prop, field, expected: expected[prop][field], actual: actual[prop][field] })
      }
    }
  }
  return { differences }
}

export function formatDifference({ component, prop, field, expected, actual }) {
  return `${component}.${prop} ${field}: expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`
}

export function buildRuntimeContract() {
  const loader = createScopedLoader(LOCAL, { extraRoots: ALL_LOCAL_ROOTS })
  const components = {}
  const internals = {}
  for (const root of LOCAL_ROOTS) {
    for (const name of directories(root).filter((name) => name.startsWith('wd-'))) {
      if (components[name]) throw new Error(`Duplicate native component: ${name}`)
      const directory = join(root, name)
      const sfc = join(directory, `${name}.vue`)
      const contract = componentContract(directory, loader, name)
      // types.ts 与真正的 defineProps 必须一致，不能统计未被组件消费的导出。
      const actual = sfcProps(sfc, loader)
      const { differences } = compareProps(name, contract.props, actual.props)
      if (differences.length) throw new Error(differences.map(formatDifference).join('\n'))
      components[name] = { ...contract, source: slash(relative(ROOT, resolve(directory, contract.source.split('/').at(-1)))) }
      function walk(path, prefix) {
        for (const child of directories(path)) {
          const nested = join(path, child)
          const key = `${prefix}/${child}`
          if (['types.ts', 'type.ts'].some((file) => existsSync(join(nested, file)))) {
            const internal = componentContract(nested, loader, child)
            internals[key] = { ...internal, source: slash(relative(ROOT, resolve(nested, internal.source.split('/').at(-1)))) }
          }
          walk(nested, key)
        }
      }
      walk(directory, name)
    }
  }
  const sorted = (record) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b, 'en')))
  return {
    schemaVersion: 1,
    framework: 'vue-lynx',
    evaluation: { clock: CLOCK, timeZone: 'UTC', functionSource: 'TypeScript tokens' },
    components: sorted(components), internals: sorted(internals)
  }
}

export function main(args = process.argv.slice(2)) {
  if (args.some((arg) => !['--check', '--json'].includes(arg))) throw new Error('Usage: node scripts/gen-runtime-contract.mjs [--check] [--json]')
  const contract = buildRuntimeContract()
  const text = JSON.stringify(contract, null, 2) + '\n'
  if (args.includes('--check')) {
    if (!existsSync(CONTRACT_FILE) || JSON.stringify(JSON.parse(readFileSync(CONTRACT_FILE, 'utf8'))) !== JSON.stringify(contract)) {
      throw new Error('Vue Lynx runtime contract changed. Review the API change, then run pnpm gen:contracts.')
    }
  } else if (!args.includes('--json')) writeFileSync(CONTRACT_FILE, text)
  if (args.includes('--json')) console.log(text)
  else console.log(`Vue Lynx runtime contract: ${Object.keys(contract.components).length} components, ${Object.keys(contract.internals).length} internal modules; ${args.includes('--check') ? 'checked' : 'generated'}.`)
  return contract
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
