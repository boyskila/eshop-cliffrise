import type { APIContext } from 'astro'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { office } from '../office'
import type { SpeedyOffice } from '@types'
import { searchOffices } from '../../src/actions/searchOffices'

vi.mock('astro:env/server', () => ({
  SPEEDY_USERNAME: 'test-user',
  SPEEDY_PASSWORD: 'test-password',
}))

const fetchMock = vi.fn<typeof fetch>()

function respondWith(...offices: SpeedyOffice[]) {
  fetchMock.mockResolvedValueOnce(Response.json({ offices }))
}

function expectRequest(query?: string) {
  expect(fetchMock).toHaveBeenCalledOnce()
  const [url, options] = fetchMock.mock.calls[0]
  expect(url).toBe('https://api.speedy.bg/v1/location/office')
  expect(options).toMatchObject({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  })
  expect(JSON.parse(String(options?.body))).toStrictEqual({
    userName: 'test-user',
    password: 'test-password',
    countryId: 100,
    ...(query === undefined ? {} : { name: query }),
  })
}

const failures = [
  {
    reason: 'HTTP 503',
    fail: () =>
      fetchMock.mockResolvedValueOnce(
        new Response('Unavailable', { status: 503 }),
      ),
    cachesEmptyList: true,
  },
  {
    reason: 'invalid JSON',
    fail: () => fetchMock.mockResolvedValueOnce(new Response('{')),
    cachesEmptyList: false,
  },
  {
    reason: 'network failure',
    fail: () => fetchMock.mockRejectedValueOnce(new TypeError('offline')),
    cachesEmptyList: false,
  },
]

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock.mockReset())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Speedy office search', () => {
  it.each(['a', 'a'.repeat(101)])(
    'rejects an out-of-bounds query before fetching (case %#)',
    async (query) => {
      await expect(
        searchOffices.orThrow.call({}, { query }),
      ).rejects.toMatchObject({
        type: 'AstroActionInputError',
        status: 400,
        fields: { query: expect.any(Array) },
      })
      expect(fetchMock).not.toHaveBeenCalled()
    },
  )

  it.each(['Бу', 'а'.repeat(100)])(
    'accepts a boundary query and defaults to Bulgarian (case %#)',
    async (query) => {
      respondWith(office)
      const result = await searchOffices.orThrow.call({}, { query })
      expectRequest(query)
      expect(result.offices).toEqual([
        {
          id: 115,
          name: 'Бургас',
          address: 'ул. Иван Богоров',
          type: 'OFFICE',
        },
      ])
    },
  )

  it.each(['en', 'bg'] as const)(
    'selects each %s field independently and preserves office types',
    async (lang) => {
      respondWith(
        office,
        {
          id: 2,
          name: 'Автомат',
          address: { fullAddressStringEn: 'Mall' },
          type: 'APT',
        },
        {
          id: 3,
          nameEn: 'Depot',
          address: { fullAddressString: 'Център' },
          type: 'OFFICE',
        },
        { id: 4 },
      )
      const result = await searchOffices.orThrow.call({}, { query: 'Bu', lang })
      expect(result.offices).toStrictEqual([
        {
          id: 115,
          name: lang === 'en' ? 'Burgas' : 'Бургас',
          address: lang === 'en' ? 'Ivan Bogorov St' : 'ул. Иван Богоров',
          type: 'OFFICE',
        },
        { id: 2, name: 'Автомат', address: 'Mall', type: 'APT' },
        { id: 3, name: 'Depot', address: 'Център', type: 'OFFICE' },
        { id: 4, name: undefined, address: undefined, type: undefined },
      ])
    },
  )

  it('returns no matches when the response omits offices', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({}))
    expect(await searchOffices.orThrow.call({}, { query: 'Bu' })).toEqual({
      offices: [],
    })
  })

  it.each(failures)(
    'returns no matches after $reason and retries the same search',
    async ({ fail }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      fail()
      respondWith(office)
      const input = { query: 'Бу' }
      expect(await searchOffices.orThrow.call({}, input)).toEqual({
        offices: [],
      })
      expect(
        (await searchOffices.orThrow.call({}, input)).offices,
      ).toHaveLength(1)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    },
  )
})

