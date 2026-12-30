import { expect, test } from './fixtures'
import { setGrade } from './climbing-filter'

test(
  'overlays route results without shifting the guide or sector controls',
  { tag: '@mobile-smoke' },
  async ({ page }) => {
    for (const [path, content] of [
      ['/en/climbing-guide/', '#guide-map'],
      ['/en/climbing-guide/blue-wheel/', '[data-grade-controls]'],
    ]) {
      await page.goto(path)
      const search = page.getByRole('searchbox')
      const results = page.getByRole('search').getByRole('list')
      const contentTop = () => {
        return page.locator(content).evaluate((element) => {
          return element.getBoundingClientRect().top + window.scrollY
        })
      }
      await expect(search).toBeVisible()
      const initialTop = await contentTop()
      await search.fill('ext.')
      await expect(results).toBeVisible()
      expect(await contentTop()).toBeCloseTo(initialTop, 0)
      expect(
        await results.evaluate((list) => list.scrollHeight > list.clientHeight),
      ).toBe(true)

      await page.getByRole('heading', { level: 1 }).click()
      await expect(results).toBeHidden()
      await search.click()
      await expect(results).toBeVisible()
      await search.fill('no such route')
      await expect(
        page.getByText('No routes found. Try another name.'),
      ).toBeVisible()
      expect(await contentTop()).toBeCloseTo(initialTop, 0)
    }
  },
)

