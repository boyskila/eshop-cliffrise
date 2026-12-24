import blueWheelMap from '@assets/images/climbing-areas/blue-wheel.webp'
import kartelejkaMap from '@assets/images/climbing-areas/kartalejka.webp'
import roofsMap from '@assets/images/climbing-areas/roof.webp'
import shkolataMap from '@assets/images/climbing-areas/shkolata.webp'
import waterfallMap from '@assets/images/climbing-areas/waterfall.webp'
import zaslonaMap from '@assets/images/climbing-areas/zaslona.webp'
import {
  BLUE_WHEEL_ROUTES,
  KARTALEJKA_ROUTES,
  SHKOLATA_ROUTES,
  TAVANITE_ROUTES,
  THE_WATERFALL_ROUTES,
  ZASLONA_ROUTES,
} from './climbingAreas'

export const climbingSectors = [
  {
    id: 'zaslona',
    initialZoom: 1.5,
    routeData: ZASLONA_ROUTES,
    artwork: {
      image: zaslonaMap,
      routes: '/assets/climbing-areas/routes/zaslona.svg',
    },
  },
  {
    id: 'blue-wheel',
    routeData: BLUE_WHEEL_ROUTES,
    artwork: {
      image: blueWheelMap,
      routes: '/assets/climbing-areas/routes/blue-wheel.svg',
    },
  },
  {
    id: 'the-roofs',
    routeData: TAVANITE_ROUTES,
    artwork: {
      image: roofsMap,
      routes: '/assets/climbing-areas/routes/roof.svg',
    },
  },
  {
    id: 'the-waterfall',
    routeData: THE_WATERFALL_ROUTES,
    artwork: {
      image: waterfallMap,
      routes: '/assets/climbing-areas/routes/waterfall.svg',
    },
  },
  {
    id: 'kartelejka',
    routeData: KARTALEJKA_ROUTES,
    artwork: {
      image: kartelejkaMap,
      routes: '/assets/climbing-areas/routes/kartelejka.svg',
    },
  },
  {
    id: 'shkolata',
    routeData: SHKOLATA_ROUTES,
    artwork: {
      image: shkolataMap,
      routes: '/assets/climbing-areas/routes/shkolata.svg',
    },
  },
] as const

export const approachParking = {
  url: 'https://maps.app.goo.gl/DZQboe1eRzZiDrLP9',
  coordinates: '42.911331, 24.258249',
}
export const valleyParking = {
  url: 'https://maps.app.goo.gl/KYj4GiQrfgE7Q34i9',
  coordinates: '42.924524, 24.242496',
}
export const parkingFor = (id: string) =>
  id === 'zaslona' || id === 'blue-wheel' ? approachParking : valleyParking

const gradeParts = (grade: string) =>
  grade
    .split('/')
    .map((part) => part.trim().replace(/\?$/, ''))
    .filter(Boolean)

export const guideGrades = [
  ...new Set(
    climbingSectors.flatMap(({ routeData }) =>
      routeData.flatMap(({ grade }) => gradeParts(grade)),
    ),
  ),
].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))

export function gradeRange(grade: string) {
  const values = gradeParts(grade).map((value) => guideGrades.indexOf(value))
  return { gradeIndex: values[0] ?? -1, gradeEndIndex: values[1] }
}

export function sectorGrades(routes: readonly { grade: string }[]) {
  const grades = routes
    .flatMap((route) => route.grade.split('/'))
    .filter((g) => g !== '?')
  const sorted = grades.sort(
    (a, b) => gradeRange(a).gradeIndex - gradeRange(b).gradeIndex,
  )
  return {
    min: gradeRange(sorted[0]).gradeIndex,
    max: gradeRange(sorted[sorted.length - 1]).gradeIndex,
    label: `${sorted[0]} – ${sorted[sorted.length - 1]}`,
  }
}
