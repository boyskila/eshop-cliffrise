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
