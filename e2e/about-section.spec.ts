import { expect, test } from './fixtures'

test.describe('About section profile links', () => {
  test('founder names link to dedicated pages', async ({ page }) => {
    await page.goto('/en/#about-us')

    const aboutSection = page.locator('#about-us')
    await expect(
      aboutSection.getByRole('link', { name: 'Boyko Lalov' }),
    ).toHaveAttribute('href', '/en/people/boyko-lalov/')
    await expect(
      aboutSection.getByRole('link', { name: 'Alex Ianev' }),
    ).toHaveAttribute('href', '/en/people/alex-ianev/')
  })

  test('clicking a founder name opens the dedicated profile page', async ({
    page,
  }) => {
    await page.goto('/en/#about-us')

    await page
      .locator('#about-us')
      .getByRole('link', { name: 'Boyko Lalov' })
      .click()

    await expect(page).toHaveURL(/\/en\/people\/boyko-lalov\/$/)
    await expect(
      page.getByRole('heading', { name: 'Boyko Lalov' }),
    ).toBeVisible()
  })

  test('moves between labeled photos in the founder gallery', async ({ page }) => {
    await page.goto('/en/people/boyko-lalov/')
    const gallery = page.getByRole('complementary')
    const first = gallery.getByRole('img', { name: 'Boyko Lalov 1', exact: true })
    const third = gallery.getByRole('img', { name: 'Boyko Lalov 3', exact: true })
    await first.scrollIntoViewIfNeeded()
    await gallery.getByRole('button', { name: 'Go to slide 3' }).click()
    await expect(third).toBeInViewport({ ratio: 0.9 })
    await expect(first).not.toBeInViewport()
    await gallery.getByRole('button', { name: 'Go to slide 1' }).click()
    await expect(first).toBeInViewport({ ratio: 0.9 })
    await expect(third).not.toBeInViewport()
  })
})
