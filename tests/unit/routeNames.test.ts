import { describe, expect, it } from 'vitest'
import { getRouteNames } from '@components/climbing/routeNames'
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
