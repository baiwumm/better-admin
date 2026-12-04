import { afterEach, describe, expect, it } from 'vitest'

import { clearDemoVtAttribute } from '../use-demo-theme-animation'

describe('clearDemoVtAttribute', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme-demo-vt')
  })

  it('摘除演示转场临时属性且不影响其他 html 属性', () => {
    document.documentElement.setAttribute('data-theme-demo-vt', '')
    document.documentElement.setAttribute('data-route-transition', 'glide')

    clearDemoVtAttribute()

    expect(document.documentElement.hasAttribute('data-theme-demo-vt')).toBe(
      false
    )
    expect(
      document.documentElement.getAttribute('data-route-transition')
    ).toBe('glide')
  })
})
