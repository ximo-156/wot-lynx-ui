/** Runtime prop extraction for this project. No upstream component library is loaded. */
import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/** 门面包的 src（合成 prop 样本的落地处；组件已多包化，见 LOCAL_ROOTS） */
export const LOCAL = join(ROOT, 'packages/ui/src')

/**
 * 组件包清单（ADR-023 域包拆分后）。组件不再集中在 packages/ui/src 两个根，
 * 而是分布在多个包；本脚本与 test/helpers/component-roots.ts 都只读
 * docs/architecture/packages.json 这一份声明。
 */
const PACKAGES_MANIFEST = JSON.parse(
  readFileSync(join(ROOT, 'docs/architecture/packages.json'), 'utf8')
).packages

/** 全部组件包的 src 根（基础件包 / 域包 / 门面） */
export const LOCAL_ROOTS = PACKAGES_MANIFEST.filter((p) => p.componentRoot).map((p) =>
  join(ROOT, p.dir, p.componentRoot)
)
/** 中立层包（@wot-lynx/core）的 src 根——prop 依赖图的解析目标 */
const CORE_ROOT = join(ROOT, 'packages/core/src')
/** 本地 prop 加载的完整作用域：全部组件包 + 中立层（供测试与 auditProps 共用） */
export const ALL_LOCAL_ROOTS = [...LOCAL_ROOTS, CORE_ROOT]
/** 包名 → src 根，供 scopedRequire 解析 @wot-lynx/* 说明符 */
const PKG_SRC_BY_NAME = new Map(
  PACKAGES_MANIFEST.map((p) => [p.name, join(ROOT, p.dir, 'src')])
)

export const CLOCK = '2024-07-15T12:00:00.000Z'
const require = createRequire(join(ROOT, 'packages/ui/package.json'))
const ts = require('typescript')
const own = (value, name) => Object.prototype.hasOwnProperty.call(value, name)
const slash = (value) => value.split(sep).join('/')
const typeNames = new Map([String, Number, Boolean, Array, Object, Function, Date, Symbol, BigInt, RegExp].map((type) => [type, type.name]))

// Local-calendar constructors/getters are deliberately UTC so fixtures are
// stable across machines/time zones. No host Date or global clock is patched.
function fixedDate(clock) {
  const epoch = Date.parse(clock)
  if (!Number.isFinite(epoch)) throw new Error(`Invalid audit clock: ${clock}`)
  return class AuditDate extends Date {
    constructor(...args) {
      if (!args.length) super(epoch)
      else if (args.length > 1) super(Date.UTC(...args))
      else super(args[0])
    }
    static now() { return epoch }
    getFullYear() { return this.getUTCFullYear() }
    getMonth() { return this.getUTCMonth() }
    getDate() { return this.getUTCDate() }
    getDay() { return this.getUTCDay() }
    getHours() { return this.getUTCHours() }
    getMinutes() { return this.getUTCMinutes() }
    getSeconds() { return this.getUTCSeconds() }
    getMilliseconds() { return this.getUTCMilliseconds() }
    getTimezoneOffset() { return 0 }
  }
}

function vueMock() {
  const ref = (value) => ({ value })
  const helpers = {
    ref, shallowRef: ref, reactive: (value) => value, shallowReactive: (value) => value,
    readonly: (value) => value, shallowReadonly: (value) => value, toRaw: (value) => value,
    markRaw: (value) => value, unref: (value) => value && own(value, 'value') ? value.value : value,
    computed: (getter) => ({ get value() { return typeof getter === 'function' ? getter() : getter.get() } }),
    inject: (_key, fallback) => fallback, provide: () => {},
    getCurrentInstance: () => null, defineComponent: (options) => options,
    onMounted: () => {}, onBeforeMount: () => {}, onUnmounted: () => {}, onBeforeUnmount: () => {},
    onActivated: () => {}, onDeactivated: () => {}, watch: () => () => {}, watchEffect: () => () => {},
    nextTick: (callback) => Promise.resolve().then(callback),
    isRef: (value) => Boolean(value && own(value, 'value')), isVNode: () => false
  }
  return new Proxy(helpers, {
    get(target, key) {
      if (key === '__esModule') return true
      if (!own(target, key)) throw new Error(`Unverified Vue helper requested by prop dependency: ${String(key)}`)
      return target[key]
    }
  })
}

export function canonicalFunction(fn) {
  const source = typeof fn === 'string' ? fn : Function.prototype.toString.call(fn)
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, source)
  const tokens = []
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (token === ts.SyntaxKind.GreaterThanToken) token = scanner.reScanGreaterToken()
    tokens.push(token === ts.SyntaxKind.StringLiteral ? JSON.stringify(scanner.getTokenValue()) : scanner.getTokenText())
  }
  return tokens.join(' ')
}

