import { describe, expect, it } from 'vitest'
import { EMPTY_WHITELIST, isWhitelisted, toWhitelist } from '../src/lib/whitelist'

describe('toWhitelist', () => {
  it('turns a package list into a lookup set', () => {
    const whitelist = toWhitelist(['com.android.settings', 'com.android.dialer'])
    expect(whitelist.has('com.android.settings')).toBe(true)
    expect(whitelist.has('com.android.dialer')).toBe(true)
    expect(whitelist.has('com.instagram.android')).toBe(false)
  })

  it('dedupes repeated packages', () => {
    const whitelist = toWhitelist(['a.b.c', 'a.b.c'])
    expect(whitelist.size).toBe(1)
  })

  it('is empty for an empty list', () => {
    expect(toWhitelist([]).size).toBe(0)
  })
})

describe('isWhitelisted', () => {
  it('returns true when the package is in the whitelist', () => {
    expect(isWhitelisted('com.android.settings', toWhitelist(['com.android.settings']))).toBe(true)
  })

  it('returns false when the package is not in the whitelist', () => {
    expect(isWhitelisted('com.instagram.android', toWhitelist(['com.android.settings']))).toBe(
      false,
    )
  })

  it('returns false for apps without a package name', () => {
    expect(isWhitelisted(undefined, toWhitelist(['com.android.settings']))).toBe(false)
    expect(isWhitelisted(undefined, EMPTY_WHITELIST)).toBe(false)
  })
})