test('treats the route dropdown as one Tab stop', async ({ page }) => {
  await page.goto('/en/climbing-guide/zaslona/')
  const search = page.getByRole('searchbox')
  const results = page.getByRole('search').getByRole('link')
  const nextControl = page.getByRole('button', { name: 'Share filters' })
  await search.fill('ext.')
  await search.press('Tab')
  await expect(results.first()).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(nextControl).toBeFocused()
  await expect(results).toHaveCount(0)

  await page.keyboard.press('Shift+Tab')
  await expect(search).toBeFocused()
  await search.press('Tab')
  await page.keyboard.press('ArrowDown')
  await expect(results.nth(1)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(search).toBeFocused()
  await search.press('Tab')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Tab')
  await expect(nextControl).toBeFocused()
})

test('wraps arrow navigation within the route results and opens with Enter', async ({
  page,
}) => {
  await page.goto('/en/climbing-guide/zaslona/')
  const search = page.getByRole('searchbox')
  const results = page.getByRole('search').getByRole('link')
  await search.fill('Dusty')
  await search.press('ArrowDown')
  await expect(results.first()).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(results.last()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(results.first()).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(search).toBeFocused()
  await search.press('ArrowUp')
  await expect(results.last()).toBeFocused()
  await page.keyboard.press('Enter')
  const selectedRoute = page.locator('#zaslona-map-route-21')
  await expect(selectedRoute).toHaveAttribute('data-pinned', '')
  await expect(selectedRoute).toBeFocused()
  await expect(selectedRoute).toHaveCSS('--route-width', '7')
  await expect(selectedRoute).toHaveCSS('outline-style', 'none')
  await expect(results).toHaveCount(0)
  await page.keyboard.press('Tab')
  const nextRoute = page.locator('#zaslona-map-route-22')
  await expect(nextRoute).toBeFocused()
  await expect(nextRoute).not.toHaveCSS('outline-style', 'none')
})

test(
  'searches all routes on the overview and only local routes in a sector',
  { tag: '@mobile-smoke' },
  async ({ page }) => {
    await page.goto('/en/climbing-guide/')
    const search = page.getByRole('searchbox', {
      name: 'Search all routes by name',
    })
    const results = page.getByRole('search').getByRole('link')
    await search.fill("don't worry")
    await expect(results).toHaveAccessibleName('10. Don’t worry Kartelejka 8a?')
    await expect(results.locator('mark')).toHaveText('Don’t worry')
    await search.fill('  DUSTY   bo  ')
    await expect(results).toHaveCount(2)
    await expect(results.first()).toHaveAccessibleName(
      '20. Dusty boy The Shelter 6c+',
    )
    await expect(results.locator('mark')).toHaveText(['Dusty bo', 'Dusty bo'])
    await expect(results.last()).toHaveAccessibleName(
      '21. Dusty boy ext. The Shelter 7c',
    )
    await results.last().locator('mark').click()
    await expect(page).toHaveURL(
      '/en/climbing-guide/zaslona/#zaslona-map-route-21',
    )
    const selectedRoute = page.locator('#zaslona-map-route-21')
    await expect(selectedRoute).toHaveAttribute('data-pinned', '')
    await expect(selectedRoute).toHaveCSS('outline-style', 'none')

    const sectorSearch = page.getByRole('searchbox', {
      name: 'Search routes in this sector',
    })
    await sectorSearch.fill("don't worry")
    await expect(
      page.getByText('No routes found. Try another name.'),
    ).toBeVisible()
    await sectorSearch.fill('тетевен')
    await expect(results).toHaveCount(1)
    await expect(results).toHaveAccessibleName('27. Teteven klan 8b')
    await expect(results.locator('mark')).toHaveText('Teteven')
    await expect(page.getByRole('search').getByRole('status')).toHaveText(
      '1 of 40 routes',
    )
    await sectorSearch.press('Escape')
    await expect(results).toHaveCount(0)
    await expect(selectedRoute).toHaveAttribute('data-pinned', '')

    await page.goto('/en/climbing-guide/#sectors')
    await search.fill('  TETEVEN')
    await expect(results).toHaveCount(3)
    await expect(page.getByRole('search').getByRole('status')).toHaveText(
      '3 of 129 routes',
    )
    await results.filter({ hasText: 'The Waterfall' }).click()
    await expect(page.locator('#the-waterfall-map-route-10')).toHaveAttribute(
      'data-pinned',
      '',
    )
    await expect(page.locator('[data-selected-info]')).toContainText(
      'Tetevenski bozhurcheta',
    )
  },
)

test('clears empty searches and opens a hidden route by keyboard in Bulgarian', async ({
  page,
}) => {
  await page.goto('/bg/climbing-guide/blue-wheel/?min=7b&max=8a')
  const search = page.getByRole('searchbox', {
    name: 'Търси маршрут в този сектор',
  })
  const noMatches = page.getByText(
    'Няма намерени маршрути. Опитай с друго име.',
  )
  await search.fill('Отряд 13')
  await expect(noMatches).toBeVisible()
  await search.fill('   ')
  await expect(noMatches).toBeHidden()
  await expect(page.getByRole('search').getByRole('link')).toHaveCount(0)
  await expect(page.locator('#blue-wheel-map-route-1')).toBeHidden()
  await search.fill('chet')
  await expect(page.getByRole('search').locator('mark')).toHaveText([
    'Чет',
    'Чет',
    'Чет',
  ])
  await search.fill('коНАН')
  await expect(page.getByRole('search').getByRole('link')).toHaveCount(3)
  await search.fill('koNAN')
  const results = page.getByRole('search').getByRole('link')
  await expect(results).toHaveCount(3)
  await expect(results.first()).toHaveAccessibleName('1. Конан 6a')
  await expect(results.first().locator('mark')).toHaveText('Конан')
  await search.press('Enter')
  await expect(page.locator('#blue-wheel-map-route-1')).toHaveAttribute(
    'data-pinned',
    '',
  )
  await expect(search).toHaveValue('')
  await expect(page.locator('[data-selected-info]')).toContainText('1. Конан')
  await expect(page.locator('#blue-wheel-route-1 a')).toHaveText('Конан')
})

test('shares filtered sectors and a pinned route with a fresh tab', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: async ({ url }: ShareData) => {
        document.body.dataset.shared = url
      },
    })
  })
  await page.goto('/en/climbing-guide/#sectors')
  await setGrade(page, 'Minimum', '6a+')
  await setGrade(page, 'Maximum', '7b+')
  await page.getByRole('button', { name: 'Share filters' }).click()
  const filtersUrl = await page.locator('body').getAttribute('data-shared')
  expect(filtersUrl).toBe(page.url())
  const gradeParams = new URL(filtersUrl!).searchParams
  expect(gradeParams.get('min')).toBe('6a+')
  expect(gradeParams.get('max')).toBe('7b+')

  const friend = await context.newPage()
  await friend.goto(filtersUrl!)
  await expect(friend.locator('#sectors')).toBeVisible()
  await expect(friend.locator('[data-grade-value]')).toHaveText(['6a+', '7b+'])
  await friend.getByRole('button', { name: 'Reset' }).click()
  await expect(friend).toHaveURL('/en/climbing-guide/#sectors')
  await setGrade(friend, 'Maximum', '6b')

  await page.getByRole('link', { name: /^The Shelter/ }).click()
  await page.locator('#zaslona-route-1 a').click()
  await page.getByRole('button', { name: 'Share route' }).click()
  const routeUrl = await page.locator('body').getAttribute('data-shared')
  expect(routeUrl).toBe(page.url())
  await friend.goto(routeUrl!)
  await expect(friend.locator('[data-grade-value]')).toHaveText(['6a+', '7b+'])
  await expect(friend.locator('#zaslona-map-route-1')).toHaveAttribute(
    'data-pinned',
    '',
  )
  await expect(friend.locator('#zaslona-route-8')).toBeHidden()
  await expect(friend.locator('[data-selected-info]')).toContainText(
    'Otryad 13',
  )
  await friend.getByRole('link', { name: 'View route' }).click()
  await expect(friend.locator('#zaslona-route-1')).toBeFocused()
  await setGrade(friend, 'Maximum', '7a')
  await expect(friend).toHaveURL(/#routes$/)
  await friend.reload()
  await expect(friend.locator('[data-grade-value]')).toHaveText(['6a+', '7a'])
  await expect(friend.locator('#zaslona-route-1')).toBeHidden()
  await friend.close()
})

