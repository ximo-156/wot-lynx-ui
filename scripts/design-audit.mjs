#!/usr/bin/env node
/**
 * design-audit.mjs — 设计规范静态审计器
 *
 * 与 review-lint.mjs 的分工：
 *   review-lint   管「能不能跑」——Lynx 平台约束、架构依赖方向、事件注册表。
 *   design-audit  管「好不好看、对不对齐」——令牌闭环、尺度一致性、无障碍下限。
 *
 * 两者都不该互相包含：把设计规则塞进 review-lint 会让「平台约束」和「视觉一致性」
 * 混成一个失败信号，改一个色值要跑一遍架构检查。
 *
 * 用法：
 *   node scripts/design-audit.mjs                 # 全量，控制台分组报告
 *   node scripts/design-audit.mjs --json          # 机器可读（CI / 看板）
 *   node scripts/design-audit.mjs --strict        # 只对「新增」error 退出码 1
 *   node scripts/design-audit.mjs --only D001,D011
 *   node scripts/design-audit.mjs --update-baseline  # 把当前问题冻结为存量
 *
 * 规则编号稳定，报告与 ADR 引用编号，不引用文案。
 *
 * 基线（baseline）说明：
 *   指纹 = rule|file|message，**不含行号**——行号会随无关改动漂移，
 *   基线一旦跟行号绑死，每次格式化都要重签一遍。
 *   代价是「同一文件同一规则同一取值」只记一条：文件里再多一个 12px 不会被拦。
 *   这是刻意的取舍：基线管的是「不要变多」，不是「精确计数」。
 */

import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import process from 'node:process'

// 从仓库根运行，测试用临时工作目录复现拆包后的清单和主题。
const ROOT = process.cwd()
const BASELINE_FILE = 'docs/design/audit-baseline.json'
const MANIFEST_FILE = 'docs/architecture/packages.json'
const repoPath = (file) => relative(ROOT, file).replace(/\\/g, '/')
const THEME_MODES = ['light', 'dark']

// ---------------------------------------------------------------------------
// 规则元数据
// ---------------------------------------------------------------------------

/**
 * severity:
 *   error —— 已经产生可见缺陷，或违反无障碍下限，必须修。
 *   warn  —— 令牌纪律问题，当前渲染正确但会让主题/暗色/定制失效。
 */
const RULES = {
  D001: { severity: 'error', title: '引用了未声明的令牌', why: 'var() 回退链全空 → 整条声明在计算值阶段失效（border 直接不渲染）' },
  D002: { severity: 'warn', title: '硬编码颜色', why: '不随主题/暗色/品牌覆盖变化' },
  D003: { severity: 'warn', title: '硬编码尺寸', why: '绕开 n-* 刻度，无法整体缩放' },
  D004: { severity: 'warn', title: '字号不在字阶上', why: '字阶外的字号会破坏垂直韵律' },
  D005: { severity: 'warn', title: '字重不在项目刻度上', why: '使用项目声明的 100 / 200 / 300 / 400 / 500 / 600 / 700 档位' },
  D006: { severity: 'warn', title: '硬编码圆角', why: '圆角应走 radius-* 阶梯' },
  D007: { severity: 'warn', title: '阴影未走令牌', why: '同一套三层阴影在三处逐字复制，改不动' },
  D008: { severity: 'warn', title: '动效未走令牌', why: '时长/缓动各写各的，节奏不统一' },
  D009: { severity: 'warn', title: 'transition: all', why: '会连带动画无关属性，掉帧来源' },
  D010: { severity: 'warn', title: '禁用态透明度不一致', why: '有的 0.4 有的 0.5，同一屏里禁用观感不同' },
  D011: { severity: 'warn', title: '默认触控目标小于 44px', why: '需检查实际命中区；不把显式紧凑尺寸变体当成缺陷' },
  D012: { severity: 'error', title: '文字或图标对比度不达 AA', why: '普通文字与实心底白字需 4.5:1、有意义的图标需 3:1（WCAG）' }
}

