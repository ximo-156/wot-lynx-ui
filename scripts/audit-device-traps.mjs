#!/usr/bin/env node
/**
 * audit-device-traps — 扫描「Web 预览全绿、真机翻车」的已知 CSS/模板陷阱。
 *
 * 背景：Lynx 3.x 的 CSS 引擎对若干 Web 语义静默丢弃或按不同规则结算。
 * 这类缺陷在 Web 预览（DOM 渲染）里完全看不出来，只能靠真机复现，而
 * 106 个组件不可能每次都人工过一遍。本脚本把 CONVENTIONS §15 / §19
 * 「真机引擎行为差异清单」里已经踩过的坑固化成静态规则，一次扫全库。
 *
 * 规则来源与判据：
 *   visibility-hide  差异 #5  `visibility: hidden` 不生效 → 显隐必须 v-if
 *   ellipsis-clip    差异 #9  圆角容器上的 overflow:hidden 会把内容裁空
 *   current-paint    差异 #1  background/fill/stroke 不解析 currentColor
 *   inline-flex      §15     引擎只认 flex / none / linear
 *   display-block    §15     同上（flex 子项宽度会塌成 padding 宽）
 *   inline-min-width 差异 #8  内联 min-width 不生效 → 用内联 width
 *   flex-wrap-grid   差异 #6  多行 wrap 容器高度只按前两行结算
 *   em-unit          §3      Lynx 对 em 基准支持不稳定
 *   string-style     §19     字符串 :style 被 vue-lynx 静默丢弃
 *
 * 用法：
 *   node scripts/audit-device-traps.mjs            # 表格输出，有 error 时 exit 1
 *   node scripts/audit-device-traps.mjs --json     # 机器可读
 *   node scripts/audit-device-traps.mjs --warn-only  # 仅打印，不因 error 退出
 */
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { LOCAL_ROOTS, ROOT } from './lib/runtime-props.mjs'

const require = createRequire(join(ROOT, 'packages/ui/package.json'))
const { parse, babelParse, walk } = require('vue/compiler-sfc')

/** 规则表：severity=error 的必须修，warn 的需人工判断 */
const RULES = {
  'visibility-hide': { severity: 'error', msg: 'visibility:hidden 在真机不生效 → 显隐改 v-if' },
  'ellipsis-clip': { severity: 'error', msg: 'overflow:hidden + text-overflow 会把文字裁空 → 用 text-maxline' },
  'current-paint': { severity: 'error', msg: 'background/fill/stroke 不解析 currentColor → 用具体令牌色' },
  'inline-flex': { severity: 'error', msg: 'inline-flex/inline-block 不被识别 → display:flex + flex-direction' },
  'display-block': { severity: 'warn', msg: 'display:block 被丢弃，flex 子项宽度会塌陷' },
  'inline-min-width': { severity: 'warn', msg: '内联 min-width 不生效 → 宽度确定时用 width' },
  'flex-wrap-grid': { severity: 'warn', msg: '多行 wrap 容器高度只按前两行结算 → 显式行结构' },
  'em-unit': { severity: 'warn', msg: 'em 单位在真机基准不稳定 → 用 px / calc 派生' },
  'calc-var-mul': { severity: 'error', msg: 'calc(N * var(--wot-n-*)) 在真机求值不可靠 → 令牌恒为 1px，直接写像素值' },
  'string-style': { severity: 'error', msg: '字符串 :style 被静默丢弃 → 对象语法' }
}

/** 去掉 SCSS 注释（行注释 + 块注释），保留行号 */
function stripScssComments(text) {
  const out = []
  let inBlock = false
  for (const line of text.split('\n')) {
    let result = ''
    let i = 0
    while (i < line.length) {
      if (inBlock) {
        const end = line.indexOf('*/', i)
        if (end === -1) { i = line.length; break }
        inBlock = false
        i = end + 2
        continue
      }
      const lineComment = line.indexOf('//', i)
      const blockComment = line.indexOf('/*', i)
      if (lineComment !== -1 && (blockComment === -1 || lineComment < blockComment)) {
        result += line.slice(i, lineComment)
        i = line.length
        break
      }
      if (blockComment !== -1) {
        result += line.slice(i, blockComment)
        inBlock = true
        i = blockComment + 2
        continue
      }
      result += line.slice(i)
      i = line.length
    }
    out.push(result)
  }
  return out
}

/** 每个选择器只看自己的声明，不跨子选择器拼凑 overflow 和 text-overflow。
 *  SCSS 插值的花括号不是新选择器，同一行也可能有多个规则。 */
