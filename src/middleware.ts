import { defineMiddleware } from 'astro:middleware'
import { SUPPORTED_LANGS } from '@constants'
import { getLocaleRedirectUrl, setLocaleRedirectHeaders } from '@utils/i18'
import { isStaticFile } from '@utils/siteUrls'

const hasLocalePrefix = (pathname: string) => {
  return SUPPORTED_LANGS.some(
    (locale) => pathname === `/${locale}` || pathname.startsWith(`/${locale}/`),
  )
}

const shouldSkipLocaleRedirect = (pathname: string) => {
  return (
    pathname === '/404' ||
    pathname === '/404/' ||
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_') ||
    isStaticFile(pathname)
  )
}

export const onRequest = defineMiddleware((context, next) => {
  const { pathname } = context.url

  if (!['GET', 'HEAD'].includes(context.request.method)) {
    return next()
  }

  if (hasLocalePrefix(pathname) || shouldSkipLocaleRedirect(pathname)) {
    return next()
  }

  const redirectUrl = getLocaleRedirectUrl(context.request, context.url)
  const response = context.redirect(redirectUrl.toString(), 307)

  setLocaleRedirectHeaders(response.headers)

  return response
})