// 字阶（由 theme/base/typography.scss 反推，含 2 个历史遗留档位）
const FONT_SCALE = new Set([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 24, 26, 28, 32, 34])
// 字重表（theme/base/font.scss）
const WEIGHT_SCALE = new Set([100, 200, 300, 400, 500, 600, 700])
// 圆角阶梯（px）
const RADIUS_SCALE = new Set([0, 2, 4, 8, 12, 16, 20])

/** 常用默认尺寸；mini/small/large 是显式变体，不纳入触控目标检查。 */
const TOUCH_TARGETS = [
  ['wd-button', '--wot-button-height-medium'],
  ['wd-search', '--wot-search-input-height'],
  ['wd-input-number', '--wot-input-number-input-height'],
  ['wd-navbar-capsule', '--wot-navbar-capsule-height'],
  ['wd-navbar', '--wot-navbar-height'],
  ['wd-tabbar', '--wot-tabbar-height']
]

/** 只校验默认表面、承担信息的图标和实心状态；不检查装饰/禁用态。 */
const CONTRAST_PAIRS = [
  ...['filled-oppo', 'filled-bottom'].flatMap((bg) => [
    ...['main', 'secondary', 'auxiliary', 'placeholder'].map((role) => ({ fg: `text-${role}`, bg, need: 4.5 })),
    ...['main', 'secondary', 'auxiliary'].map((role) => ({ fg: `icon-${role}`, bg, need: 3 }))
  ]),
  ...['primary', 'success', 'warning', 'danger'].flatMap((role) =>
    ['solid', 'solid-clicked'].map((state) => ({ fg: 'text-white', bg: `${role}-${state}`, need: 4.5 }))
  )
]

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) walk(p, out)
    else if (entry.isFile() && p.endsWith('.scss')) out.push(p)
  }
  return out
}

function fail(message) {
  console.error(`设计规范审计失败：${message}`)
  process.exit(1)
}

/** 遮掉 SCSS 注释，保留字符串和源码位置。 */
function readScss(file) {
  return readFileSync(file, 'utf8').replace(
    /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\r\n]*/g,
    (part) => part.startsWith('/') ? part.replace(/[^\r\n]/g, ' ') : part
  )
}

const lineAt = (source, offset) => source.slice(0, offset).split('\n').length
const declaredNames = (source) => Array.from(source.matchAll(/(?:^|[;{}])\s*(--wot-[\w-]+)\s*:/gm), (m) => m[1])

/** 在 Sass 插值和嵌套函数中也只取同一层的闭合符和分隔符。 */
function balanced(source, start, open, close) {
  let depth = 1
  let comma = -1
  let quote = ''
  for (let i = start + 1; i < source.length; i++) {
    const ch = source[i]
    if (ch === '\\') { i++; continue }
    if (quote) {
      if (ch === quote) quote = ''
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === open) depth++
    else if (ch === close && --depth === 0) return { end: i, comma }
    else if (ch === ',' && depth === 1 && comma < 0) comma = i
  }
  return null
}

