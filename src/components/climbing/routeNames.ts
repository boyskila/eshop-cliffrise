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
}

// Keep one Latin spelling per original character so matches can follow letters like Щ → Sht.
const latinSpellings = (original: string) => {
  const letters = original.replace(/(и)я(?!\p{L})/giu, '$1a')
  return letters.split('').map((letter) => {
    const lower = letter.toLowerCase()
    const spelling = latinLetters[lower]
    if (!spelling) {
      return letter
    }
    return letter === lower
      ? spelling
      : spelling[0].toUpperCase() + spelling.slice(1)
  })
}

export const getRouteNames = (original: string, lang: Locale) => {
  const latin = latinSpellings(original).join('')
  if (latin === original) {
    return { name: original }
  }
  return lang === 'en'
    ? { name: latin, alternateName: original }
    : { name: original, alternateName: latin }
}

export const normalizeRouteQuery = (value: string) => {
  return value.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')
}

export const routeMatchRanges = (
  name: string,
  alternateName: string | undefined,
  query: string,
) => {
  const ranges: { start: number; end: number }[] = []
  if (!query) {
    return ranges
  }
  const displayed = normalizeRouteQuery(name)
  const direct = displayed.includes(query)
  const source = direct ? displayed : normalizeRouteQuery(alternateName ?? '')
  if (!source.includes(query)) {
    return ranges
  }

  // Map each Latin character back to its original letter, including partial digraph matches.
  const latinToOriginal: number[] = []
  if (source.length !== displayed.length) {
    const original = source.length < displayed.length ? source : displayed
    latinSpellings(original).forEach((spelling, index) => {
      latinToOriginal.push(...Array(spelling.length).fill(index))
    })
  }
  let position = source.indexOf(query)
  while (position !== -1) {
    const after = position + query.length
    if (source.length > displayed.length) {
      ranges.push({
        start: latinToOriginal[position],
        end: latinToOriginal[after - 1] + 1,
      })
    } else if (source.length < displayed.length) {
      ranges.push({
        start: latinToOriginal.indexOf(position),
        end: latinToOriginal.lastIndexOf(after - 1) + 1,
      })
    } else {
      ranges.push({ start: position, end: after })
    }
    position = source.indexOf(query, after)
  }
  return ranges
}