test(
  'copies a Bulgarian route link without storage or a native share sheet',
  { tag: '@mobile-smoke' },
  async ({ page }) => {
    await page.addInitScript(() => {
      // Keep other storage available for the test runner's coverage data.
      for (const method of ['getItem', 'setItem'] as const) {
        const storageMethod = new Proxy(Storage.prototype[method], {
          apply: (originalMethod, storage, args) => {
            if (args[0] === 'cliffrise:grade-range') {
              throw new DOMException('Storage blocked')
            }
            return Reflect.apply(originalMethod, storage, args)
          },
        })
        Object.defineProperty(Storage.prototype, method, {
          value: storageMethod,
        })
      }
      Object.defineProperty(navigator, 'share', { value: undefined })
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (url: string) => {
            document.body.dataset.copied = url
          },
        },
      })
    })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/bg/climbing-guide/?min=7b%2B&max=7b%2B#sectors')
    await page
      .locator('#sectors')
      .getByRole('link', { name: /^Заслона/ })
      .click()
    await expect(page.locator('tbody tr:visible')).toHaveCount(2)
    await page.locator('#zaslona-route-4 a').click()
    const share = page.getByRole('button', { name: 'Сподели маршрута' })
    await share.click()
    await expect(share).toHaveText('Връзката е копирана')
    await expect(page.locator('body')).toHaveAttribute(
      'data-copied',
      page.url(),
    )
    await page.reload()
    await expect(page.locator('#zaslona-map-route-4')).toHaveAttribute(
      'data-pinned',
      '',
    )
    await expect(page.locator('tbody tr:visible')).toHaveCount(2)
  },
)

test('ignores invalid grade bounds and preserves unrelated URL parameters on reset', async ({
  page,
}) => {
  await page.goto('/en/climbing-guide/?ref=club&min=7b&max=6a#sectors')
  await expect(page.locator('[data-grade-value]')).toHaveText(['5a+', '8c+'])
  await setGrade(page, 'Minimum', '6a')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page).toHaveURL('/en/climbing-guide/?ref=club#sectors')
})

test('compares sectors and keeps the grade range when opening a sector', async ({
  page,
}) => {
  await page.goto('/en/climbing-guide/')
  await page.getByRole('button', { name: 'Sectors (6)' }).click()
  await setGrade(page, 'Minimum', '5c')
  await setGrade(page, 'Maximum', '6b')
  await expect(page.locator('[data-match-count]')).toHaveText(
    '11 of 129 routes',
  )
  await expect(page.locator('#sectors li:visible')).toHaveCount(5)
  await page.getByRole('link', { name: /Blue Wheel/ }).click()
  await expect(page.locator('[data-match-count]')).toHaveText('5 of 40 routes')
  await expect(page.locator('[data-grade-value]')).toHaveText(['5c', '6b'])
  await expect(page.locator('[data-area-detail] tbody tr:visible')).toHaveCount(
    5,
  )
})

