import { test, expect } from '../fixtures'
import { openContactFormModal } from './helpers'

test.describe('Contact Form Modal - BG Locale', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/bg/')
  })

  test.afterEach(async ({ request }) => {
    await request.get('/api/test/delete-emails/')
  })

  test('success message and form fields', async ({ page }) => {
    const dialog = await openContactFormModal(page, /свържи се с нас/i)

    await dialog.locator('input[name="name"]').fill('John Doe')
    await dialog.locator('input[name="email"]').fill('john@example.com')
    await dialog
      .locator('textarea[name="message"]')
      .fill('This is a test message')

    const submitButton = dialog.locator('[data-submit-contact-form]')
    await submitButton.click()
    const successMessage = dialog.locator('[data-form-success-msg]')
    await expect(successMessage).toBeVisible()
  })

  test('shows the Bulgarian retry message when the connection drops', async ({
    page,
  }) => {
    await page.route(
      '**/_actions/contact/**',
      (route) => route.abort('failed'),
      { times: 1 },
    )
    const dialog = await openContactFormModal(page)
    await dialog.getByPlaceholder('Име', { exact: true }).fill('Мая')
    await dialog.getByPlaceholder('Имейл').fill('maya@example.com')
    await dialog.getByPlaceholder('Съобщение').fill('Здравейте, имам въпрос.')
    await dialog.getByRole('button', { name: 'Изпрати', exact: true }).click()
    await expect(dialog.getByRole('alert')).toHaveText(
      'Нещо се обърка. Моля, опитай отново.',
    )
  })

  test('submit button text has both states', async ({ page }) => {
    const dialog = await openContactFormModal(page, /свържи се с нас/i)
    const submitButton = dialog.locator('[data-submit-contact-form]')
    await expect(submitButton).toContainText('Изпращане...')
    await expect(submitButton).toContainText('Изпрати')
  })

  test('header and description are visible', async ({ page }) => {
    const dialog = await openContactFormModal(page, /свържи се с нас/i)
    await expect(dialog.getByRole('heading')).toBeVisible()
    await expect(dialog.locator('p').first()).toBeVisible()
  })
})