export function createScopedLoader(sourceRoot, { clock = CLOCK, extraRoots = [], allowVue = false } = {}) {
  // 作用域是「根集合」而非单根：组件的 types.ts 分布在多个包，
  // 且依赖图会经 @wot-lynx/core 跨包。任一根内即合法。
  const scopes = [sourceRoot, ...extraRoots]
    .filter((root) => existsSync(root))
    .map((root) => realpathSync(root))
  const DateType = fixedDate(clock)
  typeNames.set(DateType, 'Date')
  const context = vm.createContext({
    String, Number, Boolean, Array, Object, Function, Date: DateType, Symbol, BigInt, RegExp,
    Map, Set, WeakMap, WeakSet, Promise, Math, JSON, console
  })
  const cache = new Map()
  const vue = vueMock()
  function checked(file) {
    const absolute = realpathSync(file)
    if (extname(absolute) !== '.ts') {
      throw new Error(`Prop loader refused a module outside its .ts scope: ${absolute}`)
    }
    const inScope = scopes.some((root) => {
      const rel = relative(root, absolute)
      return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
    })
    if (!inScope) {
      throw new Error(`Prop loader refused a module outside its .ts scope: ${absolute}`)
    }
    return absolute
  }
  function scopedRequire(specifier, parent) {
    if (specifier === 'vue-lynx' || (allowVue && specifier === 'vue')) return vue
    let base
    if (specifier.startsWith('.')) {
      base = resolve(dirname(parent), specifier)
    } else {
      // 包名说明符（@wot-lynx/core/common/props、@wot-lynx/primitives/wd-x/types）
      const match = specifier.match(/^(@wot-lynx\/[^/]+)\/(.+)$/)
      const srcRoot = match && PKG_SRC_BY_NAME.get(match[1])
      if (!srcRoot) throw new Error(`Prop loader refused external dependency ${specifier} in ${parent}`)
      base = join(srcRoot, match[2])
    }
    const candidates = extname(base) ? [base] : [base + '.ts', join(base, 'index.ts')]
    const file = candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile())
    if (!file) throw new Error(`Cannot resolve prop dependency ${specifier} in ${parent}`)
    return load(file)
  }
  function evaluate(source, file) {
    const { outputText, diagnostics } = ts.transpileModule(source, {
      fileName: file,
      reportDiagnostics: true,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, verbatimModuleSyntax: false }
    })
    const errors = diagnostics?.filter((item) => item.category === ts.DiagnosticCategory.Error) || []
    if (errors.length) throw new Error(`${file}: ${errors.map((item) => ts.flattenDiagnosticMessageText(item.messageText, '\n')).join('; ')}`)
    const module = { exports: {} }
    // Passing scoped require into the wrapper does not touch Node's loader.
    const wrapper = new vm.Script(`(function(exports, require, module) {\n${outputText}\n})`, { filename: file })
      .runInContext(context, { timeout: 5000 })
    wrapper(module.exports, (specifier) => scopedRequire(specifier, file), module)
    return module.exports
  }
  function load(file) {
    const absolute = checked(file)
    if (cache.has(absolute)) return cache.get(absolute)
    // Prop dependency graphs should be acyclic. Do not silently return partial
    // exports on a cycle and pretend the affected props were covered.
    cache.set(absolute, new Proxy({}, { get() { throw new Error(`Cyclic prop dependency: ${absolute}`) } }))
    try {
      const exports = evaluate(readFileSync(absolute, 'utf8'), absolute)
      cache.set(absolute, exports)
      return exports
    } catch (error) { cache.delete(absolute); throw error }
  }
  return { load, evaluate, scopes }
}

function valueSnapshot(value, seen = new Set()) {
  if (value === undefined) return { $type: 'undefined' }
  if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return { $type: 'number', value: Object.is(value, -0) ? '-0' : String(value) }
  if (typeof value === 'bigint') return { $type: 'bigint', value: String(value) }
  if (typeof value === 'symbol') return { $type: 'symbol', value: value.description ?? null }
  if (typeof value === 'function') return { $type: 'function', source: canonicalFunction(value) }
  if (value === null || typeof value !== 'object') return value
  if (seen.has(value)) throw new Error('Cyclic default value is unverified')
  seen.add(value)
  try {
    if (Array.isArray(value)) return value.map((item) => valueSnapshot(item, seen))
    if (Object.prototype.toString.call(value) === '[object Date]') return { $type: 'Date', value: value.toISOString() }
    if (Object.prototype.toString.call(value) === '[object RegExp]') return { $type: 'RegExp', source: value.source, flags: value.flags }
    if (Object.prototype.toString.call(value) !== '[object Object]') throw new Error(`Unverified default value: ${Object.prototype.toString.call(value)}`)
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, valueSnapshot(value[key], seen)]))
  } finally { seen.delete(value) }
}

function constructorSnapshot(type) {
  if (type == null) return null // Vue's unrestricted/unspecified runtime type.
  const types = Array.isArray(type) ? type : [type]
  return types.map((constructor) => {
    if (constructor === null) return null // Nullable union, distinct from unrestricted type: null.
    const name = typeNames.get(constructor)
    if (!name) throw new Error(`Unverified runtime prop constructor: ${String(constructor)}`)
    return name
  })
}

