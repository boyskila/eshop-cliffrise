import { expect, test } from '@playwright/test'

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
      .toBe(0)
  })

  test.describe('mobile swipes', () => {
    test.use({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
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
            .evaluate((map) => map.clientWidth)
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
        await session.detach()
      }
    })

    test('opens the guide and a sector zoomed in on a wide touch viewport', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 844, height: 390 })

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
      expect(imageBox.height).toBeCloseTo(viewportBox.height * 0.9, 0)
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
      shelter: 'https://maps.app.goo.gl/ofe5ph1Hp81nbxWA8',
    }
    for (const [id, destination] of Object.entries(destinations)) {
      const link = map.locator(`[data-guide-link="${id}"]`)
      await expect(link).toHaveAttribute('target', '_blank')
      await expect(link).toHaveAttribute('href', destination)
    }

    await expect(
      page.getByRole('navigation', { name: 'Climbing sectors' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('navigation', { name: 'Landmarks and parking' }),
    ).toHaveCount(0)
    await page
      .getByRole('link', { name: 'Climbing Areas', exact: true })
      .click()
    await page.getByRole('link', { name: 'The Roofs', exact: true }).click()
    await expect(page).toHaveURL('/en/climbing-guide/the-roofs/')
    await expect(
      page.getByRole('table', { name: 'Climbing routes at The Roofs' }),
    ).toBeVisible()
  })
})
