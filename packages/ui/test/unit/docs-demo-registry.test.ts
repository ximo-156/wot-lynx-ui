import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { componentLoader } from '../../../../docs/.vitepress/theme/demo-registry'

const meta = JSON.parse(readFileSync(fileURLToPath(new URL('../../meta.json', import.meta.url)), 'utf8'))

describe('document preview component discovery', () => {
  it.each(Object.keys(meta))('%s resolves from the actual component package', (name) => {
    expect(componentLoader(name.replace(/^wd-/, ''))).toBeTypeOf('function')
  })

  it('does not resolve unknown or nested helper components as public previews', () => {
    expect(componentLoader('not-a-component')).toBeUndefined()
    expect(componentLoader('calendar-panel')).toBeUndefined()
  })
})
