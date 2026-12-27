import { getRelativeLocaleUrl } from 'astro:i18n'
import en from '../../public/locales/en/translations.json'
import bg from '../../public/locales/bg/translations.json'
import { DEFAULT_LANG, SUPPORTED_LANGS } from '@constants'
import type { Locale, Translations } from '@types'

const FOREIGN_VISITOR_LANG: Locale = 'en'
const BULGARIA_COUNTRY_CODE = 'BG'
const CLOUDFLARE_COUNTRY_HEADER = 'CF-IPCountry'

export const getTranslations = (params: { lang?: Locale }): Translations => {
  const lang = getLang(params)
  return lang === 'en' ? en : bg
}

const supportedLang = (value?: string | null) =>
  SUPPORTED_LANGS.find((lang) => lang === value)

export const getLang = (
  { lang }: { lang?: string },
  fallbackLang?: string | null,
): Locale => supportedLang(lang) ?? supportedLang(fallbackLang) ?? DEFAULT_LANG

export const getLocaleAnchorUrl = (lang: Locale, elementId: string) =>
  `${getRelativeLocaleUrl(lang)}#${elementId}`

export const getDetectedLang = (request: Request): Locale => {
  const country = request.headers
    .get(CLOUDFLARE_COUNTRY_HEADER)
    ?.trim()
    ?.toUpperCase()

  if (country === BULGARIA_COUNTRY_CODE) {
    return DEFAULT_LANG
  }

  return FOREIGN_VISITOR_LANG
}

export const getLocaleRedirectUrl = (request: Request, url: URL): URL => {
  const locale = getDetectedLang(request)
  const redirectUrl = new URL(url)
  redirectUrl.pathname = getRelativeLocaleUrl(locale, url.pathname)

  return redirectUrl
}

export const setLocaleRedirectHeaders = (headers: Headers): void => {
  headers.set('Cache-Control', 'no-store')
  headers.set('Vary', CLOUDFLARE_COUNTRY_HEADER)
}
