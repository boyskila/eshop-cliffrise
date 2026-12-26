import { office } from '../../tests/office.ts'

// Node loads this only for the Playwright preview process.
const originalFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  if (url !== 'https://api.speedy.bg/v1/location/office') {
    return originalFetch(input, init)
  }
  const { name = '' } = JSON.parse(String(init?.body))
  const matches = [office.name, office.nameEn].some((value) =>
    value.toLowerCase().includes(name.toLowerCase()),
  )
  return Response.json({ offices: matches ? [office] : [] })
}
