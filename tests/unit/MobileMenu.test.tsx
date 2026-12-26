import { cleanup, render, screen } from '@solidjs/testing-library'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MobileMenu } from '../../src/components/header/MobileMenu'
import {
  isMobileMenuOpen,
  setIsMobileMenuOpen,
} from '../../src/signals/mobileMenu'

afterEach(() => {
  cleanup()
  setIsMobileMenuOpen(false)
})

beforeEach(() => {
  setIsMobileMenuOpen(false)
})

describe('MobileMenu', () => {
  it('ignores pointer events inside the menu and closes on outside events', () => {
    render(() => (
      <MobileMenu menuItems={[{ href: '/en/products/', title: 'Products' }]} />
    ))
    setIsMobileMenuOpen(true)

    screen
      .getByRole('menuitem')
      .dispatchEvent(new Event('pointerdown', { bubbles: true }))

    expect(isMobileMenuOpen()).toBe(true)

    document.dispatchEvent(new Event('pointerdown'))

    expect(isMobileMenuOpen()).toBe(false)
  })

  it('removes its document listener when unmounted', () => {
    const { unmount } = render(() => (
      <MobileMenu menuItems={[{ href: '/en/products/', title: 'Products' }]} />
    ))
    unmount()
    setIsMobileMenuOpen(true)

    document.dispatchEvent(new Event('pointerdown'))

    expect(isMobileMenuOpen()).toBe(true)
  })
})