function auditClipping(lines, report) {
  const stack = []
  lines.forEach((line, index) => {
    for (const token of line.replace(/#\{[^{}]*\}/g, 'value').split(/([{}])/)) {
      if (token === '{') stack.push({})
      else if (token === '}') {
        const block = stack.pop()
        if (block?.hidden && block.ellipsis) report('ellipsis-clip', block.ellipsis, lines[block.ellipsis - 1])
      } else if (stack.length) {
        const block = stack.at(-1)
        if (/(?:^|;)\s*overflow\s*:\s*hidden\b/.test(token)) block.hidden = true
        if (/(?:^|;)\s*text-overflow\s*:/.test(token)) block.ellipsis = index + 1
      }
    }
  })
}

function auditScss(raw, report) {
  const lines = stripScssComments(raw)

  // 逐行规则
  lines.forEach((line, index) => {
    const n = index + 1
    // backface-visibility 与显隐无关，不能用 `visibility: hidden` 判定
    if (/(?<!backface-)visibility\s*:\s*hidden/.test(line)) report('visibility-hide', n, line)
    if (/display\s*:\s*(inline-flex|inline-block)/.test(line)) report('inline-flex', n, line)
    if (/display\s*:\s*block/.test(line)) report('display-block', n, line)
    if (/(background|background-color|fill|stroke)\s*:\s*[^;]*currentColor/.test(line)) report('current-paint', n, line)
    if (/\b\d+(\.\d+)?em\b/.test(line) && !/--[\w-]+\s*:/.test(line)) report('em-unit', n, line)
    // 运行时 var 参与 calc 乘法（源码写作 calc(N * #{$n-1})，编译后是
    // calc(N * var(--wot-n-1, 1px))）：真机 CSS 引擎求值失败会让整条声明失效
    // （height 回落成内容高度，弹层塌高、列表被裁）。令牌恒为 1px，直接用像素值。
    if (/calc\([^)]*\*\s*(?:#\{\$n-|var\(--wot-n-)/.test(line)) report('calc-var-mul', n, line)
    if (/flex-wrap\s*:\s*wrap\b/.test(line)) report('flex-wrap-grid', n, line)
  })
  auditClipping(lines, report)
}

function auditVue(raw, file, report) {
  const { descriptor, errors } = parse(raw, { filename: file })
  if (errors.length) throw new Error(`${file}: ${errors.join('\n')}`)
  // 只认对象键与下标，避免把 JS 注释、说明文字或字符串里的样例当作样式。
  function inspectWidth(ast, startLine) {
    walk(ast, {
      enter(node) {
        const key = node.type === 'ObjectProperty' ? node.key : node.type === 'MemberExpression' ? node.property : null
        if (key?.type === 'StringLiteral' && key.value === 'min-width') {
          report('inline-min-width', startLine + key.loc.start.line - 1)
        }
      }
    })
  }
  for (const block of [descriptor.script, descriptor.scriptSetup]) {
    if (!block) continue
    const ast = babelParse(block.content, { sourceFilename: file, sourceType: 'module', plugins: ['typescript'] })
    inspectWidth(ast, block.loc.start.line)
  }
  function visit(node) {
    for (const prop of node.props ?? []) {
      if (prop.name !== 'bind' || !prop.arg?.isStatic || prop.arg.content !== 'style') continue
      const ast = prop.exp?.ast
      if (!ast) continue // 简单标识符不是字符串字面量
      const startLine = prop.exp.loc.start.line
      if (ast.type === 'StringLiteral' || ast.type === 'TemplateLiteral') {
        report('string-style', startLine + ast.loc.start.line - 1)
      }
      inspectWidth(ast, startLine)
    }
    node.children?.forEach(visit)
  }
  if (descriptor.template?.ast) visit(descriptor.template.ast)
}

export function auditFile(file, raw) {
  const findings = []
  const lines = raw.split('\n')
  function report(rule, line, snippet = lines[line - 1]) {
    // audit-ignore 只影响当前文件的本行和下一行，包括 flex-wrap。
    if (lines[line - 1].includes('audit-ignore') || lines[line - 2]?.includes('audit-ignore')) return
    findings.push({
      rule,
      severity: RULES[rule].severity,
      file: relative(ROOT, file).replace(/\\/g, '/'),
      line,
      snippet: snippet.trim().slice(0, 120)
    })
  }
  if (file.endsWith('.scss')) auditScss(raw, report)
  if (file.endsWith('.vue')) auditVue(raw, file, report)
  return findings
}

function audit(root) {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const file = join(root, entry.name)
    if (entry.isDirectory()) return audit(file)
    if (!/\.(scss|vue)$/.test(file)) return []
    return auditFile(file, readFileSync(file, 'utf8'))
  })
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const findings = LOCAL_ROOTS.flatMap(audit)
  findings.sort((a, b) => (a.severity === b.severity ? a.file.localeCompare(b.file) : a.severity === 'error' ? -1 : 1))
  const error = findings.filter((f) => f.severity === 'error').length
  const warn = findings.length - error
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ total: findings.length, error, warn, findings }, null, 2))
  } else {
    const wrapFiles = new Set()
    let lastRule = ''
    for (const f of findings) {
      if (f.rule === 'flex-wrap-grid') wrapFiles.add(f.file.split('/').find((part) => part.startsWith('wd-')) ?? f.file)
      if (f.rule !== lastRule) {
        console.log(`\n── ${f.rule} [${f.severity}] — ${RULES[f.rule].msg}`)
        lastRule = f.rule
      }
      console.log(`   ${f.file}:${f.line}  ${f.snippet}`)
    }
    console.log(`\n合计 ${findings.length} 条（error ${error} / warn ${warn}）`)
    if (wrapFiles.size) console.log(`涉及 flex-wrap 的组件：${[...wrapFiles].join(' ')}`)
  }
  if (error && !process.argv.includes('--warn-only')) process.exitCode = 1
}
