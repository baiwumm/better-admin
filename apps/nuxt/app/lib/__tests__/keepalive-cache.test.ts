import { describe, expect, it } from 'vitest'

import {
  MAX_COMPONENT_NAME_CACHE,
  limitComponentNames,
  normalizeComponentNames,
  pruneComponentNames,
  rememberComponentName
} from '@/lib/keepalive-cache'

describe('normalizeComponentNames', () => {
  it('过滤非法持久化数据', () => {
    expect(
      normalizeComponentNames({
        '/': 'index',
        '/account': 42,
        'bad': null,
        '/settings/users': 'users'
      })
    ).toEqual({ '/': 'index', '/settings/users': 'users' })
    expect(normalizeComponentNames(null)).toEqual({})
    expect(normalizeComponentNames([])).toEqual({})
  })
})

describe('limitComponentNames', () => {
  it('按最近访问顺序保留末尾条目', () => {
    expect(
      limitComponentNames({ '/a': 'a', '/b': 'b', '/c': 'c' }, 2)
    ).toEqual({ '/b': 'b', '/c': 'c' })
  })

  it('默认上限为 200 条', () => {
    const names = Object.fromEntries(
      Array.from({ length: 205 }, (_, index) => [`/${index}`, `page-${index}`])
    )

    expect(Object.keys(limitComponentNames(names))).toHaveLength(
      MAX_COMPONENT_NAME_CACHE
    )
    expect(limitComponentNames(names)['/204']).toBe('page-204')
    expect(limitComponentNames(names)['/0']).toBeUndefined()
  })
})

describe('pruneComponentNames', () => {
  it('标签关闭后删除无对应路径的映射', () => {
    expect(
      pruneComponentNames(
        { '/': 'index', '/notices/1': 'detail', '/account': 'account' },
        ['/', '/account']
      )
    ).toEqual({ '/': 'index', '/account': 'account' })
  })
})

describe('rememberComponentName', () => {
  it('已有访问条目移到末尾并更新组件名', () => {
    expect(
      rememberComponentName(
        { '/': 'index', '/account': 'account', '/settings/users': 'users' },
        '/account',
        'profile'
      )
    ).toEqual({
      '/': 'index',
      '/settings/users': 'users',
      '/account': 'profile'
    })
  })

  it('新条目超限时淘汰最久未访问项', () => {
    const names = Object.fromEntries(
      Array.from({ length: MAX_COMPONENT_NAME_CACHE }, (_, index) => [
        `/${index}`,
        `page-${index}`
      ])
    )
    const next = rememberComponentName(names, '/new', 'new-page')

    expect(Object.keys(next)).toHaveLength(MAX_COMPONENT_NAME_CACHE)
    expect(next['/0']).toBeUndefined()
    expect(next['/new']).toBe('new-page')
  })
})
