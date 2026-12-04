import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { COMPONENT_ROOTS } from '../helpers/component-roots'

const REPO = fileURLToPath(new URL('../../../..', import.meta.url))
const AUDIT = join(REPO, 'scripts/design-audit.mjs')
const FIXTURE_STYLE = 'packages/ui-display/src/wd-probe/index.scss'
const THEME = 'packages/core/src/styles/theme'
const BASE = `${THEME}/base/color.scss`
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function write(root: string, file: string, contents: string) {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, contents)
}

function theme(bg: string, fg: string) {
  return `@mixin mode {
    --wot-filled-oppo: ${bg};
    --wot-filled-bottom: ${bg};
    --wot-text-main: ${fg};
    --wot-text-secondary: ${fg};
    --wot-text-auxiliary: ${fg};
    --wot-text-placeholder: ${fg};
    --wot-icon-main: ${fg};
    --wot-icon-secondary: ${fg};
    --wot-icon-auxiliary: ${fg};
    --wot-text-white: var(--wot-test-white);
    --wot-primary-solid: var(--wot-test-solid);
    --wot-primary-solid-clicked: #112;
    --wot-success-solid: #063;
    --wot-success-solid-clicked: var(--wot-extension-solid, #000f);
    --wot-danger-solid: #a21e1e;
    --wot-danger-solid-clicked: #811919;
    --wot-warning-solid: #864200;
    --wot-warning-solid-clicked: #643100;
  }`
}

function fixture(scss?: string) {
  const root = mkdtempSync(join(tmpdir(), 'wot-design-audit-'))
  tempDirs.push(root)
  write(root, 'docs/architecture/packages.json', JSON.stringify({ packages: [
    { name: '@wot-lynx/core', dir: 'packages/core', src: 'src', componentRoot: null },
    { name: '@wot-lynx/ui-display', dir: 'packages/ui-display', componentRoot: 'src', layer: 'components' }
  ] }))
  write(root, BASE, 'page { --wot-test-white: #fff; --wot-test-solid: #333333FF; }')
  write(root, `${THEME}/light.scss`, theme('#fff', '#111'))
  write(root, `${THEME}/dark.scss`, theme('#181818', '#eee'))
  if (scss !== undefined) write(root, FIXTURE_STYLE, scss)
  return root
}

type Finding = { rule: string; severity: string; file: string; line: number; message: string; isNew: boolean }
type Report = {
  scanned: { files: number; tokens: number; roots: Record<string, number>; contrastPairs: Record<string, number> }
  findings: Finding[]
}

function run(cwd: string, rules: string) {
  const result = spawnSync(process.execPath, [AUDIT, '--json', '--strict', '--only', rules], {
    cwd, encoding: 'utf8', timeout: 10_000
  })
  if (result.error) throw result.error
  return { ...result, report: result.stdout.trim() ? JSON.parse(result.stdout) as Report : null }
}

