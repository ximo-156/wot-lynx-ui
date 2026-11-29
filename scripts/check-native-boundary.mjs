/** Guard the production Vue Lynx dependency boundary independently of reference libraries. */
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT } from './lib/runtime-props.mjs'

const require = createRequire(join(ROOT, 'packages/ui/package.json'))
const ts = require('typescript')
const { parse } = require('vue/compiler-sfc')
const manifest = JSON.parse(readFileSync(join(ROOT, 'docs/architecture/packages.json'), 'utf8')).packages
const forbidden = /^(?:wot-ui|wot-design-uni|@wot-ui\/[^/]+|@dcloudio\/[^/]+)(?:\/|$)|(?:^|[/\\])\.wot-ref(?:[/\\]|$)/
const domRuntime = /^(?:vue|@vue\/runtime-dom)(?:\/|$)/

export function inspectModule(source, file) {
  let script = source
  if (file.endsWith('.vue')) {
    const { descriptor, errors } = parse(source, { filename: file })
    if (errors.length) return errors.map((error) => `${file}: ${String(error)}`)
    script = [descriptor.script?.content, descriptor.scriptSetup?.content].filter(Boolean).join('\n')
  }
  const problems = []
  for (const dependency of ts.preProcessFile(script, true, true).importedFiles) {
    const name = dependency.fileName
    if (forbidden.test(name)) problems.push(`${file}: reference/platform dependency is forbidden: ${name}`)
    if (domRuntime.test(name)) problems.push(`${file}: production framework imports must use vue-lynx: ${name}`)
  }
  return problems
}

export function inspectDependencies(pkg, label) {
  return ['dependencies', 'peerDependencies', 'optionalDependencies'].flatMap((field) =>
    Object.keys(pkg[field] ?? {}).filter((name) => {
      // Source-distributed SFCs keep the existing Vue compiler/tooling peer.
      // This permits no DOM imports; actual runtime dependencies remain forbidden.
      const toolingPeer = field === 'peerDependencies' && name === 'vue'
      return forbidden.test(name) || (domRuntime.test(name) && !toolingPeer)
    }).map((name) => `${label}: forbidden ${field}: ${name}`))
}

export function checkNativeBoundary() {
  const problems = []
  let modules = 0
  for (const pkg of manifest) {
    const packageFile = join(ROOT, pkg.dir, 'package.json')
    problems.push(...inspectDependencies(JSON.parse(readFileSync(packageFile, 'utf8')), pkg.name))
    function walk(directory) {
      for (const item of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, item.name)
        if (item.isDirectory()) walk(path)
        else if (/\.(?:[cm]?[jt]s|vue)$/.test(item.name)) {
          modules++
          problems.push(...inspectModule(readFileSync(path, 'utf8'), relative(ROOT, path)))
        }
      }
    }
    walk(join(ROOT, pkg.dir, pkg.src))
  }
  if (problems.length) throw new Error(problems.join('\n'))
  return { packages: manifest.length, modules }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const result = checkNativeBoundary()
    console.log(`Vue Lynx production boundary: ${result.packages} packages, ${result.modules} modules checked.`)
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
