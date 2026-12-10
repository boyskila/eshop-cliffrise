import { expect, test } from '@playwright/test'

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
  test('renders the localized climbing map and all routes', async ({
    page,
  }) => {
    await page.goto('/bg/climbing-guide/')

    await expect(
      page.getByRole('heading', { name: 'Катерачни обекти', level: 1 }),
    ).toBeVisible()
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

  test('shows and filters the interactive Roofs topo', async ({ page }) => {
    await page.goto('/en/climbing-guide/zaslona/')

    const zaslonaLink = page.getByRole('link', { name: 'Zaslon', exact: true })
    const nextAreaLink = page.getByRole('link', {
      name: 'The Roofs',
      exact: true,
    })
    const zaslonaPanel = page.locator('[data-area-detail="zaslona"]')
    const nextAreaPanel = page.locator('[data-area-detail="the-roofs"]')

    await expect(zaslonaLink).toHaveAttribute('aria-current', 'page')
    await expect(zaslonaPanel).toBeVisible()
    await expect(nextAreaPanel).toBeHidden()

    await nextAreaLink.click()

    await expect(page).toHaveURL('/en/climbing-guide/the-roofs/')
    await expect(nextAreaLink).toHaveAttribute('aria-current', 'page')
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
      map.getByRole('tooltip').locator('[data-preview-name]'),
    ).toHaveText(['6. Къкренски дъждобран', '7. Къкренски дъждобран ext.'])
    await nextAreaPanel
      .getByRole('combobox', { name: 'Maximum grade' })
      .selectOption({
        label: '7b',
      })
    await expect(
      nextAreaPanel.locator('tbody tr:visible td:nth-child(3)'),
    ).toHaveText(['7b', '7b', '7a+'])
    await expect(map.locator('[data-map-route]:visible')).toHaveCount(3)

    await map.locator('[data-map-marker="4"]').click()
    await expect(page.locator('#the-roofs-route-4')).toBeFocused()

    await zaslonaLink.click()
    await expect(zaslonaPanel).toBeVisible()
    await expect(zaslonaLink).toHaveAttribute('aria-current', 'page')
  })

  test('filters the route table and the zoomable map by an inclusive grade range', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/zaslona/')

    const min = page.getByRole('slider', { name: 'Minimum grade' })
    const max = page.getByRole('slider', { name: 'Maximum grade' })
    const minSelect = page.getByRole('combobox', { name: 'Minimum grade' })
    const maxSelect = page.getByRole('combobox', { name: 'Maximum grade' })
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

    await minSelect.selectOption({ label: '6c+' })
    await maxSelect.selectOption({ label: '7a' })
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
    await minSelect.selectOption({ label: '8c+' })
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
    await expect(
      page.getByRole('link', { name: 'Blue Wheel', exact: true }),
    ).toHaveAttribute('aria-current', 'page')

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
      map.getByRole('tooltip').locator('[data-preview-name]'),
    ).toHaveText(['1. Конан', '2. Конан ext.', '3. Конан - десен вариант'])

    await area.getByRole('combobox', { name: 'Maximum grade' }).selectOption({
      label: '6a',
    })
    await expect(table.locator('tbody tr:visible')).toHaveCount(3)
    await expect(map.locator('[data-map-route]:visible')).toHaveCount(3)
    await expect(map.locator('[data-map-marker]:visible')).toHaveCount(3)
    await map.locator('[data-map-marker="1"]').hover()
    await expect(
      map.getByRole('tooltip').locator('[data-preview-name]'),
    ).toHaveText(['1. Конан'])

    await map.locator('[data-map-marker="1"]').click()
    await expect(page).toHaveURL(/#blue-wheel-route-1$/)
    await expect(page.locator('#blue-wheel-route-1')).toBeFocused()

    await page.getByRole('link', { name: 'Zaslon', exact: true }).click()
    await expect(
      page.getByRole('region', { name: 'Zaslon' }).locator('tbody tr:visible'),
    ).toHaveCount(40)
  })

  test('previews Blue Wheel branches separately above the shared start', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')
    const map = page.locator('[data-climbing-map]')
    await map.scrollIntoViewIfNeeded()

    const names = map.getByRole('tooltip').locator('[data-preview-name]')
    const branches = [
      {
        number: 21,
        name: '21. Лудо Младо ext.',
        point: { x: 846.29, y: 492.33 },
      },
      { number: 22, name: '22. Лудо Биле', point: { x: 887.01, y: 461.39 } },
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
      '20. Лудо Младо',
      '21. Лудо Младо ext.',
      '22. Лудо Биле',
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
      '20. Лудо Младо',
      '21. Лудо Младо ext.',
      '22. Лудо Биле',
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

  test('keeps the lower pitches of matching Blue Wheel routes on the map', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/blue-wheel/')

    await page
      .getByRole('combobox', { name: 'Minimum grade' })
      .selectOption({ label: '8a+' })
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
    const names = map.getByRole('tooltip').locator('[data-preview-name]')
    await expect(names).toHaveText(['27. Четпром L3'])
    await expect(
      map.locator('[data-pitch-chain-highlight="25"]:visible use'),
    ).toHaveCount(3)

    await page.locator('#blue-wheel-route-27').getByRole('link').click()
    await expect(upperPitch).toBeFocused()
    await expect(page).toHaveURL(/#blue-wheel-map-route-27$/)
    await page.keyboard.press('Escape')
    await expect(highlightedPitches).toHaveCount(2)
    await expect(highlightedPitches.nth(0)).toHaveAttribute(
      'href',
      /#route-25$/,
    )
    await expect(highlightedPitches.nth(1)).toHaveAttribute(
      'href',
      /#route-26$/,
    )

    await page
      .getByRole('combobox', { name: 'Maximum grade' })
      .selectOption({ label: '8b' })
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
      image.evaluate((img) => img.getBoundingClientRect().width)
    const zoomIn = zoom.getByRole('button', { name: 'Zoom in', exact: true })
    const zoomOut = zoom.getByRole('button', { name: 'Zoom out', exact: true })
    const fit = zoom.getByRole('button', { name: 'Fit map' })
    await expect(zoomIn).toBeEnabled()
    await expect.poll(width).toBe(1980)
    await expect(image).toHaveAttribute('sizes', '1980px')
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
    await expect
      .poll(imageLeft)
      .toBeGreaterThanOrEqual(viewportBox.x - 1)
    await expect.poll(imageLeft).toBeLessThanOrEqual(viewportBox.x + 1)

    await page.mouse.wheel(0, 100)
    await expect.poll(width).toBe(1980)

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

      await area.getByRole('combobox', { name: 'Maximum grade' }).selectOption({
        label: maxGrade,
      })
      const row = area.locator(`#${id}-route-${filteredRoute}`)
      await expect(rows).toHaveCount(1)
      await expect(row).toBeVisible()
      await expect(map.locator('[data-map-route]:visible')).toHaveCount(1)
      await expect(map.locator('[data-map-marker]:visible')).toHaveCount(1)

      await expect(map.locator('[data-map-route]:visible')).toHaveCount(1)
      await map.locator(`[data-map-marker="${filteredRoute}"]`).click()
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
    const min = area.getByRole('combobox', { name: 'Minimum grade' })
    const max = area.getByRole('combobox', { name: 'Maximum grade' })
    await max.selectOption({ label: '7a' })
    await min.selectOption({ label: '7a' })
    await expect(row).toBeVisible()
    await min.selectOption({ label: '6c+' })
    await max.selectOption({ label: '6c+' })
    await expect(row).toBeVisible()
    await expect(area.locator('[data-map-route="7"]:visible')).toHaveCount(1)
  })

  test('previews a hovered line and jumps to its table row on click', async ({
    page,
  }) => {
    await page.goto('/en/climbing-guide/zaslona/')
    const route = page.getByRole('link', { name: '1. Отряд 13', exact: true })
    const routeHit = page.locator('[data-route-hit="1"]')
    await route.evaluate((link) =>
      link.closest('[data-climbing-map]')?.scrollIntoView({ block: 'center' }),
    )
    const point = await route.evaluate(routeOnePoint)
    await page.mouse.move(point.x, point.y)

    const preview = page.getByRole('tooltip')
    await expect(preview).toContainText('Отряд 13')
    await expect(preview).toContainText('7b+')
    await expect(preview).toContainText('30 m')
    await expect(preview).toContainText('Bolts 20')
    await expect(route).toHaveAttribute('data-highlighted', '')
    await expect
      .poll(() => routeHit.evaluate((hit) => hit.matches(':hover')))
      .toBe(true)

    await page.mouse.click(point.x, point.y)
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
    await page.getByRole('link', { name: 'Show Отряд 13 on the map' }).click()
    await expect(page).toHaveURL(/#zaslona-map-route-1$/)
    await expect(route).toBeInViewport()
    await expect(route).toBeFocused()
    await expect(route).toHaveCSS('--route-width', '10')

    const nextRoute = page.locator('#zaslona-map-route-2')
    await page.locator('#zaslona-route-2').getByRole('link').press('Enter')
    await expect(page).toHaveURL(/#zaslona-map-route-2$/)
    await expect(nextRoute).toBeInViewport()
    await expect(nextRoute).toBeFocused()
    await expect(nextRoute).toHaveCSS('--route-width', '10')
    await expect(route).not.toHaveCSS('--route-width', '10')
  })

  test('previews both parts of a route with an extension', async ({ page }) => {
    await page.goto('/en/climbing-guide/zaslona/')
    const map = page.locator('[data-climbing-map]:visible')
    const preview = map.getByRole('tooltip')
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
      '23. Камък, ножица, хартия',
      '24. Камък, ножица, хартия ext.',
    ])
    await expect(grades).toHaveText(['6c+', '7c'])

    await page.getByRole('combobox', { name: 'Maximum grade' }).selectOption({
      label: '6c+',
    })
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

    test('taps a retained lower line to preview and open the matching upper pitch', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/blue-wheel/')
      await page
        .getByRole('combobox', { name: 'Minimum grade' })
        .selectOption({ label: '8b' })
      const lowerPitch = page.locator('[data-supporting-pitch="25"]')
      await lowerPitch.evaluate((pitch) =>
        pitch.scrollIntoView({ block: 'center', inline: 'center' }),
      )
      const point = await lowerPitch.evaluate(blueWheelLowerPitchPoint)

      await page.touchscreen.tap(point.x, point.y)
      await expect(
        page.getByRole('tooltip').locator('[data-preview-name]'),
      ).toHaveText(['27. Четпром L3'])
      await page.touchscreen.tap(point.x, point.y)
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
      await expect(zoom.getByRole('tooltip')).toBeHidden()
    })

    test('previews on first tap and goes to the route from the zoomed map on the second', async ({
      page,
    }) => {
      await page.goto('/en/climbing-guide/zaslona/')
      const zoom = page.locator('#zaslona-map-zoom')
      const route = zoom.getByRole('link', { name: '1. Отряд 13', exact: true })
      await route.evaluate((line) =>
        line.scrollIntoView({ block: 'center', inline: 'center' }),
      )
      const point = await route.evaluate(routeOnePoint)

      await page.touchscreen.tap(point.x, point.y)
      await expect(zoom.getByRole('tooltip')).toContainText('Отряд 13')
      await expect(route).toHaveAttribute('data-highlighted', '')
      await expect(page).not.toHaveURL(/#zaslona-route-1$/)

      await page.touchscreen.tap(point.x, point.y)
      await expect(zoom.getByRole('tooltip')).toBeHidden()
      await expect(page).toHaveURL(/#zaslona-route-1$/)
      await expect(page.locator('#zaslona-route-1')).toBeFocused()
      await expect(page.locator('#zaslona-route-1')).toBeInViewport()
    })
  })
})
