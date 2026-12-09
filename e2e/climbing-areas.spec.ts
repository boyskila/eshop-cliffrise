import { expect, test } from '@playwright/test'

const routeOnePoint = (route: SVGAElement) => {
  const matrix = route.getScreenCTM()
  if (!matrix) throw new Error('Route overlay is not in view')
  // A point on the vertical section of route 1 in the source SVG.
  const { x, y } = new DOMPoint(105.15, 320).matrixTransform(matrix)
  return { x, y }
}

test.describe('Climbing areas page', () => {
  test('renders the localized climbing map and all routes', async ({
    page,
  }) => {
    await page.goto('/bg/climbing-areas/')

    await expect(
      page.getByRole('heading', { name: 'Катерачни обекти' }),
    ).toBeVisible()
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

  test('shows and filters the interactive Roofs topo', async ({ page }) => {
    await page.goto('/en/climbing-areas/')

    const zaslonaTab = page.getByRole('button', { name: 'Zaslon' })
    const nextAreaTab = page.getByRole('button', { name: 'The Roofs' })
    const zaslonaPanel = page.locator('[data-area-detail="zaslona"]')
    const nextAreaPanel = page.locator('[data-area-detail="the-roofs"]')

    await expect(zaslonaTab).toHaveAttribute('aria-pressed', 'true')
    await expect(zaslonaPanel).toBeVisible()
    await expect(nextAreaPanel).toBeHidden()

    await nextAreaTab.click()

    await expect(nextAreaTab).toHaveAttribute('aria-pressed', 'true')
    await expect(zaslonaPanel).toBeHidden()
    await expect(nextAreaPanel).toBeVisible()
    await expect(nextAreaPanel.locator('tbody tr:visible')).toHaveCount(16)
    const map = nextAreaPanel.locator('[data-climbing-map]').first()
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

    await nextAreaPanel.getByRole('button', { name: 'Enlarge map' }).click()
    const zoom = page.getByRole('dialog', { name: 'Enlarged map of The Roofs' })
    await zoom.locator('[data-map-marker="4"]').click()
    await expect(zoom).toBeHidden()
    await expect(page.locator('#the-roofs-route-4')).toBeFocused()

    await zaslonaTab.click()
    await expect(zaslonaPanel).toBeVisible()
    await expect(zaslonaTab).toHaveAttribute('aria-pressed', 'true')
  })

  test('filters the route table and both maps by an inclusive grade range', async ({
    page,
  }) => {
    await page.goto('/en/climbing-areas/')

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

    await page.getByRole('button', { name: 'Enlarge map' }).click()
    const zoom = page.getByRole('dialog', { name: 'Enlarged map of Zaslon' })
    await expect(zoom.locator('[data-map-route]:visible')).toHaveCount(6)
    await expect(zoom.locator('[data-map-marker]:visible')).toHaveCount(6)
    await zoom.getByRole('button', { name: 'Close map' }).click()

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
    await page.goto('/en/climbing-areas/')
    const tab = page.getByRole('button', { name: 'Blue Wheel' })
    await tab.click()
    await expect(tab).toHaveAttribute('aria-pressed', 'true')

    const area = page.getByRole('region', { name: 'Blue Wheel' })
    const table = area.getByRole('table', {
      name: 'Climbing routes at Blue Wheel',
    })
    const map = area.locator('[data-climbing-map]').first()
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

    await area.getByRole('button', { name: 'Enlarge map' }).click()
    const zoom = page.getByRole('dialog', {
      name: 'Enlarged map of Blue Wheel',
    })
    await expect(zoom.locator('[data-map-route]:visible')).toHaveCount(3)
    await zoom.locator('[data-map-marker="1"]').click()
    await expect(zoom).toBeHidden()
    await expect(page).toHaveURL(/#blue-wheel-route-1$/)
    await expect(page.locator('#blue-wheel-route-1')).toBeFocused()

    await page.getByRole('button', { name: 'Zaslon', exact: true }).click()
    await expect(
      page.getByRole('region', { name: 'Zaslon' }).locator('tbody tr:visible'),
    ).toHaveCount(40)
  })

  test('opens and closes the enlarged map dialog', async ({ page }) => {
    await page.goto('/bg/climbing-areas/')

    await page.getByRole('button', { name: 'Увеличи картата' }).click()

    const mapDialog = page.getByRole('dialog', {
      name: 'Увеличена карта на обект Заслона',
    })
    await expect(mapDialog).toBeVisible()
    await mapDialog.getByRole('button', { name: 'Затвори картата' }).click()
    await expect(mapDialog).not.toBeVisible()
  })

  test('zooms and pans the original map without enlarging past its pixel width', async ({
    page,
  }) => {
    await page.goto('/en/climbing-areas/')
    await page.getByRole('button', { name: 'Enlarge map' }).click()
    const zoom = page.getByRole('dialog', { name: 'Enlarged map of Zaslon' })
    const viewport = zoom.getByRole('region', { name: 'Climbing map viewer' })
    const image = zoom.getByRole('img', {
      name: 'Map of the climbing routes at Zaslon',
    })
    const width = () =>
      image.evaluate((img) => img.getBoundingClientRect().width)
    const zoomIn = zoom.getByRole('button', { name: 'Zoom in', exact: true })
    const zoomOut = zoom.getByRole('button', { name: 'Zoom out', exact: true })
    const fit = zoom.getByRole('button', { name: 'Fit map' })
    const fitWidth = await width()

    await expect(zoomOut).toBeDisabled()
    await zoomIn.click()
    await expect.poll(width).toBeGreaterThan(fitWidth)
    const widthAfterButton = await width()
    await viewport.hover()
    await page.mouse.wheel(0, -160)
    await expect.poll(width).toBeGreaterThan(widthAfterButton)

    for (let step = 0; step < 12 && !(await zoomIn.isDisabled()); step++) {
      await zoomIn.click()
    }
    await expect(zoomIn).toBeDisabled()
    await expect
      .poll(width)
      .toBe(await image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    expect(await zoom.locator('[data-route-overlay]').boundingBox()).toEqual(
      await image.boundingBox(),
    )

    const beforeDrag = await viewport.evaluate((view) => view.scrollLeft)
    const box = await viewport.boundingBox()
    if (!box) throw new Error('Map viewport is not visible')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 100, y, { steps: 5 })
    await page.mouse.up()
    await expect
      .poll(() => viewport.evaluate((view) => view.scrollLeft))
      .toBeGreaterThan(beforeDrag)
    await expect(zoom).toBeVisible()

    await fit.click()
    await expect.poll(width).toBe(fitWidth)
    await expect(zoomOut).toBeDisabled()
    await expect
      .poll(() => viewport.evaluate((view) => view.scrollLeft))
      .toBe(0)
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
      await page.goto('/en/climbing-areas/')
      await page.getByRole('button', { name, exact: true }).click()
      const area = page.getByRole('region', { name, exact: true })
      const rows = area.locator('tbody tr:visible')
      const map = area.locator('[data-climbing-map]').first()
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

      await area.getByRole('button', { name: 'Enlarge map' }).click()
      const zoom = page.getByRole('dialog', { name: `Enlarged map of ${name}` })
      await expect(zoom.locator('[data-map-route]:visible')).toHaveCount(1)
      await zoom.locator(`[data-map-marker="${filteredRoute}"]`).click()
      await expect(zoom).toBeHidden()
      await expect(row).toBeFocused()
    })
  }

  test('matches the School route with a split grade at either grade', async ({
    page,
  }) => {
    await page.goto('/en/climbing-areas/')
    await page.getByRole('button', { name: 'The School', exact: true }).click()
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
    await page.goto('/en/climbing-areas/')
    const route = page.getByRole('link', { name: '1. Отряд 13', exact: true })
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
      .poll(() => route.evaluate((link) => link.matches(':hover')))
      .toBe(true)

    await page.mouse.click(point.x, point.y)
    await expect(page).toHaveURL(/#zaslona-route-1$/)
    await expect(page.locator('#zaslona-route-1')).toBeFocused()
    await expect(page.locator('#zaslona-route-1')).toBeInViewport()
    await expect(preview).toBeHidden()
  })

  test('previews both parts of a route with an extension', async ({ page }) => {
    await page.goto('/en/climbing-areas/')
    const map = page.locator('[data-climbing-map]').first()
    const preview = map.getByRole('tooltip')
    const names = preview.locator('[data-preview-name]')
    const grades = preview.locator('[data-preview-grade]')
    const bolts = preview.locator('[data-preview-bolts]')

    await map.locator('[data-map-marker="20"]').hover()
    await expect(names).toHaveText(['20. Dusty boy', '21. Dusty boy ext.'])
    await expect(grades).toHaveText(['6c+', '7c'])
    await expect(bolts).toHaveText(['9', '18'])

    await map.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const upperPoint = await map
      .locator('[data-map-route="24"]')
      .evaluate((link: SVGAElement) => {
        const matrix = link.getScreenCTM()
        if (!matrix) throw new Error('Route overlay is not in view')
        // A point on route 24 above the intermediate anchor of route 23.
        const { x, y } = new DOMPoint(1008.4, 220).matrixTransform(matrix)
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
    await expect(names).toHaveText(['20. Dusty boy', '21. Dusty boy ext.'])
  })

  test.describe('touch interaction', () => {
    test.use({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    })

    test('pinches to zoom the map without activating a route', async ({
      page,
    }) => {
      await page.goto('/en/climbing-areas/')
      await page.getByRole('button', { name: 'Enlarge map' }).tap()
      const zoom = page.getByRole('dialog', { name: 'Enlarged map of Zaslon' })
      const viewport = zoom.getByRole('region', { name: 'Climbing map viewer' })
      const image = zoom.getByRole('img', {
        name: 'Map of the climbing routes at Zaslon',
      })
      const imageWidth = () =>
        image.evaluate((img) => img.getBoundingClientRect().width)
      const fitWidth = await imageWidth()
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
      await expect(zoom).toBeVisible()
      await expect(zoom.getByRole('tooltip')).toBeHidden()
    })

    test('previews on first tap and goes to the route from the enlarged map on the second', async ({
      page,
    }) => {
      await page.goto('/en/climbing-areas/')
      await page.getByRole('button', { name: 'Enlarge map' }).tap()
      const zoom = page.getByRole('dialog', { name: 'Enlarged map of Zaslon' })
      const route = zoom.getByRole('link', { name: '1. Отряд 13', exact: true })
      const point = await route.evaluate(routeOnePoint)

      await page.touchscreen.tap(point.x, point.y)
      await expect(zoom.getByRole('tooltip')).toContainText('Отряд 13')
      await expect(route).toHaveAttribute('data-highlighted', '')
      await expect(page).not.toHaveURL(/#zaslona-route-1$/)

      await page.touchscreen.tap(point.x, point.y)
      await expect(zoom).toBeHidden()
      await expect(page).toHaveURL(/#zaslona-route-1$/)
      await expect(page.locator('#zaslona-route-1')).toBeFocused()
      await expect(page.locator('#zaslona-route-1')).toBeInViewport()
    })
  })
})
