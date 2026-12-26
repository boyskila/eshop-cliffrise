import { DEFAULT_LANG, SUPPORTED_LANGS } from '@constants'

// The Astro i18n entrypoint reads these routing settings from a virtual module.
export const trailingSlash = 'always'
export const build = { format: 'directory' }
export const site = 'https://cliffrise.com/'
export const i18n = {
  defaultLocale: DEFAULT_LANG,
  locales: SUPPORTED_LANGS,
  domains: {},
  routing: { prefixDefaultLocale: true, redirectToDefaultLocale: true },
}