export function snapshotProps(props) {
  if (!props || typeof props !== 'object' || Array.isArray(props)) throw new Error('Expected a runtime props object')
  return Object.fromEntries(Object.keys(props).sort().map((name) => {
    const raw = props[name]
    const options = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : { type: raw }
    const type = constructorSnapshot(options.type)
    let defaultValue = { kind: 'absent' }
    if (own(options, 'default')) {
      const value = options.default
      if (typeof value !== 'function') defaultValue = { kind: 'value', value: valueSnapshot(value) }
      else if (options.type === Function || options.skipFactory === true) defaultValue = { kind: 'function', source: canonicalFunction(value) }
      else defaultValue = { kind: 'factory', source: canonicalFunction(value), value: valueSnapshot(value(Object.create(null))) }
    }
    if (options.validator != null && typeof options.validator !== 'function') throw new Error(`${name}: non-function validator is unverified`)
    return [name, {
      type, required: options.required === true, default: defaultValue,
      validator: options.validator == null ? null : canonicalFunction(options.validator)
    }]
  }))
}

export function propsModule(directory, loader) {
  for (const basename of ['types.ts', 'type.ts']) {
    const file = join(directory, basename)
    if (!existsSync(file)) continue
    const exports = Object.entries(loader.load(file)).filter(([name, value]) => /props$/i.test(name) && value && typeof value === 'object')
    if (exports.length > 1) throw new Error(`${file}: ambiguous runtime props exports: ${exports.map(([name]) => name).join(', ')}`)
    if (exports.length) return { source: slash(relative(loader.scopes[0], file)), exportName: exports[0][0], props: snapshotProps(exports[0][1]) }
  }
  return null
}

// SFC fallback evaluates ONLY the prop expression and its dependency closure,
// not component setup. This covers baseProps users with no exported props (e.g.
// sticky-box) and components without an exported runtime props object.
export function sfcProps(file, loader) {
  const { parse } = require('vue/compiler-sfc')
  const source = readFileSync(file, 'utf8').replace(/<script\b[^>]*\bmodule\s*=\s*['"][^'"]+['"][^>]*>[\s\S]*?<\/script>/g, '')
  const { descriptor, errors } = parse(source, { filename: file })
  if (errors.length) throw new Error(`${file}: ${errors.map(String).join('; ')}`)
  const script = [descriptor.script?.content, descriptor.scriptSetup?.content].filter(Boolean).join('\n')
  const ast = ts.createSourceFile(file + '.ts', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const definitions = new Map()
  const imports = new Map()
  const expressions = []
  const optionExpressions = []
  function walk(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'defineProps') {
      if (!node.arguments.length) throw new Error(`${file}: type-only defineProps requires a compiler-derived runtime contract; unverified`)
      expressions.push(node.arguments[0])
    }
    if (ts.isPropertyAssignment(node) && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) && node.name.text === 'props') optionExpressions.push(node.initializer)
    ts.forEachChild(node, walk)
  }
  for (const statement of ast.statements) {
    if (ts.isImportDeclaration(statement)) {
      const clause = statement.importClause
      if (clause?.name) imports.set(clause.name.text, statement)
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) clause.namedBindings.elements.forEach((item) => imports.set(item.name.text, statement))
      if (clause?.namedBindings && ts.isNamespaceImport(clause.namedBindings)) imports.set(clause.namedBindings.name.text, statement)
    }
    if (ts.isVariableStatement(statement)) statement.declarationList.declarations.forEach((item) => { if (ts.isIdentifier(item.name)) definitions.set(item.name.text, statement) })
    if (ts.isFunctionDeclaration(statement) && statement.name) definitions.set(statement.name.text, statement)
    walk(statement)
  }
  if (!expressions.length) expressions.push(...optionExpressions)
  if (!expressions.length) return { source: slash(relative(loader.scopes[0], file)), exportName: null, props: {} }
  if (expressions.length !== 1) throw new Error(`${file}: ambiguous SFC props expressions; unverified`)
  const needed = new Set()
  function dependencies(node) {
    if (ts.isTypeNode(node)) return
    if (ts.isIdentifier(node)) {
      const statement = imports.get(node.text) || definitions.get(node.text)
      if (statement && !needed.has(statement)) { needed.add(statement); dependencies(statement) }
    }
    ts.forEachChild(node, dependencies)
  }
  dependencies(expressions[0])
  const declarations = [...needed].sort((a, b) => a.pos - b.pos).map((node) => node.getText(ast)).join('\n')
  const exports = loader.evaluate(`${declarations}\nexport const auditProps = ${expressions[0].getText(ast)};`, file + '.ts')
  return { source: slash(relative(loader.scopes[0], file)), exportName: 'defineProps/SFC', props: snapshotProps(exports.auditProps) }
}

export function componentContract(directory, loader, name = directory.split(sep).at(-1)) {
  const fromTypes = propsModule(directory, loader)
  if (fromTypes) return fromTypes
  const file = join(directory, `${name}.vue`)
  if (!existsSync(file)) throw new Error(`No runtime prop definition or SFC in ${directory}`)
  return sfcProps(file, loader)
}