test.describe('Teteven climbing guide map', () => {
  test('opens the guide directly and activates a sector from its map label', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/')
    await expect(
      page.locator('header a[href="/en/climbing-guide/"]'),
    ).toHaveCount(0)
    await expect(
      page.getByRole('heading', { name: 'Teteven Climbing Guide' }),
    ).toBeVisible()

    const map = page.locator('[data-guide-map]')
    await expect(page.locator('#teteven-map-zoom img')).toHaveAttribute(
      'src',
      /teteven-map-en/,
    )
    await expect(map.locator('image')).toHaveAttribute(
      'href',
      '/assets/climbing-guide/teteven-map-names-en.svg',
    )
    await expect(map.locator('a.guide-label')).toHaveCount(11)
    const artworkCredit = map.getByRole('link', {
      name: 'Illustrations by Vihra Ivanova',
    })
    await expect(artworkCredit).toHaveAttribute(
      'href',
      'https://www.instagram.com/vihra_ivanova/',
    )
    await expect(artworkCredit).toHaveAttribute('target', '_blank')
    await map.locator('[data-guide-link="blue-wheel"] rect').click()
    await expect(page).toHaveURL('/en/climbing-guide/blue-wheel/')
    await expect(
      page.getByRole('heading', { name: 'Blue Wheel', level: 1 }),
    ).toBeVisible()
    await expect(
      page.getByRole('table', { name: 'Climbing routes at Blue Wheel' }),
    ).toBeVisible()
  })

  test('zooms the Teteven map in place without opening a dialog', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/')

    const viewer = page.locator('#teteven-map-zoom')
    const image = viewer.getByRole('img', {
      name: /Illustrated map of Teteven/,
    })
    const imageWidth = () =>
      image.evaluate((mapImage) => mapImage.getBoundingClientRect().width)
    const zoomLevel = viewer.locator('[data-map-zoom-level]')
    await expect(zoomLevel).toHaveText('100%')
    const fitWidth = await imageWidth()

    await viewer.getByRole('button', { name: 'Zoom in', exact: true }).click()
    await expect(zoomLevel).toHaveText('125%')
    await expect.poll(imageWidth).toBeGreaterThan(fitWidth)
    await expect(page.locator('dialog[open]')).toHaveCount(0)

    await viewer.getByRole('button', { name: 'Fit map' }).click()
    await expect(zoomLevel).toHaveText('100%')
    await expect.poll(imageWidth).toBe(fitWidth)
  })

  test('double-taps to zoom around the tapped horizontal position on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/en/climbing-guide/')

    const viewer = page.locator('#teteven-map-zoom')
    const viewport = viewer.locator('[data-map-viewport]')
    const level = viewer.locator('[data-map-zoom-level]')
    const image = viewer.getByRole('img', {
      name: /Illustrated map of Teteven/,
    })
    const initialWidth = await image.evaluate(
      (mapImage) => mapImage.getBoundingClientRect().width,
    )
    const initialLevel = await level.textContent()
    const tapPoint = await viewport.evaluate((element) => {
      const bounds = element.getBoundingClientRect()
      return {
        x: bounds.width * 0.35,
        y: bounds.height * 0.5,
      }
    })
    const mapPointBefore = await viewport.evaluate((element, tapPoint) => {
      const image = element.querySelector('img')
      const bounds = image?.getBoundingClientRect()
      if (!bounds) {
        throw new Error('Map image is missing')
      }
      const viewportBounds = element.getBoundingClientRect()
      return (viewportBounds.left + tapPoint.x - bounds.left) / bounds.width
    }, tapPoint)

    await viewport.evaluate((element, tapPoint) => {
      const bounds = element.getBoundingClientRect()
      const clientX = bounds.left + tapPoint.x
      const clientY = bounds.top + tapPoint.y
      for (let tapIndex = 0; tapIndex < 2; tapIndex += 1) {
        const eventOptions = {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'touch',
          isPrimary: true,
          button: 0,
          clientX,
          clientY,
        }
        element.dispatchEvent(new PointerEvent('pointerdown', eventOptions))
        element.dispatchEvent(new PointerEvent('pointerup', eventOptions))
      }
    }, tapPoint)

    await expect
      .poll(() =>
        image.evaluate((mapImage) => mapImage.getBoundingClientRect().width),
      )
      .toBeGreaterThan(initialWidth)
    await expect(level).not.toHaveText(initialLevel ?? '')
    const mapPointAfter = await viewport.evaluate((element, tapPoint) => {
      const image = element.querySelector('img')
      const bounds = image?.getBoundingClientRect()
      if (!bounds) {
        throw new Error('Map image is missing')
      }
      const viewportBounds = element.getBoundingClientRect()
      return (viewportBounds.left + tapPoint.x - bounds.left) / bounds.width
    }, tapPoint)
    const zoomedImageWidth = await image.evaluate(
      (mapImage) => mapImage.getBoundingClientRect().width,
    )
    expect(
      Math.abs(mapPointAfter - mapPointBefore) * zoomedImageWidth,
    ).toBeLessThan(2)
    await expect
      .poll(() =>
        viewport.evaluate((view) => view.scrollHeight - view.clientHeight),
      )
      .toBeLessThanOrEqual(1)
  })

  test.describe('mobile swipes', () => {
    test.use({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    })

    test('keeps The Shelter readable with a saved grade range', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/#sectors')
      await setGrade(page, 'Minimum', '6a')
      await setGrade(page, 'Maximum', '7b')
      await page.getByRole('link', { name: /^The Shelter/ }).click()
      const viewer = page.locator('#zaslona-map-zoom')
      const image = viewer.locator('img')
      await expect(page.locator('[data-grade-value]')).toHaveText(['6a', '7b'])
      await expect
        .poll(() => image.evaluate((img) => img.getBoundingClientRect().height))
        .toBeGreaterThan(800)
      await expect
        .poll(() =>
          viewer
            .locator('[data-map-route]:not(.hidden)')
            .evaluateAll((routes) =>
              routes.some((route) => {
                const box = route.getBoundingClientRect()
                return Math.abs(box.left + box.width / 2 - innerWidth / 2) < 3
              }),
            ),
        )
        .toBe(true)
      await viewer.getByRole('button', { name: 'Fit map' }).tap()
      await expect(viewer.locator('[data-map-zoom-level]')).toHaveText('100%')
    })

    test('centers a selected route and keeps its details visible', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      await page.getByRole('link', { name: 'Routes (40)' }).tap()
      await page.locator('#zaslona-route-1 a').tap()
      await expect(page.locator('[data-selected-info]')).toContainText(
        'Otryad 13',
      )
      await expect
        .poll(() =>
          page.locator('#zaslona-map-route-1').evaluate((el) => {
            const line = el.getBoundingClientRect()
            const toolbar = document
              .querySelector('[data-route-toolbar]')!
              .getBoundingClientRect()
            return (
              Math.abs(line.left + line.width / 2 - innerWidth / 2) < 3 &&
              line.top >= toolbar.bottom &&
              line.bottom <= innerHeight
            )
          }),
        )
        .toBe(true)
      await page.getByRole('button', { name: 'Clear selection' }).tap()
      await expect(page.locator('[data-selected-info]')).toBeHidden()
      await expect(page.locator('#zaslona-map-route-2')).toHaveCSS(
        'opacity',
        '1',
      )
      await expect(page.locator('[data-pinned]')).toHaveCount(0)
    })

    test('initializes the maps without ResizeObserver', async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'ResizeObserver', { value: undefined })

        const matchMedia = window.matchMedia.bind(window)
        window.matchMedia = (query) => {
          const media = matchMedia(query)
          if (query === '(max-width: 47.999rem), (pointer: coarse)') {
            Object.defineProperty(media, 'addEventListener', {
              value: undefined,
            })
          }
          return media
        }
      })

      for (const path of [
        '/en/climbing-guide/',
        '/en/climbing-guide/shkolata/',
      ]) {
        await page.goto(path)
        const viewer = page.locator('[data-map-zoom-viewer]')
        const mapWidth = () =>
          viewer
            .locator('[data-map-surface]')
            .evaluate((map) => map.getBoundingClientRect().width)
        const level = viewer.locator('[data-map-zoom-level]')
        await expect(level).not.toHaveText('100%')
        const openingWidth = await mapWidth()

        await viewer.getByRole('button', { name: 'Zoom in', exact: true }).tap()
        await expect.poll(mapWidth).toBeGreaterThan(openingWidth)
        await viewer.getByRole('button', { name: 'Fit map' }).tap()
        await expect(level).toHaveText('100%')
      }
    })

    test('pinches to zoom the guide and sector maps and enables zoom out', async ({
      page,
    }) => {
      for (const path of [
        '/en/climbing-guide/',
        '/en/climbing-guide/shkolata/',
      ]) {
        await page.goto(path)
        const viewer = page.locator('[data-map-zoom-viewer]')
        const viewport = viewer.locator('[data-map-viewport]')
        const image = viewer.locator('[data-map-surface] img')
        const zoomIn = viewer.getByRole('button', { name: 'Zoom in' })
        const zoomOut = viewer.getByRole('button', { name: 'Zoom out' })
        const imageWidth = () =>
          image.evaluate((mapImage) => mapImage.getBoundingClientRect().width)

        await expect(zoomOut).toBeEnabled()
        const openingWidth = await imageWidth()
        await zoomIn.tap()
        await expect.poll(imageWidth).toBeGreaterThan(openingWidth)
        const zoomedInWidth = await imageWidth()
        await zoomOut.tap()
        await expect.poll(imageWidth).toBeLessThan(zoomedInWidth)
        await viewer.getByRole('button', { name: 'Fit map' }).tap()
        await expect(zoomOut).toBeDisabled()
        const fitWidth = await imageWidth()
        await viewport.scrollIntoViewIfNeeded()
        const bounds = await viewport.boundingBox()
        if (!bounds) throw new Error('Map viewport is not visible')

        const centerX = bounds.x + bounds.width / 2
        const centerY = bounds.y + bounds.height / 2
        const touchPoints = (radius: number) => [
          { x: centerX - radius, y: centerY, id: 1 },
          { x: centerX + radius, y: centerY, id: 2 },
        ]
        const session = await page.context().newCDPSession(page)
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: touchPoints(30),
        })
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: touchPoints(70),
        })
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        })
        await session.detach()

        await expect.poll(imageWidth).toBeGreaterThan(fitWidth)
        await expect(zoomOut).toBeEnabled()
        const pinchedWidth = await imageWidth()
        await zoomOut.tap()
        await expect.poll(imageWidth).toBeLessThan(pinchedWidth)
      }
    })

    test('keeps the guide zoom stable when scrolling hides the browser toolbar', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 780 })
      await page.goto('/en/climbing-guide/')
      const viewer = page.locator('#teteven-map-zoom')
      const level = viewer.locator('[data-map-zoom-level]')
      await expect(level).not.toHaveText('100%')
      const openingZoom = await level.innerText()

      await page.locator('#guide-map > p').hover()
      await page.mouse.wheel(0, 100)
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)

      // Headless Chromium has no toolbar. Simulate it retracting by 64px
      // while keeping the small viewport at its original height.
      const session = await page.context().newCDPSession(page)
      await page.setViewportSize({ width: 390, height: 844 })
      await session.send('Emulation.setSmallViewportHeightDifferenceOverride', {
        difference: 64,
      })
      await expect(viewer).toHaveCSS('height', '780px')
      await expect(level).toHaveText(openingZoom)
      await session.detach()
    })

    test('pans the guide and sector maps with touch input', async ({
      page,
    }) => {
      for (const path of [
        '/en/climbing-guide/',
        '/en/climbing-guide/shkolata/',
      ]) {
        await page.goto(path)
        const viewport = page.locator('[data-map-viewport]')
        await viewport.evaluate((view) =>
          view.scrollIntoView({ block: 'start' }),
        )
        const box = await viewport.boundingBox()
        if (!box) throw new Error('Map viewport is not visible')

        const session = await page.context().newCDPSession(page)
        const startX = box.x + box.width / 2
        const startY = box.y + box.height / 2
        const swipe = async (deltaX: number, deltaY: number) => {
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: startX, y: startY }],
          })
          for (let step = 1; step <= 6; step++) {
            await session.send('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: [
                {
                  x: startX + (deltaX * step) / 6,
                  y: startY + (deltaY * step) / 6,
                },
              ],
            })
          }
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
          })
        }
        const position = () =>
          viewport.evaluate((view) => ({
            pageY: window.scrollY,
            mapX: view.querySelector('img')!.getBoundingClientRect().x,
            mapWidth: view.querySelector('img')!.getBoundingClientRect().width,
          }))

        const initial = await position()
        await swipe(-100, 0)
        await expect
          .poll(async () => (await position()).mapX)
          .toBeLessThan(initial.mapX)
        const leftSwipe = await position()
        await swipe(80, 0)
        await expect
          .poll(async () => (await position()).mapX)
          .toBeGreaterThan(leftSwipe.mapX)
        const panned = await position()
        expect(panned.pageY).toBe(initial.pageY)

        await swipe(0, -150)
        await expect
          .poll(async () => (await position()).pageY)
          .toBeGreaterThan(panned.pageY)
        const scrolled = await position()
        expect(scrolled.mapX).toBe(panned.mapX)
        expect(scrolled.mapWidth).toBe(panned.mapWidth)
        await session.detach()
      }
    })

    test('fits the whole overview when landscape height limits zoom', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 844, height: 390 })
      await page.goto('/en/climbing-guide/')
      const viewport = page.locator('[data-map-viewport]')
      await expect(viewport).toHaveCSS('touch-action', 'pan-y')
      await expect(page.locator('[data-map-zoom-level]')).toHaveText('100%')
      await expect
        .poll(() =>
          viewport.evaluate((el) => {
            const image = el.querySelector('img')!.getBoundingClientRect()
            return (
              Math.abs(el.clientHeight - image.height) < 1 &&
              image.width <= el.clientWidth
            )
          }),
        )
        .toBe(true)
    })

    test('opens the guide and a sector zoomed in on a wide touch viewport', async ({
      page,
    }) => {
      // Leave enough height for both images to pan without vertical clipping.
      await page.setViewportSize({ width: 844, height: 650 })

      for (const path of [
        '/en/climbing-guide/',
        '/en/climbing-guide/zaslona/',
      ]) {
        await page.goto(path)
        const viewer = page.locator('[data-map-zoom-viewer]')
        const viewport = viewer.locator('[data-map-viewport]')
        await expect(viewer.locator('[data-map-zoom-level]')).not.toHaveText(
          '100%',
        )
        await expect(viewport).toHaveCSS('touch-action', 'pan-y')
        await expect
          .poll(() =>
            viewport.evaluate(
              (view) =>
                view.querySelector('img')!.getBoundingClientRect().width -
                view.clientWidth,
            ),
          )
          .toBeGreaterThan(0)
        await expect
          .poll(() =>
            viewport.evaluate(
              (view) =>
                view.querySelector('img')!.getBoundingClientRect().height -
                view.clientHeight,
            ),
          )
          .toBeLessThanOrEqual(0)
      }
    })
  })

  test('opens zoomed in even when the browser lacks range media queries', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window)
      window.matchMedia = (query) =>
        matchMedia(query.includes('width <') ? 'not all' : query)
    })

    for (const path of ['/en/climbing-guide/', '/en/climbing-guide/zaslona/']) {
      await page.goto(path)
      const viewer = page.locator('[data-map-zoom-viewer]')
      const viewport = viewer.locator('[data-map-viewport]')
      const image = viewer.locator('img')
      await expect(image).toBeVisible()

      const viewerBox = await viewer.boundingBox()
      const viewportBox = await viewport.boundingBox()
      const imageBox = await image.boundingBox()
      if (!viewerBox || !viewportBox || !imageBox) {
        throw new Error('Mobile map viewer is not visible')
      }

      const pageWidth = await page.evaluate(() => document.body.clientWidth)
      expect(viewerBox.width).toBeCloseTo(pageWidth, 0)
      expect(viewerBox.height).toBeCloseTo(844, 0)
      expect(viewportBox.width).toBeCloseTo(pageWidth, 0)
      expect(viewportBox.height).toBeCloseTo(844, 0)
      expect(imageBox.width).toBeGreaterThan(viewportBox.width)
      const openingRatio = path.includes('zaslona') ? 0.96 : 0.9
      expect(imageBox.height).toBeCloseTo(viewportBox.height * openingRatio, 0)
      expect(imageBox.y - viewportBox.y).toBeCloseTo(
        (viewportBox.height - imageBox.height) / 2,
        0,
      )
    }
  })

  test('uses the Bulgarian label layer and respects reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/en/climbing-guide/')
    await page.getByRole('link', { name: 'Switch to Bulgarian' }).click()

    await expect(page).toHaveURL(/\/bg\/climbing-guide\/$/)
    await expect(
      page.getByText(
        'Тук събрахме катерачните обекти, които сме разработвали. С вашата подкрепа CliffRise ще продължава да екипира нови маршрути и да развива още места за катерене в България.',
        { exact: true },
      ),
    ).toBeVisible()
    const map = page.locator('[data-guide-map]')
    await expect(page.locator('#teteven-map-zoom img')).toHaveAttribute(
      'src',
      /teteven-map-bg/,
    )
    const artwork = map.locator('image')
    await expect(artwork).toHaveAttribute(
      'href',
      '/assets/climbing-guide/teteven-map-names-bg.svg',
    )
    const artworkUrl = await artwork.evaluate(
      (image: SVGImageElement) => image.href.baseVal,
    )
    await expect(await page.request.get(artworkUrl)).toBeOK()
    const label = map.locator(
      '[data-guide-link="the-waterfall"] .guide-label-art',
    )
    await expect(label).toHaveCSS('animation-name', 'none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(label).toHaveCSS('animation-name', /label-pulse/)
    await map.locator('[data-guide-link="the-waterfall"] rect').click()
    await expect(page).toHaveURL('/bg/climbing-guide/the-waterfall/')
    await expect(
      page.getByRole('heading', { name: 'Водопада', level: 1 }),
    ).toBeVisible()
  })

  test('provides Google Maps links for landmarks and usable links on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/en/climbing-guide/')

    const map = page.locator('[data-guide-map]')
    await expect
      .poll(() =>
        map
          .locator('..')
          .locator('img')
          .evaluate((image: HTMLImageElement) => {
            const candidate = image.srcset
              .split(',')
              .map((source) => source.trim().split(/\s+/))
              .find(
                ([url]) =>
                  new URL(url, document.baseURI).href === image.currentSrc,
              )
            return (
              image.naturalWidth > 0 &&
              Number.parseInt(candidate?.[1] ?? '', 10) >= image.clientWidth
            )
          }),
      )
      .toBe(true)
    const destinations = {
      approachParking: 'https://maps.app.goo.gl/DZQboe1eRzZiDrLP9',
      valleyParking: 'https://maps.app.goo.gl/KYj4GiQrfgE7Q34i9',
      stadium: 'https://maps.app.goo.gl/Bw2MYeQRn7d7EpnVA',
      centre: 'https://maps.app.goo.gl/ofe5ph1Hp81nbxWA8',
      shelter:
        'https://www.google.com/maps/search/?api=1&query=Заслон+Опасният+зъб+Тетевен',
    }
    for (const [id, destination] of Object.entries(destinations)) {
      const link = map.locator(`[data-guide-link="${id}"]`)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('href', destination)
    }

    await page.getByRole('button', { name: 'Sectors (6)' }).click()
    await expect(map).toBeHidden()
    await expect(page.locator('#sectors nav a')).toHaveCount(6)
    await page.getByRole('link', { name: /The Roofs/ }).click()
    await expect(page).toHaveURL('/en/climbing-guide/the-roofs/')
    await expect(
      page.getByRole('table', { name: 'Climbing routes at The Roofs' }),
    ).toBeVisible()
  })
})
