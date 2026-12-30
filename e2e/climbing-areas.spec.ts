import { expect, test } from './fixtures'
import { setGrade } from './climbing-filter'

const routeOnePoint = (route: SVGAElement) => {
  const matrix = route.getScreenCTM()
  if (!matrix) throw new Error('Route overlay is not in view')
  // A point on the vertical section of route 1 in the source SVG.
  const { x, y } = new DOMPoint(265.46, 371.31).matrixTransform(matrix)
  return { x, y }
}

const blueWheelLowerPitchPoint = (pitch: SVGGElement) => {
  const matrix = pitch.getScreenCTM()
  if (!matrix) throw new Error('Supporting pitch is not in view')
  // A point on the lower section of Четпром in the source SVG.
  const { x, y } = new DOMPoint(994.01, 734).matrixTransform(matrix)
  return { x, y }
}

test.describe('Climbing areas page', () => {
  test('uses the full slider track for each sector’s grade limits', async ({
    page,
  }) => {
    for (const [sector, low, high] of [
      ['zaslona', '5a+', '8c+'],
      ['blue-wheel', '5c', '8c'],
      ['the-roofs', '7a+', '8b+'],
      ['the-waterfall', '6a+', '7c+'],
      ['kartelejka', '6a+', '8b'],
      ['shkolata', '6a', '7b+'],
    ]) {
      await page.goto(`/en/climbing-guide/${sector}/`)
      const filter = page.locator('[data-grade-controls]')
      const values = filter.locator('[data-grade-value]')
      await filter.getByRole('slider', { name: 'Minimum grade' }).press('Home')
      await filter.getByRole('slider', { name: 'Maximum grade' }).press('End')
      await expect(values).toHaveText([low, high])
      await expect(filter.getByRole('button', { name: 'Reset' })).toBeDisabled()
      const track = await filter.boundingBox()
      const left = await values.first().boundingBox()
      const right = await values.last().boundingBox()
      expect(left!.x).toBeCloseTo(track!.x, 0)
      expect(right!.x + right!.width).toBeCloseTo(track!.x + track!.width, 0)
    }
  })

  test('limits saved grades to the sector without losing the original range', async ({
    page,
  }) => {
    const values = page.locator('[data-grade-value]')
    await page.goto('/en/climbing-guide/#sectors')
    await expect(values).toHaveText(['5a+', '8c+'])
    await setGrade(page, 'Minimum', '5c')
    await setGrade(page, 'Maximum', '6b')
    await page.goto('/en/climbing-guide/shkolata/')
    await expect(values).toHaveText(['6a', '6b'])
    await page.goto('/en/climbing-guide/the-roofs/')
    await expect(values).toHaveText(['7a+', '8b+'])
    await expect(page.locator('tbody tr:visible')).toHaveCount(16)
    await page.goto('/en/climbing-guide/#sectors')
    await expect(values).toHaveText(['5c', '6b'])
    await setGrade(page, 'Maximum', '8b')
    await setGrade(page, 'Minimum', '7a')
    await page.goto('/en/climbing-guide/shkolata/')
    await expect(values).toHaveText(['7a', '7b+'])
    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(values).toHaveText(['6a', '7b+'])
  })

  test('renders the localized climbing map and all routes', async ({
    page,
  }) => {
    await page.goto('/bg/climbing-guide/')

    await expect(
      page.getByRole('heading', {
        name: 'Катерачен гидовник за Тетевен',
        level: 1,
      }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Сектори (6)' }).click()
    const sectors = page.getByRole('navigation', {
      name: 'Избери катерачен обект',
    })
    await expect(sectors.getByRole('link')).toHaveCount(6)
    await expect(page.locator('[data-climbing-map]')).toHaveCount(0)
    await sectors.getByRole('link', { name: 'Заслона' }).click()
    await expect(page).toHaveURL('/bg/climbing-guide/zaslona/')
    await expect(page).toHaveTitle(/Заслона.*Тетевен/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://cliffrise.com/bg/climbing-guide/zaslona/',
    )
    await expect(
      page.locator('link[rel="alternate"][hreflang="en"]'),
    ).toHaveAttribute(
      'href',
      'https://cliffrise.com/en/climbing-guide/zaslona/',
    )
    await expect(
      page.getByRole('img', {
        name: 'Карта на катерачните маршрути в обект Заслона',
      }),
    ).toBeVisible()
    await expect(
      page.locator('[data-area-detail="zaslona"] tbody tr'),
    ).toHaveCount(40)
    await expect(page.getByText('42.905829, 24.258313')).toBeVisible()
  })

  test('preserves old sector and route bookmarks', async ({ page }) => {
    await page.goto('/en/climbing-guide/#area-panel-blue-wheel')
    await expect(page).toHaveURL('/en/climbing-guide/blue-wheel/')

    await page.goto('/en/climbing-guide/#shkolata-route-7')
    await expect(page).toHaveURL(
      '/en/climbing-guide/shkolata/#shkolata-route-7',
    )
    await expect(page.locator('#shkolata-route-7')).toBeInViewport()
  })

  test('reveals a filtered route opened from a map bookmark', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/shkolata/')
    await setGrade(page, 'Minimum', '7b+')
    await expect(page.locator('[data-map-route="7"]')).toBeHidden()

    await page.evaluate(() => {
      window.location.hash = 'shkolata-map-route-7'
    })

    const route = page.locator('[data-map-route="7"]')
    await expect(route).toBeVisible()
    await expect(route).toHaveAttribute('data-pinned', '')
  })

  for (const sector of ['zaslona', 'blue-wheel']) {
    test(`keeps Next in place and the last route open in ${sector}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 810, height: 1080 })
      await page.goto(`/en/climbing-guide/${sector}/#${sector}-map-route-39`)
      const panel = page.locator('[data-selected-info]')
      const next = panel.getByRole('button', { name: 'Next' })
      const pinned = page.locator('[data-pinned]')
      await expect(pinned).toHaveAttribute('data-map-route', '39')
      await next.hover()
      const box = await next.boundingBox()
      if (!box) throw new Error('Next button is not visible')
      const clickSameSpot = () =>
        page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await clickSameSpot()
      await expect(next).toBeDisabled()
      await next.hover()
      await clickSameSpot()
      await expect(panel).toBeVisible()
      await expect(pinned).toHaveAttribute('data-map-route', '40')
      expect((await next.boundingBox())?.y).toBeCloseTo(box.y, 0)
      await panel.getByRole('button', { name: 'Previous' }).click()
      await expect(pinned).toHaveAttribute('data-map-route', '39')
      await expect(next).toBeEnabled()
    })
  }

  test('shows and filters the interactive Roofs topo', async ({ page }) => {
    await page.goto('/en/climbing-guide/zaslona/')

    const menu = page.locator('[data-sector-menu] summary')
    await menu.click()
    const zaslonaLink = page.getByRole('link', { name: /^The Shelter/ })
    const nextAreaLink = page.getByRole('link', {
      name: /^The Roofs/,
    })
    const zaslonaPanel = page.locator('[data-area-detail="zaslona"]')
    const nextAreaPanel = page.locator('[data-area-detail="the-roofs"]')

    await expect(zaslonaLink).toHaveAttribute('aria-current', 'page')
    await expect(zaslonaPanel).toBeVisible()
    await expect(nextAreaPanel).toBeHidden()

    await nextAreaLink.click()

    await expect(page).toHaveURL('/en/climbing-guide/the-roofs/')
    await menu.click()
    await expect(nextAreaLink).toHaveAttribute('aria-current', 'page')
    await menu.click()
    await expect(zaslonaPanel).toHaveCount(0)
    await expect(nextAreaPanel).toBeVisible()
    await expect(nextAreaPanel.locator('tbody tr:visible')).toHaveCount(16)
    const map = nextAreaPanel.locator('[data-climbing-map]')
    await expect(
      map.getByRole('img', { name: 'Map of the climbing routes at The Roofs' }),
    ).toHaveAttribute('src', /\/_astro\/roof[.\w-]*\.webp$/)
    await expect
      .poll(() =>
        map
          .locator('[data-map-route]')
          .evaluateAll(
            (routes) =>
              routes.filter(
                (route) => (route as SVGGraphicsElement).getBBox().height > 20,
              ).length,
          ),
      )
      .toBe(16)
    await expect(map.locator('[data-map-marker]:visible')).toHaveCount(16)
    await map.locator('[data-map-marker="7"]').hover()
    await expect(
      page.locator('[data-selected-info]').locator('[data-preview-name]'),
    ).toHaveText(['6. Kakrenski dazhdobran', '7. Kakrenski dazhdobran ext.'])
    await setGrade(page, 'Maximum', '7b')
    await expect(
      nextAreaPanel.locator('tbody tr:visible td:nth-child(3)'),
    ).toHaveText(['7b', '7b', '7a+'])
    await expect(map.locator('[data-map-route]:visible')).toHaveCount(3)

    await map.locator('[data-map-marker="4"]').click()
    await expect(page.locator('#the-roofs-map-route-4')).toHaveAttribute(
      'data-pinned',
      '',
    )
    await expect(page.locator('[data-previous-route]')).toBeDisabled()
    await page.locator('[data-next-route]').click()
    await expect(page.locator('#the-roofs-map-route-11')).toHaveAttribute(
      'data-pinned',
      '',
    )
    await page.locator('[data-next-route]').click()
    await expect(page.locator('#the-roofs-map-route-12')).toHaveAttribute(
      'data-pinned',
      '',
    )
    await expect(page.locator('[data-next-route]')).toBeDisabled()
    await page.locator('[data-previous-route]').click()
    await expect(page.locator('[data-next-route]')).toBeEnabled()
    await page.locator('[data-previous-route]').click()
    await expect(page.locator('#the-roofs-map-route-4')).toHaveAttribute(
      'data-pinned',
      '',
    )
    await page.getByRole('link', { name: 'View route' }).click()
    await expect(page.locator('#the-roofs-route-4')).toBeFocused()

    await menu.click()
    await zaslonaLink.click()
    await expect(zaslonaPanel).toBeVisible()
    await menu.click()
    await expect(zaslonaLink).toHaveAttribute('aria-current', 'page')
  })

  test('filters the route table and the zoomable map by an inclusive grade range', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/zaslona/')

    const min = page.getByRole('slider', { name: 'Minimum grade' })
    const max = page.getByRole('slider', { name: 'Maximum grade' })
    const rows = page.locator('[data-area-detail="zaslona"] tbody tr:visible')
    const map = page.locator('[data-route-overlay]:visible')
    const visibleLines = map.locator('[data-map-route]:visible')
    const visibleMarkers = map.locator('[data-map-marker]:visible')
    const routeNumbers = () =>
      visibleLines.evaluateAll((lines) =>
        lines.map((line) => line.getAttribute('data-map-route')),
      )
    const markerNumbers = () =>
      visibleMarkers.evaluateAll((markers) =>
        markers.map((marker) => marker.getAttribute('data-map-marker')),
      )

    await expect(min).toHaveAttribute('aria-valuetext', '5a+')
    await expect(max).toHaveAttribute('aria-valuetext', '8c+')
    await expect(rows).toHaveCount(40)
    await expect(visibleLines).toHaveCount(40)
    await expect(visibleMarkers).toHaveCount(40)

    await setGrade(page, 'Minimum', '6c+')
    await setGrade(page, 'Maximum', '7a')
    await expect(rows.first().getByRole('cell').first()).toHaveText('2')
    await expect(
      rows.filter({ has: page.getByRole('cell', { name: '7a', exact: true }) }),
    ).not.toHaveCount(0)
    await expect(
      rows.filter({
        has: page.getByRole('cell', { name: '7a+', exact: true }),
      }),
    ).toHaveCount(0)

    await min.press('ArrowRight')
    await min.press('ArrowRight')
    await expect(min).toHaveAttribute('aria-valuetext', '7a')
    await expect(rows.locator('td:nth-child(3)')).toHaveText([
      '7a',
      '7a',
      '7a',
      '7a',
      '7a',
      '7a',
    ])
    const gradeSevenRoutes = ['5', '11', '14', '15', '37', '39']
    await expect.poll(routeNumbers).toEqual(gradeSevenRoutes)
    await expect.poll(markerNumbers).toEqual(gradeSevenRoutes)

    await max.press('End')
    await min.press('End')
    await expect(rows.locator('td:nth-child(3)')).toHaveText(['8c+?', '8c+?'])
    await expect.poll(routeNumbers).toEqual(['30', '32'])
    await expect.poll(markerNumbers).toEqual(['30', '32'])

    await min.press('Home')
    await expect(rows).toHaveCount(40)
    await expect(visibleLines).toHaveCount(40)
    await expect(visibleMarkers).toHaveCount(40)
  })

  test('shows and filters the interactive Blue Wheel topo', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')
    await page.locator('[data-sector-menu] summary').click()
    await expect(
      page.getByRole('link', { name: /^Blue Wheel/ }),
    ).toHaveAttribute('aria-current', 'page')
    await page.locator('[data-sector-menu] summary').click()

    const area = page.getByRole('region', { name: 'Blue Wheel' })
    const table = area.getByRole('table', {
      name: 'Climbing routes at Blue Wheel',
    })
    const map = area.locator('[data-climbing-map]')
    await expect(
      map.getByRole('img', {
        name: 'Map of the climbing routes at Blue Wheel',
      }),
    ).toHaveAttribute('src', /\/_astro\/blue-wheel[.\w-]*\.webp$/)
    await expect(table.locator('tbody tr:visible')).toHaveCount(40)
    await expect(
      area.getByRole('slider', { name: 'Maximum grade' }),
    ).toHaveAttribute('aria-valuetext', '8c')
    await expect(
      table.getByRole('columnheader', { name: 'Length' }),
    ).toHaveCount(0)
    await expect(map.locator('[data-map-route]:visible')).toHaveCount(40)
    await expect(map.locator('[data-map-marker]:visible')).toHaveCount(40)
    await expect
      .poll(() =>
        map
          .locator('[data-map-route]')
          .evaluateAll(
            (routes) =>
              routes.filter(
                (route) => (route as SVGGraphicsElement).getBBox().height > 20,
              ).length,
          ),
      )
      .toBe(40)

    await map.locator('[data-map-marker="1"]').hover()
    await expect(
      page.locator('[data-selected-info]').locator('[data-preview-name]'),
    ).toHaveText(['1. Konan', '2. Konan ext.', '3. Konan - desen variant'])

    await setGrade(page, 'Maximum', '6a')
    await expect(table.locator('tbody tr:visible')).toHaveCount(3)
    await expect(map.locator('[data-map-route]:visible')).toHaveCount(3)
    await expect(map.locator('[data-map-marker]:visible')).toHaveCount(3)
    await map.locator('[data-map-marker="1"]').hover()
    await expect(
      page.locator('[data-selected-info]').locator('[data-preview-name]'),
    ).toHaveText(['1. Konan'])

    await map.locator('[data-map-marker="1"]').click()
    await expect(page).toHaveURL(/#blue-wheel-map-route-1$/)
    await page.getByRole('link', { name: 'View route' }).click()
    await expect(page).toHaveURL(/#blue-wheel-route-1$/)
    await expect(page.locator('#blue-wheel-route-1')).toBeFocused()

    await page.locator('[data-sector-menu] summary').click()
    await page.getByRole('link', { name: /^The Shelter/ }).click()
    await expect(page.locator('[data-match-count]')).toHaveText(
      '2 of 40 routes',
    )
    await page.getByRole('button', { name: 'Reset', exact: true }).click()
    await expect(
      page
        .getByRole('region', { name: 'The Shelter' })
        .locator('tbody tr:visible'),
    ).toHaveCount(40)
  })

  test('previews Blue Wheel branches separately above the shared start', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')
    const map = page.locator('[data-climbing-map]')
    await map.scrollIntoViewIfNeeded()

    const names = page
      .locator('[data-selected-info]')
      .locator('[data-preview-name]')
    const branches = [
      {
        number: 21,
        name: '21. Ludo Mlado ext.',
        point: { x: 846.29, y: 492.33 },
      },
      { number: 22, name: '22. Ludo Bile', point: { x: 887.01, y: 461.39 } },
    ]
    for (const { number, name, point } of branches) {
      const line = map.locator(`[data-map-route="${number}"]`)
      const screenPoint = await line.evaluate((route: SVGAElement, point) => {
        const matrix = route.getScreenCTM()
        if (!matrix) throw new Error('Route overlay is not in view')
        const { x, y } = new DOMPoint(point.x, point.y).matrixTransform(matrix)
        return { x, y }
      }, point)
      await page.mouse.move(screenPoint.x, screenPoint.y)
      await expect(names).toHaveText([name])
    }

    const sharedStart = map.locator('[data-map-marker="20"]')
    await sharedStart.evaluate((marker) =>
      marker.scrollIntoView({ block: 'center' }),
    )
    await sharedStart.hover()
    await expect(names).toHaveText([
      '20. Ludo Mlado',
      '21. Ludo Mlado ext.',
      '22. Ludo Bile',
    ])

    const sharedLine = map.locator('[data-map-route="20"]')
    const sharedPoint = await sharedLine.evaluate((route: SVGAElement) => {
      const matrix = route.getScreenCTM()
      if (!matrix) throw new Error('Route overlay is not in view')
      const { x, y } = new DOMPoint(851.92, 755.07).matrixTransform(matrix)
      return { x, y }
    })
    await page.mouse.move(sharedPoint.x, sharedPoint.y)
    await expect(names).toHaveText([
      '20. Ludo Mlado',
      '21. Ludo Mlado ext.',
      '22. Ludo Bile',
    ])
  })

  test('highlights the whole Blue Wheel pitch chain when hovering the base line', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')
    const map = page.locator('[data-climbing-map]')
    await map.scrollIntoViewIfNeeded()

    // Sample the middle of each first pitch, away from the number markers.
    const chains = [
      { base: 25, point: { x: 994.01, y: 734 } },
      { base: 28, point: { x: 1021.31, y: 736.75 } },
      { base: 31, point: { x: 1040.84, y: 736.17 } },
    ]
    for (const { base, point } of chains) {
      const baseLine = map.locator(`[data-map-route="${base}"]`)
      const screenPoint = await baseLine.evaluate(
        (line: SVGAElement, point) => {
          const matrix = line.getScreenCTM()
          if (!matrix) throw new Error('Route overlay is not in view')
          const { x, y } = new DOMPoint(point.x, point.y).matrixTransform(
            matrix,
          )
          return { x, y }
        },
        point,
      )
      await page.mouse.move(screenPoint.x, screenPoint.y)
      await expect(baseLine).toHaveAttribute('data-highlighted', '')
      const highlight = map.locator('[data-pitch-chain-highlight]:visible')
      await expect(highlight).toHaveAttribute(
        'data-pitch-chain-highlight',
        String(base),
      )
      await expect(highlight).toHaveCSS('--route-width', '5')
      const strokes = highlight.locator('use:visible')
      await expect(strokes).toHaveCount(3)
      for (let index = 0; index < 3; index++) {
        await expect(strokes.nth(index)).toHaveAttribute(
          'href',
          `/assets/climbing-areas/routes/blue-wheel.svg#route-${base + index}`,
        )
      }
    }

    await page.mouse.move(1, 1)
    await expect(
      map.locator('[data-pitch-chain-highlight]:visible'),
    ).toHaveCount(0)
  })

  test('highlights only matching pitches of Naturalno izvisen and required lower pitches', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')
    const map = page.locator('[data-climbing-map]')
    const highlights = map.locator(
      '[data-pitch-chain-highlight="28"] use:visible',
    )
    const names = page.locator('[data-route-details] [data-preview-name]')
    await setGrade(page, 'Minimum', '6b')
    await setGrade(page, 'Maximum', '6b')
    await map.locator('[data-map-marker="28"]').hover()
    await expect(names).toHaveText(['28. Naturalno izvisen L1'])
    await expect(highlights).toHaveCount(1)
    await expect(highlights.first()).toHaveAttribute('href', /#route-28$/)

    await setGrade(page, 'Maximum', '8a')
    await setGrade(page, 'Minimum', '8a')
    await map.locator('[data-map-marker="29"]').hover()
    await expect(names).toHaveText(['29. Naturalno izvisen L2'])
    await expect(highlights).toHaveCount(2)
    await expect(highlights.first()).toHaveAttribute('href', /#route-28$/)
    await expect(highlights.last()).toHaveAttribute('href', /#route-29$/)
    await page.locator('[data-reset]').click()
    await map.locator('[data-map-marker="28"]').hover()
    await expect(highlights).toHaveCount(3)
  })

  test('keeps the lower pitches of matching Blue Wheel routes on the map', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')

    await setGrade(page, 'Minimum', '8a+')
    const min = page.getByRole('slider', { name: 'Minimum grade' })
    await min.press('ArrowRight')
    await expect(min).toHaveAttribute('aria-valuetext', '8b')

    const map = page.locator('[data-climbing-map]')
    const upperPitch = map.locator('[data-map-route="27"]')
    await expect(upperPitch).toBeVisible()
    await expect(map.locator('[data-map-route="26"]')).toBeHidden()
    await expect(map.locator('[data-map-marker="26"]')).toBeHidden()
    await expect(page.locator('#blue-wheel-route-27')).toBeVisible()
    await expect(page.locator('#blue-wheel-route-26')).toBeHidden()

    const supportingPitches = map.locator('[data-supporting-pitch]:visible')
    const pitchNumbers = () =>
      supportingPitches.evaluateAll((pitches) =>
        pitches.map((pitch) => pitch.getAttribute('data-supporting-pitch')),
      )
    await expect
      .poll(pitchNumbers)
      .toEqual(['25', '26', '28', '29', '31', '32'])
    await expect(map.locator('[data-supporting-pitch="26"]')).toHaveCSS(
      'opacity',
      '1',
    )

    const highlightedPitches = upperPitch.locator(
      '.earlier-pitch-highlight:visible',
    )
    await expect(highlightedPitches).toHaveCount(0)
    const lowerPitch = map.locator('[data-supporting-pitch="25"]')
    await lowerPitch.scrollIntoViewIfNeeded()
    const point = await lowerPitch.evaluate(blueWheelLowerPitchPoint)
    await page.mouse.move(point.x, point.y)
    const names = page
      .locator('[data-selected-info]')
      .locator('[data-preview-name]')
    await expect(names).toHaveText(['27. Chetprom L3'])
    await expect(
      map.locator('[data-pitch-chain-highlight="25"]:visible use'),
    ).toHaveCount(3)

    await page.locator('#blue-wheel-route-27').getByRole('link').click()
    await expect(upperPitch).toBeFocused()
    await expect(page).toHaveURL(/#blue-wheel-map-route-27$/)
    await expect(highlightedPitches).toHaveCount(2)
    await expect(highlightedPitches.nth(0)).toHaveAttribute(
      'href',
      /#route-25$/,
    )
    await expect(highlightedPitches.nth(1)).toHaveAttribute(
      'href',
      /#route-26$/,
    )

    await setGrade(page, 'Maximum', '8b')
    await expect.poll(pitchNumbers).toEqual(['25', '26'])

    await min.press('Home')
    await expect(map.locator('[data-map-route="26"]')).toBeVisible()
    await expect(supportingPitches).toHaveCount(0)
  })

  test('zooms and fits the localized map in place', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/bg/climbing-guide/zaslona/')

    const level = page.locator('#zaslona-map-zoom [data-map-zoom-level]')
    await expect(
      page.getByRole('button', { name: 'Увеличи', exact: true }),
    ).toBeEnabled()
    await expect(level).not.toHaveText('100%')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Побери картата' }).click()
    await expect(level).toHaveText('100%')
  })

  test('uses the configured initial zoom on wider screens', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/en/climbing-guide/zaslona/')

    const zoom = page.locator('#zaslona-map-zoom')
    const image = zoom.locator('[data-climbing-map] img')
    const imageWidth = () =>
      image.evaluate((img) => img.getBoundingClientRect().width)
    await expect.poll(imageWidth).toBeGreaterThan(0)
    const initialWidth = await imageWidth()

    await zoom.getByRole('button', { name: 'Fit map' }).click()
    await expect.poll(imageWidth).toBeLessThan(initialWidth)
  })

  test('opens below the zoom cap and pans only left and right', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 900 })
    await page.goto('/en/climbing-guide/zaslona/')
    const zoom = page.locator('#zaslona-map-zoom')
    const viewport = zoom.getByRole('region', { name: 'Climbing map viewer' })
    const image = zoom.locator('[data-climbing-map] img')
    const width = () =>
      image.evaluate((img) => Math.round(img.getBoundingClientRect().width))
    const zoomIn = zoom.getByRole('button', { name: 'Zoom in', exact: true })
    const zoomOut = zoom.getByRole('button', { name: 'Zoom out', exact: true })
    const fit = zoom.getByRole('button', { name: 'Fit map' })
    await expect(zoomIn).toBeEnabled()
    await expect.poll(width).toBe(2112)
    await expect(image).toHaveAttribute('sizes', '2112px')
    expect(await zoom.locator('[data-route-overlay]').boundingBox()).toEqual(
      await image.boundingBox(),
    )

    await viewport.scrollIntoViewIfNeeded()
    await expect
      .poll(() =>
        viewport.evaluate((view) => view.scrollHeight - view.clientHeight),
      )
      .toBe(0)
    const beforeDrag = await image.evaluate(
      (mapImage) => mapImage.getBoundingClientRect().x,
    )
    const box = await viewport.boundingBox()
    if (!box) throw new Error('Map viewport is not visible')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 100, y - 70, { steps: 5 })
    await page.mouse.up()
    await expect
      .poll(() =>
        image.evaluate((mapImage) => mapImage.getBoundingClientRect().x),
      )
      .toBeLessThan(beforeDrag)
    await expect(zoom).toBeVisible()

    const viewportBox = await viewport.boundingBox()
    if (!viewportBox) throw new Error('Map viewport is not visible')
    const dragTowardEdge = async (
      startFraction: number,
      endFraction: number,
    ) => {
      for (let attempt = 0; attempt < 8; attempt++) {
        await page.mouse.move(
          viewportBox.x + viewportBox.width * startFraction,
          y,
        )
        await page.mouse.down()
        await page.mouse.move(
          viewportBox.x + viewportBox.width * endFraction,
          y,
          { steps: 5 },
        )
        await page.mouse.up()
      }
    }

    await dragTowardEdge(0.8, 0.2)
    const viewportRight = viewportBox.x + viewportBox.width
    const imageRight = () =>
      image.evaluate((mapImage) => mapImage.getBoundingClientRect().right)
    await expect.poll(imageRight).toBeGreaterThanOrEqual(viewportRight - 1)
    await expect.poll(imageRight).toBeLessThanOrEqual(viewportRight + 1)

    await dragTowardEdge(0.2, 0.8)
    const imageLeft = () =>
      image.evaluate((mapImage) => mapImage.getBoundingClientRect().left)
    await expect.poll(imageLeft).toBeGreaterThanOrEqual(viewportBox.x - 1)
    await expect.poll(imageLeft).toBeLessThanOrEqual(viewportBox.x + 1)

    await page.mouse.wheel(0, 100)
    await expect.poll(width).toBe(2112)

    await zoomIn.click()
    await expect.poll(width).toBe(2200)
    await expect(zoomIn).toBeDisabled()
    await expect(image).toHaveAttribute('sizes', '2200px')
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(2200)

    await fit.click()
    const fitWidth = await viewport.evaluate((view) => view.clientWidth)
    await expect.poll(width).toBe(fitWidth)
    await expect(zoomOut).toBeDisabled()

    await zoomIn.click()
    await expect.poll(width).toBeGreaterThan(fitWidth)
  })

  const newTopos = [
    {
      id: 'the-waterfall',
      name: 'The Waterfall',
      count: 10,
      maxGrade: '6a+',
      filteredRoute: 8,
    },
    {
      id: 'kartelejka',
      name: 'Kartelejka',
      count: 16,
      maxGrade: '6a+',
      filteredRoute: 1,
    },
    {
      id: 'shkolata',
      name: 'The School',
      count: 7,
      maxGrade: '6a',
      filteredRoute: 3,
    },
  ]

  for (const { id, name, count, maxGrade, filteredRoute } of newTopos) {
    test(`filters routes at ${name} and links the topo to the table`, async ({
      page,
    }) => {
      await page.goto(`/en/climbing-guide/${id}/`)
      const area = page.getByRole('region', { name, exact: true })
      const rows = area.locator('tbody tr:visible')
      const map = area.locator('[data-climbing-map]')
      await expect(rows).toHaveCount(count)
      await expect
        .poll(() =>
          map
            .locator('img')
            .evaluate((image: HTMLImageElement) => image.naturalWidth),
        )
        .toBeGreaterThan(0)
      await expect(map.locator('[data-map-marker]:visible')).toHaveCount(count)
      await expect
        .poll(() =>
          map
            .locator('[data-map-route]')
            .evaluateAll(
              (routes) =>
                routes.filter(
                  (route) =>
                    (route as SVGGraphicsElement).getBBox().height > 20,
                ).length,
            ),
        )
        .toBe(count)

      await setGrade(page, 'Maximum', maxGrade)
      const row = area.locator(`#${id}-route-${filteredRoute}`)
      await expect(rows).toHaveCount(1)
      await expect(row).toBeVisible()
      await expect(map.locator('[data-map-route]:visible')).toHaveCount(1)
      await expect(map.locator('[data-map-marker]:visible')).toHaveCount(1)

      await expect(map.locator('[data-map-route]:visible')).toHaveCount(1)
      await map.locator(`[data-map-marker="${filteredRoute}"]`).click()
      await expect(page.locator('[data-selected-info]')).toBeVisible()
      await expect(page.locator('[data-previous-route]')).toBeDisabled()
      await expect(page.locator('[data-next-route]')).toBeDisabled()
      await page.getByRole('link', { name: 'View route' }).click()
      await expect(row).toBeFocused()
    })
  }

  test('keeps the School topo painted and within the page on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window)
      window.matchMedia = (query) => {
        const media = matchMedia(query)
        if (!query.includes('(pointer: coarse)')) return media

        const matches = media.matches
        let layoutReady = false
        Object.defineProperty(media, 'matches', {
          get: () => layoutReady && matches,
        })
        window.addEventListener(
          'map-layout-ready',
          () => {
            layoutReady = true
            media.dispatchEvent(new Event('change'))
          },
          { once: true },
        )
        return media
      }
    })
    await page.goto('/en/climbing-guide/shkolata/')

    const viewer = page.locator('#shkolata-map-zoom')
    const level = viewer.locator('[data-map-zoom-level]')
    await expect(viewer.locator('[data-map-surface]')).toHaveAttribute(
      'style',
      /width:/,
    )
    await expect(level).toHaveText('100%')
    await page.evaluate(() =>
      window.dispatchEvent(new Event('map-layout-ready')),
    )
    await expect(level).not.toHaveText('100%')

    const viewport = viewer.locator('[data-map-viewport]')
    await expect
      .poll(() =>
        viewport.evaluate((view) => ({
          mapOverflowsHorizontally:
            view.querySelector('img')!.getBoundingClientRect().width >
            view.clientWidth,
          mapOverflowsVertically:
            view.querySelector('img')!.getBoundingClientRect().height >
            view.clientHeight,
          pageOverflowsHorizontally:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        })),
      )
      .toEqual({
        mapOverflowsHorizontally: true,
        mapOverflowsVertically: false,
        pageOverflowsHorizontally: false,
      })

    const source = await page.request.get(
      '/assets/climbing-areas/routes/shkolata.svg',
    )
    await expect(source).toBeOK()
    const routePaint = await page.evaluate(
      (svg) => {
        const artwork = new DOMParser().parseFromString(svg, 'image/svg+xml')
        return [...artwork.querySelectorAll('g[id^="route-"]')].map((route) => [
          route.getAttribute('fill'),
          route.getAttribute('stroke'),
          route.getAttribute('stroke-width'),
        ])
      },
      await source.text(),
    )
    expect(routePaint).toEqual(
      Array.from({ length: 7 }, () => ['none', '#d91c5c', '2']),
    )
  })

  test('matches the School route with a split grade at either grade', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/shkolata/')
    const area = page.getByRole('region', { name: 'The School' })
    const row = area.locator('#shkolata-route-7')
    await setGrade(page, 'Maximum', '7a')
    await setGrade(page, 'Minimum', '7a')
    await expect(row).toBeVisible()
    await setGrade(page, 'Minimum', '6c+')
    await setGrade(page, 'Maximum', '6c+')
    await expect(row).toBeVisible()
    await expect(area.locator('[data-map-route="7"]:visible')).toHaveCount(1)
  })

  test('previews on hover, pins on click and opens the table only on request', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/zaslona/')
    const route = page.getByRole('link', { name: '1. Otryad 13', exact: true })
    const routeHit = page.locator('[data-route-hit="1"]')
    await route.evaluate((link) =>
      link.closest('[data-climbing-map]')?.scrollIntoView({ block: 'center' }),
    )
    const point = await route.evaluate(routeOnePoint)
    const illustration = page.locator('[data-climbing-map] img')
    const before = await illustration.boundingBox()
    await page.mouse.move(point.x, point.y)

    const preview = page.locator('[data-selected-info]')
    await expect(preview).toContainText('Otryad 13')
    await expect(preview).toContainText('7b+')
    await expect(preview).toContainText('30 m')
    await expect(preview).toContainText('Bolts 20')
    const share = preview.getByRole('button', { name: 'Share route' })
    await expect(share).toBeHidden()
    await expect(route).toHaveAttribute('data-highlighted', '')
    await expect
      .poll(() => routeHit.evaluate((hit) => hit.matches(':hover')))
      .toBe(true)

    expect(await illustration.boundingBox()).toEqual(before)
    await page.mouse.click(point.x, point.y)
    await expect(page).toHaveURL(/#zaslona-map-route-1$/)
    await expect(share).toBeVisible()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    const pinnedMarker = page.locator('[data-map-marker="1"]')
    const otherRoute = page.locator('[data-map-route="2"]')
    await expect(pinnedMarker).toHaveAttribute('data-highlighted', '')
    await expect(otherRoute).toHaveCSS('opacity', '0.3')
    await page.locator('[data-map-marker="2"]').hover()
    await expect(preview).toContainText('2. He must')
    await expect(route).toHaveCSS('opacity', '1')
    await expect(route).toHaveCSS('--route-width', '7')
    await expect(pinnedMarker).toHaveCSS('opacity', '1')
    await expect(otherRoute).toHaveCSS('--route-width', '5')
    await expect(page.locator('[data-map-route="3"]')).toHaveCSS(
      'opacity',
      '0.3',
    )
    await page.mouse.move(1, 1)
    await expect(preview).toContainText('1. Otryad 13')
    await expect(otherRoute).toHaveCSS('opacity', '0.3')
    await page.getByRole('link', { name: 'View route' }).click()
    await expect(page).toHaveURL(/#zaslona-route-1$/)
    await expect(page.locator('#zaslona-route-1')).toBeFocused()
    await expect(page.locator('#zaslona-route-1')).toBeInViewport()
    await expect(preview).toBeHidden()
  })

  test('opens and highlights table routes on the zoomed map', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/en/climbing-guide/zaslona/')

    const route = page.locator('#zaslona-map-route-1')
    await expect(route).not.toBeInViewport()
    await page.getByRole('link', { name: 'Show Otryad 13 on the map' }).click()
    await expect(page).toHaveURL(/#zaslona-map-route-1$/)
    await expect(route).toBeInViewport()
    await expect(route).toBeFocused()
    await expect(route).toHaveCSS('--route-width', '7')

    const nextRoute = page.locator('#zaslona-map-route-2')
    await page.locator('#zaslona-route-2').getByRole('link').press('Enter')
    await expect(page).toHaveURL(/#zaslona-map-route-2$/)
    await expect(nextRoute).toBeInViewport()
    await expect(nextRoute).toBeFocused()
    await expect(nextRoute).toHaveCSS('--route-width', '7')
    await expect(route).not.toHaveCSS('--route-width', '7')
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-selected-info]')).toBeHidden()
    await expect(page.locator('[data-pinned]')).toHaveCount(0)
    await nextRoute.press('Enter')
    await expect(nextRoute).toHaveAttribute('data-pinned', '')
  })

  test('Escape from route details returns focus to the map', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/zaslona/')
    await page.getByRole('link', { name: 'Show Otryad 13 on the map' }).click()
    await expect(page.locator('[data-selected-info]')).toBeVisible()

    await page.getByRole('link', { name: 'View route' }).focus()
    await page.keyboard.press('Escape')

    await expect(page.locator('[data-map-viewport]')).toBeFocused()
    await expect(page.locator('[data-selected-info]')).toBeHidden()
  })

  test('modifier-clicking a route table link opens its map bookmark separately', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/zaslona/')
    const routeLink = page.getByRole('link', {
      name: 'Show Otryad 13 on the map',
    })
    const popupPromise = page.context().waitForEvent('page')

    await routeLink.click({ modifiers: ['Control'] })

    const popup = await popupPromise
    await expect(popup).toHaveURL(/#zaslona-map-route-1$/)
    await expect(page.locator('[data-pinned]')).toHaveCount(0)
    await popup.close()
  })

  test('previews both parts of a route with an extension', async ({ page }) => {
    await page.goto('/en/climbing-guide/zaslona/')
    const map = page.locator('[data-climbing-map]:visible')
    const preview = page.locator('[data-selected-info]')
    const names = preview.locator('[data-preview-name]')
    const grades = preview.locator('[data-preview-grade]')
    const bolts = preview.locator('[data-preview-bolts]')

    await map.locator('[data-map-marker="20"]').hover()
    await expect(names).toHaveText(['20. Dusty boy', '21. Dusty boy ext.'])
    await expect(grades).toHaveText(['6c+', '7c'])
    await expect(bolts).toHaveText(['9', '18'])

    await map.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const sharedLine = map.locator('[data-map-route="20"]')
    const sharedPoint = await sharedLine.evaluate((route: SVGAElement) => {
      const matrix = route.getScreenCTM()
      if (!matrix) throw new Error('Route overlay is not in view')
      const { x, y } = new DOMPoint(1120.31, 553.68).matrixTransform(matrix)
      return { x, y }
    })
    await page.mouse.move(sharedPoint.x, sharedPoint.y)
    await expect(names).toHaveText(['20. Dusty boy', '21. Dusty boy ext.'])

    const upperPoint = await map
      .locator('[data-map-route="24"]')
      .evaluate((link: SVGAElement) => {
        const matrix = link.getScreenCTM()
        if (!matrix) throw new Error('Route overlay is not in view')
        // A point on route 24 above the intermediate anchor of route 23.
        const { x, y } = new DOMPoint(1178.71, 273.68).matrixTransform(matrix)
        return { x, y }
      })
    await page.mouse.move(upperPoint.x, upperPoint.y)
    await expect(names).toHaveText([
      '23. Kamak, nozhitsa, hartia',
      '24. Kamak, nozhitsa, hartia ext.',
    ])
    await expect(grades).toHaveText(['6c+', '7c'])

    await setGrade(page, 'Maximum', '6c+')
    await expect(map.locator('[data-map-route="21"]')).toBeHidden()
    await map.locator('[data-map-marker="20"]').hover()
    await expect(names).toHaveText(['20. Dusty boy'])
  })

  test.describe('touch interaction', () => {
    test.use({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    })

    test('can drag either handle away from a single grade', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      const filter = page.locator('[data-grade-controls]')
      await expect(filter.getByRole('combobox')).toHaveCount(0)
      const values = filter.locator('[data-grade-value]')
      const session = await page.context().newCDPSession(page)
      for (const bound of ['Minimum', 'Maximum'] as const) {
        await setGrade(page, 'Minimum', '7a')
        await setGrade(page, 'Maximum', '7a')
        await expect(values).toHaveText(['7a', '7a'])
        const index = bound === 'Minimum' ? 0 : 1
        const label = await values.nth(index).boundingBox()
        const slider = filter.getByRole('slider').nth(index)
        const box = await slider.boundingBox()
        const x = label!.x + label!.width / 2
        const y = box!.y + box!.height / 2
        const steps = await slider.evaluate(
          (input: HTMLInputElement) => Number(input.max) - Number(input.min),
        )
        const delta = (box!.width - label!.width) / steps
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x, y }],
        })
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (index ? delta : -delta), y }],
        })
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        })
        await expect(values).toHaveText(index ? ['7a', '7a+'] : ['6c+', '7a'])
      }
      await filter.getByRole('button', { name: 'Reset' }).tap()
      await expect(values).toHaveText(['5a+', '8c+'])
      await expect(filter.locator('[data-match-count]')).toHaveText(
        '40 of 40 routes',
      )
    })

    test('chooses the nearer of two adjacent lines and clears on blank space', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      const viewport = page.locator('[data-map-viewport]')
      await viewport.evaluate((el) =>
        el.scrollIntoView({ block: 'start', behavior: 'instant' }),
      )
      const overlay = page.locator('[data-route-overlay]')
      // At y=325 routes 18 and 19 run about 26 source pixels apart.
      for (const [x, number] of [
        [1090, 18],
        [1102, 19],
      ]) {
        const point = await overlay.evaluate((svg: SVGSVGElement, x) => {
          const point = new DOMPoint(x, 325).matrixTransform(
            svg.getScreenCTM()!,
          )
          return { x: point.x, y: point.y }
        }, x)
        await page.touchscreen.tap(point.x, point.y)
        await expect(page.locator('[data-pinned]')).toHaveAttribute(
          'data-map-route',
          String(number),
        )
      }
      await page.locator('[data-map-zoom-fit]').tap()
      await viewport.evaluate((el) =>
        el.scrollIntoView({ block: 'start', behavior: 'instant' }),
      )
      await page.touchscreen.tap(60, 290)
      await expect(page.locator('[data-selected-info]')).toBeHidden()
      await expect(page.locator('[data-highlighted]')).toHaveCount(0)
    })

    test('selects the route when tapping its map marker', async ({ page }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      const viewport = page.locator('[data-map-viewport]')
      const marker = page.locator('[data-map-marker="1"]')
      await marker.scrollIntoViewIfNeeded()

      const point = await marker.evaluate((element) => {
        const bounds = element.getBoundingClientRect()
        return {
          x: bounds.left + bounds.width / 2,
          y: bounds.top + bounds.height / 2,
        }
      })
      await viewport.evaluate((element, point) => {
        element.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            pointerType: 'touch',
            isPrimary: true,
            clientX: point.x,
            clientY: point.y,
          }),
        )
        element.dispatchEvent(
          new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            detail: 1,
            clientX: point.x,
            clientY: point.y,
          }),
        )
      }, point)

      await expect(page.locator('[data-pinned]')).toHaveAttribute(
        'data-map-route',
        '1',
      )
    })

    test('selects a matching upper pitch from a retained lower line', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/blue-wheel/')
      await setGrade(page, 'Minimum', '8b')
      const viewport = page.locator('[data-map-viewport]')
      const lowerPitch = viewport.locator('[data-supporting-pitch="25"]')
      await expect(lowerPitch).toHaveAttribute('data-supported-route', '27')

      // Filtering zooms and pans the map over separate frames. Center the
      // viewer and wait for the line to stabilize before measuring the tap.
      await viewport.evaluate((element) =>
        element.scrollIntoView({ block: 'center', behavior: 'instant' }),
      )
      await expect(lowerPitch).toBeInViewport()
      await lowerPitch.scrollIntoViewIfNeeded()
      const point = await lowerPitch.evaluate(blueWheelLowerPitchPoint)

      await page.touchscreen.tap(point.x, point.y)
      await expect(viewport.locator('[data-pinned]')).toHaveAttribute(
        'data-map-route',
        '27',
      )
      await expect(
        page.locator('[data-selected-info]').locator('[data-preview-name]'),
      ).toHaveText(['27. Chetprom L3'])
      await page.getByRole('link', { name: 'View route' }).tap()
      await expect(page.locator('#blue-wheel-route-27')).toBeFocused()
    })

    test('pinches to zoom the map without activating a route', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      const zoom = page.locator('#zaslona-map-zoom')
      const viewport = zoom.getByRole('region', { name: 'Climbing map viewer' })
      const zoomIn = zoom.getByRole('button', { name: 'Zoom in' })
      const zoomOut = zoom.getByRole('button', { name: 'Zoom out' })
      const image = zoom.locator('[data-climbing-map] img')
      const imageWidth = () =>
        image.evaluate((img) => img.getBoundingClientRect().width)
      await expect(zoomOut).toBeEnabled()
      const openingWidth = await imageWidth()
      await zoomIn.tap()
      await expect.poll(imageWidth).toBeGreaterThan(openingWidth)
      const zoomedInWidth = await imageWidth()
      await zoomOut.tap()
      await expect.poll(imageWidth).toBeLessThan(zoomedInWidth)
      await zoom.getByRole('button', { name: 'Fit map' }).tap()
      await expect(zoomOut).toBeDisabled()
      const fitWidth = await imageWidth()
      await viewport.scrollIntoViewIfNeeded()
      const box = await viewport.boundingBox()
      if (!box) throw new Error('Map viewport is not visible')
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      const points = (radius: number) => [
        { x: x - radius, y, id: 1 },
        { x: x + radius, y, id: 2 },
      ]
      const session = await page.context().newCDPSession(page)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: points(30),
      })
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(70),
      })
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })

      await expect.poll(imageWidth).toBeGreaterThan(fitWidth)
      await expect(zoomOut).toBeEnabled()
      const pinchedWidth = await imageWidth()
      await zoomOut.tap()
      await expect.poll(imageWidth).toBeLessThan(pinchedWidth)
      await expect(zoom).toBeVisible()
      await expect(page.locator('[data-selected-info]')).toBeHidden()
    })

    test('keeps a tapped route pinned through panning and zooming until View route', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      const zoom = page.locator('#zaslona-map-zoom')
      const route = zoom.getByRole('link', {
        name: '1. Otryad 13',
        exact: true,
      })
      // Pan to the leftmost routes before tapping. Native scrolling alone
      // cannot move a transformed SVG beyond its left clipping boundary.
      const viewport = zoom.locator('[data-map-viewport]')
      await viewport.focus()
      for (let i = 0; i < 10; i++) await viewport.press('ArrowLeft')
      await expect(route).toBeInViewport()
      await route.evaluate((line) =>
        line.scrollIntoView({ block: 'center', inline: 'center' }),
      )
      const point = await route.evaluate(routeOnePoint)

      await page.touchscreen.tap(point.x, point.y)
      await expect(page.locator('[data-selected-info]')).toContainText(
        'Otryad 13',
      )
      await expect(route).toHaveAttribute('data-highlighted', '')
      await expect(page).not.toHaveURL(/#zaslona-route-1$/)

      await expect(page).toHaveURL(/#zaslona-map-route-1$/)
      const session = await page.context().newCDPSession(page)
      const start = await route.evaluate(routeOnePoint)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [start],
      })
      for (const shift of [30, 60, 90]) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: start.x - shift, y: start.y }],
        })
      }
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
      await session.detach()
      await expect
        .poll(async () => (await route.evaluate(routeOnePoint)).x)
        .toBeLessThan(start.x - 30)
      await expect(route).toHaveAttribute('data-pinned', '')
      await zoom.locator('[data-map-zoom-out]').tap()
      await expect(page.locator('[data-selected-info]')).toContainText(
        'Otryad 13',
      )
      await page.getByRole('button', { name: 'Next', exact: true }).tap()
      await expect(page).toHaveURL(/#zaslona-map-route-2$/)
      await page.getByRole('button', { name: 'Previous', exact: true }).tap()
      await expect(page).toHaveURL(/#zaslona-map-route-1$/)
      await page.getByRole('link', { name: 'View route' }).tap()
      await expect(page.locator('[data-selected-info]')).toBeHidden()
      await expect(page).toHaveURL(/#zaslona-route-1$/)
      await expect(page.locator('#zaslona-route-1')).toBeFocused()
      await expect(page.locator('#zaslona-route-1')).toBeInViewport()
    })
  })
})
