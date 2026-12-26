import { describe, expect, it } from 'vitest'
import {
  climbingSectors,
  gradeRange,
  guideGrades,
  parkingFor,
  sectorGrades,
} from '@data/climbingSectors'

describe('climbing guide filters', () => {
  it('keeps both ends of a split grade, ignores uncertainty and leaves ungraded routes unranked', () => {
    const { gradeIndex, gradeEndIndex } = gradeRange(' 6c+ / 7a? ')
    expect(guideGrades[gradeIndex]).toBe('6c+')
    expect(gradeEndIndex).toBe(gradeIndex + 1)
    expect(guideGrades[gradeIndex + 1]).toBe('7a')
    expect(gradeRange('?')).toEqual({
      gradeIndex: -1,
      gradeEndIndex: undefined,
    })
    expect(guideGrades).not.toContain('?')
  })

  it('includes the harder grade in the sector range and ignores unknown grades', () => {
    const routes = [{ grade: '6c+/7a' }, { grade: '?' }, { grade: '6a' }]
    expect(sectorGrades(routes)).toEqual({
      min: guideGrades.indexOf('6a'),
      max: guideGrades.indexOf('7a'),
      label: '6a – 7a',
    })
  })

  it.each(climbingSectors)(
    'keeps the filter bounds and pitch references valid for $id',
    ({ routeData }) => {
      const { min, max } = sectorGrades(routeData)
      expect(min).toBeGreaterThanOrEqual(0)
      expect(max).toBeLessThan(guideGrades.length)
      for (const [index, route] of routeData.entries()) {
        if ('extendsRoute' in route && route.extendsRoute !== undefined) {
          expect(route.extendsRoute, route.name).toBeGreaterThan(0)
          expect(route.extendsRoute, route.name).toBeLessThanOrEqual(index)
        }
        if (route.grade === '?') continue
        const { gradeIndex, gradeEndIndex } = gradeRange(route.grade)
        expect(gradeIndex, route.name).toBeGreaterThanOrEqual(min)
        expect(gradeEndIndex ?? gradeIndex, route.name).toBeLessThanOrEqual(max)
      }
    },
  )

  it.each([
    ['zaslona', '42.911331, 24.258249'],
    ['blue-wheel', '42.911331, 24.258249'],
    ['the-waterfall', '42.924524, 24.242496'],
  ])('links %s to the correct parking location', (sector, coordinates) => {
    expect(parkingFor(sector).coordinates).toBe(coordinates)
  })
})
