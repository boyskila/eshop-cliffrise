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
    routeData: ZASLONA_ROUTES,
    artwork: {
      image: zaslonaMap,
      routes: '/assets/climbing-areas/routes/zaslona.svg',
      transform: 'translate(163 51) scale(1.004 1)',
    },
  },
  {
    id: 'blue-wheel',
    routeData: BLUE_WHEEL_ROUTES,
    artwork: {
      image: blueWheelMap,
      routes: '/assets/climbing-areas/routes/blue-wheel.svg',
      transform: 'translate(573 172) scale(1.12)',
    },
  },
  {
    id: 'the-roofs',
    routeData: TAVANITE_ROUTES,
    artwork: {
      image: roofsMap,
      routes: '/assets/climbing-areas/routes/roof.svg',
      transform: 'translate(600 120) scale(1.04)',
    },
  },
  {
    id: 'the-waterfall',
    routeData: THE_WATERFALL_ROUTES,
    artwork: {
      image: waterfallMap,
      routes: '/assets/climbing-areas/routes/waterfall.svg',
      transform: 'translate(458 68) scale(1.02)',
    },
  },
  {
    id: 'kartelejka',
    routeData: KARTALEJKA_ROUTES,
    artwork: {
      image: kartelejkaMap,
      routes: '/assets/climbing-areas/routes/kartelejka.svg',
      transform: 'translate(620 117) scale(1.02)',
    },
  },
  {
    id: 'shkolata',
    routeData: SHKOLATA_ROUTES,
    artwork: {
      image: shkolataMap,
      routes: '/assets/climbing-areas/routes/shkolata.svg',
      transform: 'translate(740 51) scale(1.05)',
    },
  },
] as const
