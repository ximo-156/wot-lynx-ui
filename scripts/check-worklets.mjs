#!/usr/bin/env node
/**
 * check-worklets.mjs — 主线程 worklet 注册契约守护。
 *
 * 真机 fatal 1101（`TypeError: cannot read property 'bind' of undefined`）
 * 的根因：BG 线程把 worklet 序列化成 `{ _wkltId }` 对象随元素属性下发，
 * 主线程收到后到 `lynxWorkletImpl._workletMap` 查注册，查不到即在 hydrate
 * 时抛 TypeError 白屏（2026-10-25 真机）。
 *
 * 两道已踩实的闸门（详见 packages/demo/lynx.config.ts 内注释）：
 * 1. worklet-loader-mt 剔除解析后落在 node_modules 的 import
 *    （需 pluginVueLynx 的 includeWorkletPackages 白名单，npm 实装消费者必踩）；
 * 2. sideEffects tree-shaking 把 MT 桩里「无被消费导出」的 bare import
 *    连同组件子树整树剪掉（主因；rule 级 sideEffects:false 在 rspack 1.7.12
 *    被无视，只能对 lynx/web 环境关 optimization.sideEffects）。
 *
 * 契约：逐个解码 dist/*.lynx.bundle，BG 序列化 id 非空且为同包 MT 注册 id 的子集。
 * 生产构建可删除中间 JS；不能依赖旁路文件，也不能用字符串出现次数代替注册。
 *
 * 用法：pnpm check:worklets（需先 pnpm build:demo）
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const argIdx = process.argv.indexOf('--demo')
const demoDir = argIdx !== -1 ? resolve(process.argv[argIdx + 1]) : join(repoRoot, 'packages', 'demo')
const distDir = join(demoDir, 'dist')

// 与 Demo 的 LynxEncodePlugin 共用锁定的 TASM；--demo 只指定待检查产物。
const demoRequire = createRequire(join(repoRoot, 'packages/demo/package.json'))
const lynxRequire = createRequire(demoRequire.resolve('vue-lynx'))
const templateRequire = createRequire(lynxRequire.resolve('@lynx-js/template-webpack-plugin/package.json'))
const tasm = templateRequire('@lynx-js/tasm')
const decode = tasm.supportNapi() ? tasm.decode_napi : tasm.decode_wasm
const ts = demoRequire('typescript')

function extractBgWorkletIds(scripts) {
  const ids = new Set()
  function visit(node) {
    if (ts.isPropertyAssignment(node) && node.name.text === '_wkltId') {
      if (!ts.isStringLiteral(node.initializer) || !node.initializer.text) {
        throw new Error('BG _wkltId 不是非空字符串字面量')
      }
      ids.add(node.initializer.text)
    }
    ts.forEachChild(node, visit)
  }
  for (const script of scripts) {
    if (script.type !== 'source') throw new Error(`不支持的 BG 脚本类型: ${script.type}`)
    const tree = ts.createSourceFile(script.path, script.content, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS)
    if (tree.parseDiagnostics.length) throw new Error(`BG 脚本无法解析: ${script.path}`)
    visit(tree)
  }
  return ids
}

/**
 * @lynx-js/tasm 0.0.26 解码出的 MT 是 LepusNG 字节码，而不是 JS。
 * 只认 registerWorkletInternal("main-thread", id, function...) 的指令序列，
 * 不把原子表中孤立的 id、函数名或普通字符串当作调用。升级编码器后由真编码样例守护。
 */
function extractMtWorkletIds(code) {
  // 0x09 将调试信息外置（额外 8 字节），0x01 将其内联。
  if (code[0] !== 0x09 && code[0] !== 0x01) throw new Error('不支持的 MT 字节码版本')
  let offset = code[0] === 0x09 ? 9 : 1
  function readVarUint() {
    let value = 0
    for (let shift = 0; shift <= 28; shift += 7) {
      const byte = code.readUInt8(offset++)
      value += (byte & 0x7f) * 2 ** shift
      if (!(byte & 0x80)) return value
    }
    throw new Error('MT 原子表长度无效')
  }
  const atoms = []
  const count = readVarUint()
  for (let i = 0; i < count; i++) {
    const tag = readVarUint()
    const wide = tag & 1
    const end = offset + Math.floor(tag / 2) * (wide ? 2 : 1)
    if (end > code.length) throw new Error('MT 原子表不完整')
    atoms.push(code.toString(wide ? 'utf16le' : 'latin1', offset, end))
    offset = end
  }
  // 前 203 个 atom 为引擎内建项，操作数为小端 uint32。
  const atomAt = (pos) => atoms[code.readUInt32LE(pos) - 203]
  const ids = new Set()
  for (let i = offset; i + 18 <= code.length; i++) {
    // get_var, push_atom_value, push_atom_value, fclosure8 / fclosure, call3 / tail_call 3
    if (code[i] !== 0x38 || code[i + 5] !== 0x04 || code[i + 10] !== 0x04) continue
    if (atomAt(i + 1) !== 'registerWorkletInternal' || atomAt(i + 6) !== 'main-thread') continue
    const closure = code[i + 15]
    if (closure !== 0xbd && closure !== 0x03) continue
    const call = i + (closure === 0xbd ? 17 : 20)
    if (code[call] === 0xee || (code[call] === 0x23 && code[call + 1] === 3 && code[call + 2] === 0)) {
      const id = atomAt(i + 11)
      if (id) ids.add(id)
    }
  }
  return ids
}

const bundles = existsSync(distDir)
  ? readdirSync(distDir).filter((name) => name.endsWith('.lynx.bundle'))
  : []

if (bundles.length === 0) {
  console.error('✖ 未找到构建产物（dist/*.lynx.bundle）。请先执行 pnpm build:demo。')
  process.exit(1)
}

let failed = false
for (const name of bundles) {
  try {
    const buffer = readFileSync(join(distDir, name))
    if (buffer.length < 8 || buffer.readUInt32LE(0) !== buffer.length) throw new Error('无效的 Lynx bundle 长度')
    const bundle = await decode(buffer)
    const bgIds = extractBgWorkletIds(bundle['background-thread-script'])
    if (!bgIds.size) throw new Error('未发现 BG 序列化的 worklet id')
    const mtIds = extractMtWorkletIds(Buffer.from(bundle['main-thread-script'].lepus_code))
    const missing = [...bgIds].filter((id) => !mtIds.has(id))
    if (missing.length) {
      throw new Error(`${bgIds.size} 个 BG worklet id 中 ${missing.length} 个无主线程注册，样例: ${JSON.stringify(missing.slice(0, 5))}`)
    }
    console.log(`${name}: ${bgIds.size} 个 BG worklet id 全部具备主线程注册（MT 共 ${mtIds.size} 个）`)
  } catch (error) {
    failed = true
    console.error(`✖ ${name}: ${error.message}`)
  }
}

if (failed) {
  console.error('\n修复指引：packages/demo/lynx.config.ts 内注释')
  console.error('（pluginVueLynx.includeWorkletPackages + tools.rspack 关闭 sideEffects）。')
  process.exit(1)
}