describe('Speedy map offices API', () => {
  const hour = 60 * 60 * 1000
  let getOffices: typeof import('../../src/pages/api/offices').GET

  beforeEach(async () => {
    // Reload the route and its service together for a fresh module-level cache.
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    getOffices = (await import('../../src/pages/api/offices')).GET
  })

  async function readMap() {
    const response = await getOffices({} as APIContext)
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/json')
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600')
    return response.json()
  }

  it('maps coordinates, translations and hours, keeping zero coordinates and dropping incomplete locations', async () => {
    respondWith(
      office,
      { id: 2, type: 'APT', address: { x: 0, y: 0 } },
      { id: 3, address: { x: 23 } },
      { id: 4, address: { y: 42 } },
      { id: 5 },
    )
    expect(await readMap()).toEqual([
      {
        id: 115,
        name: 'Бургас',
        nameEn: 'Burgas',
        address: 'ул. Иван Богоров',
        addressEn: 'Ivan Bogorov St',
        lat: 42.5,
        lng: 27.47,
        type: 'OFFICE',
        workingTimeFrom: '09:00',
        workingTimeTo: '18:00',
        workingTimeHalfFrom: '10:00',
        workingTimeHalfTo: '13:00',
      },
      {
        id: 2,
        name: '',
        nameEn: '',
        address: '',
        addressEn: '',
        lat: 0,
        lng: 0,
        type: 'APT',
        workingTimeFrom: null,
        workingTimeTo: null,
        workingTimeHalfFrom: null,
        workingTimeHalfTo: null,
      },
    ])
    expectRequest()
  })

  it('refreshes exactly one hour after the last fetch, independent of cache hits', async () => {
    respondWith(office)
    respondWith({ id: 6, address: { x: 0, y: 42 } })
    const first = await readMap()
    expect(first).toMatchObject([{ id: 115 }])
    vi.setSystemTime(hour - 1)
    expect(await readMap()).toEqual(first)
    expect(fetchMock).toHaveBeenCalledOnce()
    vi.setSystemTime(hour)
    const refreshed = await readMap()
    expect(refreshed).toMatchObject([{ id: 6, type: '', lat: 42, lng: 0 }])
    vi.setSystemTime(2 * hour - 1)
    expect(await readMap()).toEqual(refreshed)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('caches a successful response with no offices', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({}))
    expect(await readMap()).toEqual([])
    expect(await readMap()).toEqual([])
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it.each(failures)(
    'handles $reason without a cached list',
    async ({ fail, cachesEmptyList }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      fail()
      respondWith(office)
      expect(await readMap()).toEqual([])
      if (cachesEmptyList) {
        vi.setSystemTime(hour - 1)
        expect(await readMap()).toEqual([])
        expect(fetchMock).toHaveBeenCalledOnce()
        vi.setSystemTime(hour)
      }
      expect(await readMap()).toMatchObject([{ id: 115 }])
      expect(fetchMock).toHaveBeenCalledTimes(2)
    },
  )

  it.each(failures)(
    'handles $reason while refreshing an expired list',
    async ({ fail, cachesEmptyList }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      respondWith(office)
      fail()
      respondWith({ ...office, id: 7 })
      const first = await readMap()
      expect(first).toMatchObject([{ id: 115 }])
      vi.setSystemTime(hour)
      expect(await readMap()).toEqual(cachesEmptyList ? [] : first)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      if (cachesEmptyList) {
        vi.setSystemTime(2 * hour - 1)
        expect(await readMap()).toEqual([])
        expect(fetchMock).toHaveBeenCalledTimes(2)
        vi.setSystemTime(2 * hour)
      }
      expect(await readMap()).toMatchObject([{ id: 7 }])
      expect(fetchMock).toHaveBeenCalledTimes(3)
    },
  )
})
