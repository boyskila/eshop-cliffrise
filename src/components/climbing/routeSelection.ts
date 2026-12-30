type Route = SVGAElement

export function setupRouteSelection(root: HTMLElement) {
  const map = root.querySelector<HTMLElement>('[data-climbing-map]')!
  const viewport = root.querySelector<HTMLElement>('[data-map-viewport]')!
  const overlay = map.querySelector<SVGSVGElement>('[data-route-overlay]')!
  const info = root.querySelector<HTMLElement>('[data-selected-info]')!
  const details = info.querySelector<HTMLElement>('[data-route-details]')!
  const template = root.querySelector<HTMLTemplateElement>('[data-route-part]')!
  const previous = info.querySelector<HTMLButtonElement>(
    '[data-previous-route]',
  )!
  const next = info.querySelector<HTMLButtonElement>('[data-next-route]')!
  const view = info.querySelector<HTMLAnchorElement>('[data-view-route]')!
  const close = info.querySelector<HTMLButtonElement>('[data-clear-route]')!
  const routes = Array.from(map.querySelectorAll<Route>('[data-map-route]'))
  const byNumber = new Map(
    routes.map((route) => [route.dataset.mapRoute, route]),
  )
  const markers = new Map(
    Array.from(
      map.querySelectorAll<SVGUseElement>('[data-map-marker]'),
      (marker) => [marker.dataset.mapMarker, marker],
    ),
  )
  const visible = (route: Route) => !route.classList.contains('hidden')
  let pinned: Route | undefined
  let active: Route | undefined
  let previewing = false

  const routeAt = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return
    const feature = target.closest<SVGElement>(
      '[data-map-route], [data-route-hit], [data-map-marker], [data-supporting-pitch]',
    )
    if (!feature || !map.contains(feature)) return
    const data = feature.dataset
    return byNumber.get(
      data.mapRoute ?? data.routeHit ?? data.mapMarker ?? data.supportedRoute,
    )
  }

  // Test the actual SVG strokes, including shared starts and filtered lower
  // pitches. Narrow overlapping hit areas in screen pixels until one wins.
  const nearestRoute = (x: number, y: number) => {
    let radius = 22
    let nearest: Route | undefined
    for (const [number, marker] of markers) {
      if (marker.classList.contains('hidden')) continue
      const box = marker.getBoundingClientRect()
      const distance = Math.hypot(
        x - box.left - box.width / 2,
        y - box.top - box.height / 2,
      )
      if (distance < radius) {
        nearest = byNumber.get(number)
        radius = distance
      }
    }
    const scale = overlay.getScreenCTM()?.a
    if (!scale || radius < 1) return nearest
    const hits = (distance: number) => {
      overlay.style.setProperty('--hit-width', String((2 * distance) / scale))
      return document
        .elementsFromPoint(x, y)
        .filter((el) => el.classList.contains('route-hit'))
        .map(routeAt)
        .filter((route): route is Route => !!route)
    }
    try {
      let candidates = hits(radius)
      let low = 0
      while (candidates.length > 1 && radius - low > 0.5) {
        const mid = (low + radius) / 2
        const closer = hits(mid)
        if (closer.length) {
          candidates = closer
          radius = mid
        } else low = mid
      }
      return candidates[0] ?? nearest
    } finally {
      overlay.style.removeProperty('--hit-width')
    }
  }

  const part = (route: Route) => {
    const fragment = template.content.cloneNode(true) as DocumentFragment
    for (const field of ['Name', 'Grade', 'Length', 'Bolts']) {
      const element = fragment.querySelector(
        '[data-preview-' + field.toLowerCase() + ']',
      )
      if (element) element.textContent = route.dataset['route' + field] ?? ''
    }
    return fragment
  }

  const previewParts = (route: Route) => {
    const base = byNumber.get(route.dataset.extendsRoute) ?? route
    const extensions = routes.filter(
      (link) => link.dataset.extendsRoute === base.dataset.mapRoute,
    )
    if (route !== base && extensions.length > 1 && !route.dataset.pitchChain)
      return [route]
    return [base, ...extensions].filter(visible)
  }

  const highlight = (route: Route) => {
    route.setAttribute('data-highlighted', '')
    markers.get(route.dataset.mapRoute)?.setAttribute('data-highlighted', '')
  }

  const show = (route?: Route) => {
    const current = route ?? pinned
    const preview = !!current && current !== pinned
    if (active === current && previewing === preview) return
    active?.removeAttribute('aria-describedby')
    map
      .querySelectorAll('[data-highlighted]')
      .forEach((el) => el.removeAttribute('data-highlighted'))
    map
      .querySelector('[data-pitch-chain-highlight]:not(.hidden)')
      ?.classList.add('hidden')
    active = current
    previewing = preview
    info.hidden = !current
    info.toggleAttribute('data-preview', preview)
    if (!current) return

    highlight(current)
    if (preview && pinned) {
      highlight(pinned)
    }
    current.setAttribute('aria-describedby', details.id)
    if (preview && current.dataset.pitchChain) {
      map
        .querySelector(
          '[data-pitch-chain-highlight="' + current.dataset.pitchChain + '"]',
        )
        ?.classList.remove('hidden')
    }
    const parts = preview ? previewParts(current) : [current]
    details.replaceChildren(...parts.map(part))
    if (preview) return
    view.href = current.href.baseVal
    const matches = routes.filter(visible)
    previous.disabled = current === matches[0]
    next.disabled = current === matches.at(-1)
  }

  const clear = () => {
    pinned?.removeAttribute('data-pinned')
    pinned = undefined
    root.removeAttribute('data-selected')
    if (location.hash.startsWith('#' + root.dataset.areaDetail + '-map-route-'))
      history.replaceState(
        history.state,
        '',
        location.pathname + location.search,
      )
    show()
  }

  // Opening the touch panel adds a row above the map. Keep the point under
  // the finger stationary unless it would end up behind the sticky panel.
  const keepMapPosition = (change: () => void, tapY?: number) => {
    const top = viewport.getBoundingClientRect().top
    change()
    let delta = viewport.getBoundingClientRect().top - top
    if (delta > 0 && tapY !== undefined) {
      delta = Math.min(
        delta,
        Math.max(0, tapY - info.getBoundingClientRect().bottom - 24),
      )
    }
    if (delta) window.scrollBy({ top: delta, behavior: 'instant' })
  }

  const pin = (route: Route, locate = false) => {
    pinned?.removeAttribute('data-pinned')
    pinned = route
    route.setAttribute('data-pinned', '')
    root.setAttribute('data-selected', '')
    if (location.hash !== '#' + route.id)
      history.replaceState(history.state, '', '#' + route.id)
    show()
    if (locate) map.dispatchEvent(new Event('locate-route'))
  }

  const step = (direction: number) => {
    if (!pinned) return
    const matches = routes.filter(visible)
    const target = matches[matches.indexOf(pinned) + direction]
    if (target) pin(target, true)
  }
  previous.addEventListener('click', () => step(-1))
  next.addEventListener('click', () => step(1))
  close.addEventListener('click', () => {
    keepMapPosition(clear)
    viewport.focus({ preventScroll: true })
  })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !active) return
    if (info.contains(document.activeElement))
      viewport.focus({ preventScroll: true })
    keepMapPosition(clear)
  })
  root.addEventListener('grade-change', clear)
  map.addEventListener('map-view-change', () => show())
  map.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' && !event.buttons)
      show(routeAt(event.target))
  })
  map.addEventListener('pointerleave', () => show())
  map.addEventListener('focusin', (event) => {
    const route = routeAt(event.target)
    if (route?.matches(':focus-visible')) show(route)
  })
  map.addEventListener('focusout', () => show())

  // Use the original touch coordinates before the browser retargets a tap.
  let touch: PointerEvent | undefined
  viewport.addEventListener('pointerdown', (event) => {
    touch = event.pointerType !== 'mouse' && event.isPrimary ? event : undefined
  })
  viewport.addEventListener('pointercancel', () => (touch = undefined))
  viewport.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const point = event.detail ? touch : undefined
    const route = point
      ? nearestRoute(point.clientX, point.clientY)
      : routeAt(event.target)
    touch = undefined
    event.preventDefault()
    keepMapPosition(() => (route ? pin(route) : clear()), point?.clientY)
  })

  const followHash = () => {
    const target = document.getElementById(location.hash.slice(1))
    if (
      !target ||
      !root.contains(target) ||
      !target.matches('[data-map-route],tbody tr')
    ) {
      clear()
      return
    }
    if (target.classList.contains('hidden'))
      root.querySelector<HTMLButtonElement>('[data-reset]')?.click()
    if (target.matches('tr')) {
      clear()
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'center' })
    } else {
      const route = byNumber.get(target.dataset.mapRoute)
      if (!route) return
      pin(route, true)
      route.focus({ preventScroll: true })
    }
  }
  // Table links and local search results both need to reframe an already pinned route.
  root.addEventListener('click', (event) => {
    if (
      !(event.target instanceof Element) ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    const link = event.target.closest<HTMLAnchorElement>(
      `a[href^="#${root.dataset.areaDetail}-map-route-"]`,
    )
    if (!link) {
      return
    }
    event.preventDefault()
    if (location.hash === link.hash) {
      followHash()
    } else {
      location.hash = link.hash
    }
  })
  window.addEventListener('hashchange', followHash)
  window.addEventListener('load', () => {
    if (location.hash) followHash()
  })
}
