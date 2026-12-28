import { describe, expect, it } from 'vitest'
import {
  getRouteNames,
  normalizeRouteQuery,
  routeMatchRanges,
} from '@components/climbing/routeNames'
import { climbingSectors } from '@data/climbingSectors'

describe('climbing route names', () => {
  it.each([
    ['Отряд 13', 'Otryad 13'],
    ['Синьото колело ext.', 'Sinyoto kolelo ext.'],
    ['Камък, ножица, хартия', 'Kamak, nozhitsa, hartia'],
    ['С козията помощ', 'S koziyata pomosht'],
    ['Любов от пръв поглед', 'Lyubov ot prav pogled'],
    ['Четпром L3', 'Chetprom L3'],
    ['Герой L1', 'Geroy L1'],
    ['Искам Slayer, искам диско', 'Iskam Slayer, iskam disko'],
  ])('keeps both spellings of %s available for search', (original, latin) => {
    expect(getRouteNames(original, 'en')).toEqual({
      name: latin,
      alternateName: original,
    })
    expect(getRouteNames(original, 'bg')).toEqual({
      name: original,
      alternateName: latin,
    })
  })

  it('keeps Latin names unchanged without duplicating them', () => {
    const name = "The chicken's FFA"
    expect(getRouteNames(name, 'en')).toEqual({ name })
    expect(getRouteNames(name, 'bg')).toEqual({ name })
  })

  it.each(climbingSectors)('covers every route in $id', ({ routeData }) => {
    for (const { name } of routeData) {
      expect(getRouteNames(name, 'en').name).not.toMatch(/\p{Script=Cyrillic}/u)
      expect(getRouteNames(name, 'bg').name).toBe(name)
    }
  })
})

describe('route name highlights', () => {
  it.each([
    ['Dusty boy ext.', '  DUSTY    bo ', ['Dusty bo']],
    ['Don’t worry', "n't", ['n’t']],
    ['Kuku ext.', 'ku', ['Ku', 'ku']],
    ['Dusty boy ext.', '.', ['.']],
    ['Dusty boy ext.', '.*', []],
    ['Kuku', '   ', []],
  ] as const)(
    'finds literal matches for %s and %s',
    (name, query, expected) => {
      const matches = routeMatchRanges(
        name,
        undefined,
        normalizeRouteQuery(query),
      )
      expect(matches.map(({ start, end }) => name.slice(start, end))).toEqual(
        expected,
      )
    },
  )

  it.each([
    ['Четпром L3', 'en', 'чет', 'Chet'],
    ['Четпром L3', 'bg', 'het', 'Чет'],
    ['Камък, ножица, хартия', 'bg', 'hartia', 'хартия'],
    ['Камък, ножица, хартия', 'en', 'ия', 'ia'],
    ['Ощипана мома', 'en', 'щ', 'sht'],
    ['Ощипана мома', 'bg', 'sht', 'щ'],
  ] as const)('maps %s in %s for %s', (original, lang, query, expected) => {
    const { name, alternateName } = getRouteNames(original, lang)
    const matches = routeMatchRanges(name, alternateName, query)
    expect(matches.map(({ start, end }) => name.slice(start, end))).toEqual([
      expected,
    ])
  })
})
