#!/usr/bin/env node
/**
 * 检查两个 Demo 入口的相对模块图中是否有每个组件的模板实例，并校验
 * componentSections 中的真机检查项与组件目录一一对应。静态可达不等于真机通过。
 * 用法：node scripts/check-device-coverage.mjs
 */
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { LOCAL_ROOTS, ROOT } from './lib/runtime-props.mjs'

const require = createRequire(join(ROOT, 'packages/ui/package.json'))
const { parse, babelParse, walk } = require('vue/compiler-sfc')

function parseScript(source, file) {
  return babelParse(source, { sourceFilename: file, sourceType: 'module', plugins: ['typescript'] })
}

function resolveImport(file, spec) {
  const base = resolve(dirname(file), spec)
  for (const stem of [base, join(base, 'index')]) {
    for (const ext of ['', '.ts', '.js', '.vue']) {
      const candidate = stem + ext
      if (statSync(candidate, { throwIfNoEntry: false })?.isFile()) return candidate
    }
  }
  throw new Error(`${file}: 无法解析相对导入 ${spec}`)
}

// 忽略 import type、export type 和仅由 type 说明符组成的声明。
function runtimeSource(node) {
  if (node.type === 'CallExpression' && node.callee.type === 'Import') return node.arguments[0]
  if (node.type === 'ImportExpression') return node.source
  if (!['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type)) return
  if (node.importKind === 'type' || node.exportKind === 'type') return
  if (node.specifiers?.length && node.specifiers.every((s) => s.importKind === 'type' || s.exportKind === 'type')) return
  return node.source
}

function collectRendered(entry) {
  const files = new Set()
  const tags = new Set()
  const queue = [entry]
  function visitTemplate(node) {
    if (node.tag?.startsWith('wd-')) tags.add(node.tag)
    else if (/^Wd[A-Z]/.test(node.tag)) tags.add(node.tag.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase())
    node.children?.forEach(visitTemplate)
  }
  while (queue.length) {
    const file = queue.pop()
    if (files.has(file)) continue
    files.add(file)
    const source = readFileSync(file, 'utf8')
    let scripts = [source]
    if (file.endsWith('.vue')) {
      const { descriptor, errors } = parse(source, { filename: file })
      if (errors.length) throw new Error(`${file}: ${errors.join('\n')}`)
      if (descriptor.template?.ast) visitTemplate(descriptor.template.ast)
      scripts = [descriptor.script, descriptor.scriptSetup].filter(Boolean).map((block) => block.content)
    }
    for (const script of scripts) {
      walk(parseScript(script, file), {
        enter(node) {
          const spec = runtimeSource(node)
          if (spec?.type !== 'StringLiteral' || !spec.value.startsWith('.')) return
          const dependency = resolveImport(file, spec.value)
          if (/\.(ts|js|vue)$/.test(dependency)) queue.push(dependency)
        }
      })
    }
  }
  return { files, tags }
}

// 只认实际导出的 componentSections → items → id，不收集注释、描述或旁支对象中的样例。
function checkIds(file) {
  const program = parseScript(readFileSync(file, 'utf8'), file).program
  const sections = program.body.flatMap((node) =>
    node.type === 'ExportNamedDeclaration' ? node.declaration?.declarations ?? [] : []
  ).find((decl) => decl.id.name === 'componentSections')
  function unwrap(node) {
    while (node?.type === 'TSAsExpression' || node?.type === 'TSSatisfiesExpression') node = node.expression
    return node
  }
  function property(obj, key) {
    const props = unwrap(obj)?.properties?.filter((p) =>
      p.type === 'ObjectProperty' && !p.computed && (p.key.name ?? p.key.value) === key
    )
    if (props?.length !== 1) throw new Error(`${file}: 检查清单必须有唯一的 ${key} 字段`)
    return unwrap(props[0].value)
  }
  function elements(node) {
    if (node?.type !== 'ArrayExpression') throw new Error(`${file}: componentSections 和 items 必须是静态数组`)
    return node.elements
  }
  return elements(unwrap(sections?.init)).flatMap((section) =>
    elements(property(section, 'items')).map((item) => {
      const id = property(item, 'id')
      if (id.type !== 'StringLiteral' || !id.value.startsWith('r-wd-')) {
        throw new Error(`${file}:${id.loc.start.line}: 检查项 id 必须为 r-wd-* 字符串`)
      }
      return id.value.slice(2)
    })
  )
}

export function checkDeviceCoverage(demo = join(ROOT, 'packages/demo/src'), roots = LOCAL_ROOTS) {
  const problems = []
  function unique(names, label) {
    const seen = new Set()
    const duplicates = new Set()
    for (const name of names) {
      if (seen.has(name)) duplicates.add(name)
      seen.add(name)
    }
    if (duplicates.size) problems.push(`${label}：${[...duplicates].sort().join(' ')}`)
    return seen
  }
  const names = roots.flatMap((root) => readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('wd-'))
    .map((entry) => entry.name))
  const components = unique(names, '组件目录重复')
  if (!components.size) throw new Error('组件根中未发现 wd-* 目录')
  function compare(actual, label) {
    const missing = [...components].filter((name) => !actual.has(name))
    const extra = [...actual].filter((name) => !components.has(name))
    if (missing.length) problems.push(`${label}缺少：${missing.sort().join(' ')}`)
    if (extra.length) problems.push(`${label}指向不存在的组件：${extra.sort().join(' ')}`)
  }
  const device = collectRendered(join(demo, 'device-test/index.ts'))
  compare(device.tags, 'device-test 模板')
  compare(collectRendered(join(demo, 'index.ts')).tags, '主 demo 模板')
  const checks = join(demo, 'device-test/component-checks.ts')
  if (!device.files.has(checks)) problems.push('device-test 未引入 component-checks.ts')
  compare(unique(checkIds(checks), '检查项 id 重复'), '真机检查项')
  return { count: components.size, problems }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { count, problems } = checkDeviceCoverage()
    if (problems.length) throw new Error(problems.join('\n'))
    console.log(`device-test、主 demo 模板及真机检查清单均覆盖全部 ${count} 个组件`)
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