describe('设计规范审计 CLI', () => {
  it('真实仓库逐一覆盖声明的组件根和两种主题，而非只扫门面包', () => {
    const { status, report } = run(REPO, 'D001,D011,D012')
    const counts = Object.fromEntries(COMPONENT_ROOTS.map(({ dir }) => [
      relative(REPO, dir).replace(/\\/g, '/'),
      readdirSync(dir, { withFileTypes: true, recursive: true }).filter((file) =>
        file.isFile() && file.name.endsWith('.scss')
      ).length
    ]))
    expect(status, JSON.stringify(report?.findings)).toBe(0)
    expect(report?.scanned.roots).toEqual(counts)
    expect(report?.scanned.files).toBe(Object.values(counts).reduce((total, count) => total + count, 0))
    expect(report?.scanned.files).toBeGreaterThan(100)
    expect(report?.scanned.tokens).toBeGreaterThan(100)
    expect(report?.scanned.contrastPairs).toEqual({ light: 22, dark: 22 })
    const touch = report?.findings.filter(({ rule }) => rule === 'D011') ?? []
    expect(touch).toContainEqual(expect.objectContaining({
      severity: 'warn', message: '--wot-button-height-medium = 40px'
    }))
    expect(touch.some(({ message }) => /button-height-(mini|small)/.test(message))).toBe(false)
  })

  it('声明的根没有 CSS 时失败，而不是返回 0 个问题', () => {
    const { status, stderr, report } = run(fixture(), 'D001')
    expect(status).toBe(1)
    expect(stderr).toContain('packages/ui-display/src 未扫描到组件 SCSS')
    expect(report).toBeNull()
  })

  it('只有注释、没有真实主题令牌时失败', () => {
    const root = fixture('.demo { color: red; }')
    write(root, BASE, '/*\npage { --wot-fake: #fff; }\n*/\n// --wot-other-fake: #000;')
    const { status, stderr, report } = run(root, 'D012')
    expect(status).toBe(1)
    expect(stderr).toContain(`${THEME}/base 未扫描到主题令牌`)
    expect(report).toBeNull()
  })

  it('只报回退链无解的令牌，排除真实 local 声明和已 include 的 mixin', () => {
    const root = fixture(`@use 'styles/mixin/mixin.scss' as shape;
.demo {
  @include shape.outer;
  --wot-local: 2px;
  width: calc(var(--wot-local) + var(--wot-from-mixin));
  color: var(--wot-add-on, var(--wot-another-add-on, rgb(0, 0, 0)));
  padding: var(--wot-user-padding, 4px);
  margin: var(--wot-base-extension, var(--wot-test-solid));
  content: 'var(--wot-not-a-reference)';
  /* color: var(--wot-in-a-comment); */
  background: var(--wot-missing-color);
  box-shadow: var(--wot-broken-fallback, var(--wot-still-missing));
}`)
    write(root, 'packages/core/src/styles/mixin/_mixin.scss', `
@mixin inner { --wot-from-mixin: 3px; }
@mixin outer { @include inner; }
`)
    const unrelated = 'packages/ui-display/src/wd-other/index.scss'
    write(root, unrelated, '.other { width: var(--wot-from-mixin); }')
    const { status, report } = run(root, 'D001')
    expect(status).toBe(1)
    expect(report?.findings).toEqual([
      expect.objectContaining({ file: unrelated, line: 1, message: '--wot-from-mixin' }),
      expect.objectContaining({ file: FIXTURE_STYLE, line: 11, message: '--wot-missing-color' }),
      expect.objectContaining({ file: FIXTURE_STYLE, line: 12, message: '--wot-broken-fallback' })
    ])
  })

  it('报告实际文件路径，同时命中旧逻辑路径 baseline', () => {
    const root = fixture('.demo { color: var(--wot-known-legacy-issue); }')
    write(root, 'docs/design/audit-baseline.json', JSON.stringify({
      'D001|components/wd-probe/index.scss|--wot-known-legacy-issue': true
    }))
    const { status, report } = run(root, 'D001')
    expect(status).toBe(0)
    expect(report?.findings).toEqual([expect.objectContaining({ file: FIXTURE_STYLE, isNew: false })])
  })

  it('亮暗分别解析语义配色；把暗色的图标和按压实心底调坏即严格失败', () => {
    const root = fixture('.demo { color: var(--wot-text-main); }')
    const dark = theme('#181818', '#eee')
    const file = `${THEME}/dark.scss`
    const good = run(root, 'D012')
    expect(good.status, JSON.stringify(good.report?.findings)).toBe(0)
    expect(good.report?.scanned.contrastPairs).toEqual({ light: 22, dark: 22 })
    write(root, file, dark
      .replace('--wot-icon-auxiliary: #eee;', '--wot-icon-auxiliary: #252525;')
      .replace('--wot-primary-solid-clicked: #112;', '--wot-primary-solid-clicked: var(--wot-test-white);'))
    const bad = run(root, 'D012')
    expect(bad.status).toBe(1)
    expect(bad.report?.findings).toHaveLength(3)
    expect(bad.report?.findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ file, rule: 'D012', message: expect.stringMatching(/^icon-auxiliary \/ filled-oppo = /) }),
      expect.objectContaining({ file, rule: 'D012', message: 'text-white / primary-solid-clicked = 1.00:1' })
    ]))
  })

  it('必要的模式令牌缺失时报告不可计算，不能借用另一模式同名令牌', () => {
    const root = fixture('.demo { color: var(--wot-text-main); }')
    const file = `${THEME}/dark.scss`
    write(root, file, theme('#181818', '#eee').replace('--wot-danger-solid: #a21e1e;', ''))
    const { status, report } = run(root, 'D012')
    expect(status).toBe(1)
    expect(report?.scanned.contrastPairs).toEqual({ light: 22, dark: 21 })
    expect(report?.findings).toEqual([expect.objectContaining({ file, message: 'text-white / danger-solid 无法计算' })])
  })
})