/** 逐个读最外层 var()；嵌套 fallback 仅在被选中时才检查。 */
function* varCalls(source) {
  const re = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|(?<![\w-])var\(/g
  for (let m; (m = re.exec(source)); ) {
    if (m[0] !== 'var(') continue
    const start = re.lastIndex
    const range = balanced(source, start - 1, '(', ')')
    if (!range) continue
    const { end, comma } = range
    re.lastIndex = end + 1
    yield {
      start: m.index, end: end + 1,
      name: source.slice(start, comma < 0 ? end : comma).trim(),
      fallback: comma < 0 ? '' : source.slice(comma + 1, end).trim()
    }
  }
}

function missingTokens(source, known) {
  return [...varCalls(source)].filter(({ name, fallback }) => name.startsWith('--wot-')
    ? !known.has(name) && (!fallback || missingTokens(fallback, known).length > 0)
    : false)
}

/** Mixin 声明不属于全局令牌；只给实际 @include 它的文件提供本地令牌。 */
function readMixinTokens(files) {
  const mixins = new Map()
  for (const file of files) {
    const source = readScss(file)
    for (const match of source.matchAll(/@mixin\s+([\w-]+)[^{]*\{/g)) {
      const start = match.index + match[0].length - 1
      const range = balanced(source, start, '{', '}')
      if (range) mixins.set(match[1], source.slice(start + 1, range.end))
    }
  }
  return (source) => {
    const names = new Set()
    const visited = new Set()
    function visit(body) {
      for (const [, name] of body.matchAll(/@include\s+(?:[\w-]+\.)?([\w-]+)\b/g)) {
        if (visited.has(name) || !mixins.has(name)) continue
        visited.add(name)
        const mixin = mixins.get(name)
        for (const token of declaredNames(mixin)) names.add(token)
        visit(mixin)
      }
    }
    visit(source)
    return names
  }
}

function luminance(hex) {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = ch.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)]
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function tokenDeclarations(source) {
  return new Map(Array.from(source.matchAll(/(?:^|[;{}])\s*(--wot-[\w-]+)\s*:\s*([^;{}]+)(?=[;}])/gm),
    (m) => [m[1], { value: m[2].trim(), line: lineAt(source, m.index + m[0].indexOf(m[1])) }]))
}

/** 亮、暗各自叠在基础色阶上；不从另一模式或可选预设借色。 */
function buildColorResolver(tokens) {
  function resolveValue(value, seen) {
    const [ref] = varCalls(value)
    if (ref?.start === 0 && ref.end === value.length) {
      return resolve(ref.name, seen) || (ref.fallback ? resolveValue(ref.fallback, seen) : '')
    }
    const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(value)
    if (!hex) return ''
    let digits = hex[1].toUpperCase()
    if (digits.length <= 4) digits = digits.replace(/./g, '$&$&')
    // 不把透明色情况当作不透明色，避免按更高的假对比度过审。
    if (digits.length === 8 && !digits.endsWith('FF')) return ''
    return `#${digits.slice(0, 6)}`
  }
  function resolve(name, seen = new Set()) {
    const token = tokens.get(name)
    if (!token || seen.has(name)) return ''
    return resolveValue(token.value, new Set([...seen, name]))
  }
  return resolve
}

// ---------------------------------------------------------------------------
// 收集
// ---------------------------------------------------------------------------

if (!existsSync(join(ROOT, MANIFEST_FILE))) fail(`未找到 ${MANIFEST_FILE}；请在仓库根运行`)
const { packages } = JSON.parse(readFileSync(join(ROOT, MANIFEST_FILE), 'utf8'))
const core = packages.find(({ name }) => name === '@wot-lynx/core')
if (!core) fail(`${MANIFEST_FILE} 缺少 @wot-lynx/core`)
const coreStyles = join(ROOT, core.dir, core.src, 'styles')
const themeRoot = join(coreStyles, 'theme')
const roots = packages.filter((pkg) => pkg.componentRoot).map((pkg) => {
  const dir = join(ROOT, pkg.dir, pkg.componentRoot)
  const files = walk(dir)
  if (!files.length) fail(`${repoPath(dir)} 未扫描到组件 SCSS`)
  return { dir, layer: pkg.layer, files }
})
if (!roots.length) fail(`${MANIFEST_FILE} 未声明组件 SCSS 根`)
const files = roots.flatMap(({ files }) => files)
const componentPaths = new Map(roots.flatMap(({ dir, layer, files }) => files.map((file) => [
  repoPath(file), { layer, local: relative(dir, file).replace(/\\/g, '/') }
])))

const baseTokens = new Map(walk(join(themeRoot, 'base')).flatMap((file) => [...tokenDeclarations(readScss(file))]))
if (!baseTokens.size) fail(`${repoPath(themeRoot)}/base 未扫描到主题令牌`)
const modes = THEME_MODES.map((mode) => {
  const file = join(themeRoot, `${mode}.scss`)
  const tokens = existsSync(file) ? tokenDeclarations(readScss(file)) : new Map()
  if (!tokens.size) fail(`${repoPath(file)} 未扫描到主题令牌`)
  return { mode, file, tokens }
})
const globalTokens = new Set([...baseTokens.keys(), ...modes.flatMap(({ tokens }) => [...tokens.keys()])])
const mixinTokens = readMixinTokens(walk(join(coreStyles, 'mixin')))
const findings = []

function add(rule, file, line, message, detail) {
  findings.push({ rule, severity: RULES[rule].severity, file: repoPath(file), line, message, detail })
}

for (const file of files) {
  const source = readScss(file)
  const lines = source.split('\n')
  const known = new Set([...globalTokens, ...declaredNames(source), ...mixinTokens(source)])
  for (const { name, start, end } of missingTokens(source, known)) {
    add('D001', file, lineAt(source, start), name, source.slice(start, end).replace(/\s+/g, ' '))
  }

  /**
   * 标记「位于 `$x: var(...)` 令牌声明内部」的行。
   *
   * 单行声明靠 isTokenDecl 就能豁免，但多行声明（典型是三层阴影：
   * `$tabbar-round-shadow: var(` 换行写偏移与模糊半径）每一行都不以 `$` 开头，
   * 会被当成规则体里的硬编码尺寸。令牌声明的回退值本来就是合法兜底，
   * 所以按括号深度把整段标记出来。
   */
  const inTokenDecl = new Array(lines.length).fill(false)
  let declDepth = 0
  for (let i = 0; i < lines.length; i++) {
    const code = lines[i]
    if (declDepth > 0) inTokenDecl[i] = true
    const opens = (code.match(/\(/g) || []).length
    const closes = (code.match(/\)/g) || []).length
    if (declDepth > 0) declDepth = Math.max(0, declDepth + opens - closes)
    else if (/^\s*\$[\w-]+:\s*var\(/.test(code)) {
      declDepth = Math.max(0, opens - closes)
      if (declDepth > 0) inTokenDecl[i] = true
    }
  }

  lines.forEach((code, idx) => {
    if (!code.trim()) return
    const ln = idx + 1

    // 令牌声明行本身不参与硬编码检查（回退值是合法兜底）
    const isTokenDecl = /^\s*\$[\w-]+:\s*var\(/.test(code)
    const usesToken = /var\(\s*--wot-/.test(code)
    if (isTokenDecl || usesToken || inTokenDecl[idx]) return

    // D002 硬编码颜色
    for (const m of code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) add('D002', file, ln, m[0], code.trim())
    for (const m of code.matchAll(/\brgba?\(/g)) add('D002', file, ln, 'rgb()', code.trim())
    for (const m of code.matchAll(/:\s*(white|black)\b/g)) add('D002', file, ln, m[1], code.trim())

    // D003 硬编码尺寸（排除 0px 与 1px 描边）
    for (const m of code.matchAll(/(?<![\w$.-])(\d+(?:\.\d+)?)px\b/g)) {
      const v = Number(m[1])
      if (v === 0 || v === 1) continue
      add('D003', file, ln, `${v}px`, code.trim())
    }

    // D004 字号
    for (const m of code.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
      if (!FONT_SCALE.has(Number(m[1]))) add('D004', file, ln, `${m[1]}px`, code.trim())
    }
    // D005 字重
    for (const m of code.matchAll(/font-weight:\s*(\d+)\b/g)) {
      if (!WEIGHT_SCALE.has(Number(m[1]))) add('D005', file, ln, m[1], code.trim())
    }
    // D006 圆角
    for (const m of code.matchAll(/border-radius:\s*([^;]+);/g)) {
      const val = m[1].trim()
      if (/[%$]/.test(val)) continue
      const nums = [...val.matchAll(/(\d+(?:\.\d+)?)px/g)].map((x) => Number(x[1]))
      if (nums.some((n) => !RADIUS_SCALE.has(n))) add('D006', file, ln, val, code.trim())
    }
    // D007 阴影（值里带 $ 变量或 var() 视为已令牌化）
    const shadow = code.match(/box-shadow:\s*([^;]+);/)
    if (shadow && !/\$|var\(/.test(shadow[1]) && !/^\s*none\s*$/.test(shadow[1])) {
      add('D007', file, ln, 'box-shadow 字面量', code.trim())
    }
    // D008 动效（时长/缓动写死才算；引用 $ 变量视为已令牌化）
    for (const m of code.matchAll(/transition:\s*([^;]+);/g)) {
      const val = m[1].trim()
      if (/\ball\b/.test(val)) add('D009', file, ln, 'transition: all', code.trim())
      if (/\$|var\(/.test(val)) continue
      if (/\d+m?s\b/.test(val) || /\b(ease|linear|cubic-bezier|steps)\b/.test(val)) {
        add('D008', file, ln, val, code.trim())
      }
    }
    // D010 禁用态透明度
    for (const m of code.matchAll(/(--disabled|is-disabled)[^{]*\{[^}]*opacity:\s*(0\.\d+)/g)) {
      if (Number(m[2]) !== 0.4) add('D010', file, ln, m[2], code.trim())
    }
  })
}

// D011 默认可交互尺寸（SCSS 视觉尺寸是提示，不等于实际命中区）。
const byComponentStyle = new Map(files.map((file) => [componentPaths.get(repoPath(file)).local, file]))
for (const [component, token] of TOUCH_TARGETS) {
  const file = byComponentStyle.get(`${component}/index.scss`)
  if (!file) continue
  const source = readScss(file)
  const ref = [...varCalls(source)].find(({ name }) => name === token)
  const dimensions = ref?.fallback.match(/^(?:\$n-(\d+)|(\d+(?:\.\d+)?)px)$/)
  if (!dimensions) continue
  const size = Number(dimensions[1] ?? dimensions[2])
  if (size < 44) {
    add('D011', file, lineAt(source, ref.start), `${token} = ${size}px`, `距 44px 建议值 ${44 - size}px，请核查交互命中区`)
  }
}

// D012 分开解析亮/暗语义。丢失或无效的必测令牌也必须报告，不能再静默跳过。
const contrastCoverage = {}
for (const { mode, file, tokens } of modes) {
  const resolveColor = buildColorResolver(new Map([...baseTokens, ...tokens]))
  contrastCoverage[mode] = 0
  for (const { fg, bg, need } of CONTRAST_PAIRS) {
    const foreground = resolveColor(`--wot-${fg}`)
    const background = resolveColor(`--wot-${bg}`)
    const line = tokens.get(`--wot-${fg === 'text-white' ? bg : fg}`)?.line ?? 0
    const label = `${fg} / ${bg}`
    if (!foreground || !background) {
      add('D012', file, line, `${label} 无法计算`, `缺少或无法解析为不透明色值：${[!foreground && fg, !background && bg].filter(Boolean).map((key) => `--wot-${key}`).join('、')}`)
      continue
    }
    contrastCoverage[mode]++
    const ratio = contrast(foreground, background)
    if (ratio < need) {
      add('D012', file, line, `${label} = ${ratio.toFixed(2)}:1`, `需要 ${need}:1（${foreground} on ${background}）`)
    }
  }
}

// ---------------------------------------------------------------------------
// 输出
// ---------------------------------------------------------------------------

const only = process.argv.includes('--only')
  ? (process.argv[process.argv.indexOf('--only') + 1] || '').split(',').filter(Boolean)
  : null
const filtered = only ? findings.filter((f) => only.includes(f.rule)) : findings

/** 报告物理路径，指纹保持拆包前的逻辑路径，兼顾历史基础件提级。 */
function fingerprintPaths(file) {
  const component = componentPaths.get(file)
  if (component) {
    const { layer, local } = component
    return [...new Set([`${layer || 'components'}/${local}`, `components/${local}`, `primitives/${local}`, file])]
  }
  const themePrefix = `${repoPath(themeRoot)}/`
  return file.startsWith(themePrefix)
    ? [`styles/theme/${file.slice(themePrefix.length)}`, file]
    : [file]
}
const fingerprint = (f, file) => `${f.rule}|${file}|${f.message}`
const baseline = existsSync(BASELINE_FILE) ? new Set(Object.keys(JSON.parse(readFileSync(BASELINE_FILE, 'utf8')))) : new Set()
const isNew = (f) => !fingerprintPaths(f.file).some((path) => baseline.has(fingerprint(f, path)))

if (process.argv.includes('--update-baseline')) {
  const next = {}
  for (const f of filtered) {
    const paths = fingerprintPaths(f.file)
    const key = paths.map((path) => fingerprint(f, path)).find((id) => baseline.has(id)) ?? fingerprint(f, paths[0])
    next[key] = true
  }
  writeFileSync(BASELINE_FILE, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`已写入 ${BASELINE_FILE}：${Object.keys(next).length} 条存量`)
  process.exit(0)
}

const fresh = filtered.filter(isNew)

const byRule = new Map()
for (const f of filtered) {
  if (!byRule.has(f.rule)) byRule.set(f.rule, [])
  byRule.get(f.rule).push(f)
}

const errors = filtered.filter((f) => f.severity === 'error').length
const warnings = filtered.filter((f) => f.severity === 'warn').length
const newErrors = fresh.filter((f) => f.severity === 'error').length

if (process.argv.includes('--json')) {
  console.log(
    JSON.stringify(
      {
        scanned: {
          files: files.length,
          tokens: globalTokens.size,
          roots: Object.fromEntries(roots.map(({ dir, files }) => [repoPath(dir), files.length])),
          contrastPairs: contrastCoverage
        },
        totals: { errors, warnings, findings: filtered.length, newErrors, baselined: filtered.length - fresh.length },
        rules: Object.fromEntries(
          Object.entries(RULES).map(([id, meta]) => [
            id,
            { ...meta, count: (byRule.get(id) || []).length }
          ])
        ),
        findings: filtered.map((f) => ({ ...f, isNew: isNew(f) }))
      },
      null,
      2
    )
  )
} else {
  console.log(`\n设计规范审计 — 扫描 ${files.length} 个 SCSS 文件 / ${globalTokens.size} 个已声明令牌\n`)

  for (const id of Object.keys(RULES).sort()) {
    const list = byRule.get(id)
    if (!list) continue
    const meta = RULES[id]
    const mark = meta.severity === 'error' ? '✗' : '!'
    const nNew = list.filter(isNew).length
    console.log(`${mark} ${id}  ${meta.title}  (${list.length}${nNew ? ` · 新增 ${nNew}` : ''})  — ${meta.why}`)
    const byFile = new Map()
    for (const f of list) {
      if (!byFile.has(f.file)) byFile.set(f.file, [])
      byFile.get(f.file).push(f)
    }
    const shown = [...byFile.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 5)
    for (const [file, items] of shown) {
      const sample = items
        .slice(0, 3)
        .map((i) => `${i.line ? `L${i.line} ` : ''}${i.message}${isNew(i) ? ' *' : ''}`)
        .join(' · ')
      console.log(`    ${file}  ×${items.length}   ${sample}`)
    }
    if (byFile.size > shown.length) console.log(`    …另有 ${byFile.size - shown.length} 个文件`)
    console.log()
  }

  const baseNote = baseline.size ? `（其中 ${filtered.length - fresh.length} 条已豁免）` : ''
  console.log(`合计：${errors} errors, ${warnings} warnings${baseNote}`)
  if (baseline.size) console.log(`新增：${newErrors} errors（* 标记为新增，--strict 只拦这些）`)
  console.log()
}

if (process.argv.includes('--strict') && newErrors > 0) process.exit(1)
