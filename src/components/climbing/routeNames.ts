import type { Locale } from '@types'

// Bulgarian transliteration, articles 4–5: https://dv.parliament.bg/DVWeb/showMaterialDV.jsp?idMat=16943
const latinLetters: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  ѝ: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sht',
  ъ: 'a',
  ь: 'y',
  ю: 'yu',
  я: 'ya',
  ия: 'ia',
}

export const getRouteNames = (original: string, lang: Locale) => {
  // Only word-final ия becomes ia. Leave existing Latin text and pitch labels intact.
  const latin = original.replace(/ия(?!\p{L})|[а-ъьюяѝ]/giu, (letters) => {
    const lower = letters.toLowerCase()
    const spelling = latinLetters[lower]
    return letters === lower
      ? spelling
      : spelling[0].toUpperCase() + spelling.slice(1)
  })

  if (latin === original) {
    return { name: original }
  }
  return lang === 'en'
    ? { name: latin, alternateName: original }
    : { name: original, alternateName: latin }
}
