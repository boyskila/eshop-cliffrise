import { singleEmail } from '../email-fixtures'
import {
  contactTest as test,
  expect,
  waitForActionResponse,
  type Page,
} from '../fixtures'
import { openContactFormModal } from './helpers'

// Keep the request pending while checking the transient sending state.
const holdContactRequest = async (page: Page) => {
  const release = Promise.withResolvers<void>()
  await page.route(
    '**/_actions/contact/**',
    async (route) => {
      await release.promise
      await route.continue()
    },
    { times: 1 },
  )
  return release.resolve
}

test.describe('Contact Form Modal - Submission UI', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/en/')
  })

  for (const failure of ['delivery error', 'network failure']) {
    test(`keeps the message and allows a retry after a ${failure}`, async ({
      page,
      request,
    }) => {
      await page.route(
        '**/_actions/contact/**',
        (route) =>
          failure === 'network failure'
            ? route.abort('failed')
            : route.fulfill({
                status: 500,
                json: {
                  type: 'AstroActionError',
                  code: 'INTERNAL_SERVER_ERROR',
                  message: 'Failed to send message.',
                },
              }),
        { times: 1 },
      )

      const dialog = await openContactFormModal(page)
      const message = 'Could you help me choose a climbing guide?'
      const submit = dialog.getByRole('button', { name: 'Send', exact: true })
      await dialog.getByPlaceholder('Name').fill('Alex Lee')
      await dialog.getByPlaceholder('Email').fill('alex@example.com')
      await dialog.getByPlaceholder('Message').fill(message)
      await submit.click()

      const error = dialog.locator('[data-form-error-msg]')
      await expect(error).toBeVisible()
      await expect(error).toHaveText('Something went wrong, Please try again.')
      await expect(dialog.locator('[data-form-success-msg]')).toBeHidden()
      await expect(dialog.getByPlaceholder('Name')).toHaveValue('Alex Lee')
      await expect(dialog.getByPlaceholder('Email')).toHaveValue(
        'alex@example.com',
      )
      await expect(dialog.getByPlaceholder('Message')).toHaveValue(message)
      await expect(submit).toBeEnabled()

      await Promise.all([
        waitForActionResponse(page, 'contact'),
        submit.click(),
      ])
      await expect(error).toBeHidden()
      await expect(dialog.locator('[data-form-success-msg]')).toBeVisible()
      expect(await singleEmail(request)).toMatchObject({
        replyTo: 'alex@example.com',
        html: expect.stringContaining(message),
      })
    })
  }

  for (const failure of ['delivery error', 'network failure']) {
    test(`keeps the message and allows a retry after a ${failure}`, async ({
      page,
      request,
    }) => {
      await page.route(
        '**/_actions/contact/**',
        (route) =>
          failure === 'network failure'
            ? route.abort('failed')
            : route.fulfill({
                status: 500,
                json: {
                  type: 'AstroActionError',
                  code: 'INTERNAL_SERVER_ERROR',
                  message: 'Failed to send message.',
                },
              }),
        { times: 1 },
      )

      const dialog = await openContactFormModal(page)
      const message = 'Could you help me choose a climbing guide?'
      const submit = dialog.getByRole('button', { name: 'Send', exact: true })
      await dialog.getByPlaceholder('Name').fill('Alex Lee')
      await dialog.getByPlaceholder('Email').fill('alex@example.com')
      await dialog.getByPlaceholder('Message').fill(message)
      await submit.click()

      const error = dialog.locator('[data-form-error-msg]')
      await expect(error).toBeVisible()
      await expect(error).toHaveText('Something went wrong, Please try again.')
      await expect(dialog.locator('[data-form-success-msg]')).toBeHidden()
      await expect(dialog.getByPlaceholder('Name')).toHaveValue('Alex Lee')
      await expect(dialog.getByPlaceholder('Email')).toHaveValue(
        'alex@example.com',
      )
      await expect(dialog.getByPlaceholder('Message')).toHaveValue(message)
      await expect(submit).toBeEnabled()

      await Promise.all([
        waitForActionResponse(page, 'contact'),
        submit.click(),
      ])
      await expect(error).toBeHidden()
      await expect(dialog.locator('[data-form-success-msg]')).toBeVisible()
      const inbox = await request.get('/api/test/sent-emails/')
      expect((await inbox.json()).emails).toMatchObject([
        { replyTo: 'alex@example.com', html: expect.stringContaining(message) },
      ])
    })
  }

  test('URL being cleared from form inputs on submit', async ({ page }) => {
    const dialog = await openContactFormModal(page)

    await dialog.getByPlaceholder('Name').fill('John Doe')
    await dialog.getByPlaceholder('Email').fill('john@example.com')
    await dialog.getByPlaceholder('Message').fill('This is a test message')

    const submitButton = dialog.getByRole('button', { name: 'Send' })
    await Promise.all([
      waitForActionResponse(page, 'contact'),
      submitButton.click(),
    ])
    await expect(dialog.locator('[data-form-success-msg]')).toBeVisible()
    await expect(page).toHaveURL('/en/')
  })

  test('success message after form submission', async ({ page }) => {
    const dialog = await openContactFormModal(page)

    await dialog.getByPlaceholder('Name').fill('John Doe')
    await dialog.getByPlaceholder('Email').fill('john@example.com')
    await dialog.getByPlaceholder('Message').fill('This is a test message')

    const submitButton = dialog.getByRole('button', { name: 'Send' })
    await submitButton.click()

    const successMessage = dialog.locator('[data-form-success-msg]')
    await expect(successMessage).toBeVisible()
    await expect(successMessage).toHaveText(
      "Thanks for reaching out! We'll get back to you shortly.",
    )
  })

  test('shows message length notice as soon as content reaches 5000 characters', async ({
    page,
  }) => {
    const dialog = await openContactFormModal(page)
    const messageInput = dialog.getByPlaceholder('Message')
    const errorMessage = dialog.locator('[data-form-error-msg]')

    await messageInput.fill('M'.repeat(4999))
    await expect(errorMessage).toBeHidden()

    await messageInput.fill('M'.repeat(5000))
    await expect(errorMessage).toHaveText(
      'Message limit reached: 5000 characters.',
    )

    await messageInput.fill('M'.repeat(5001))
    await expect(messageInput).toHaveValue('M'.repeat(5000))
    await expect(errorMessage).toHaveText(
      'Message limit reached: 5000 characters.',
    )

    await messageInput.fill('M'.repeat(4999))
    await expect(errorMessage).toBeHidden()
  })

  test('submit button disabled during form submission', async ({ page }) => {
    const dialog = await openContactFormModal(page)

    await dialog.getByPlaceholder('Name').fill('John Doe')
    await dialog.getByPlaceholder('Email').fill('john@example.com')
    await dialog.getByPlaceholder('Message').fill('This is a test message')

    const submitButton = dialog.locator('[data-submit-contact-form]')

    const release = await holdContactRequest(page)
    await expect(submitButton).toBeEnabled()
    try {
      await submitButton.click()
      await expect(submitButton).toBeVisible()
      await expect(submitButton).toBeDisabled()
    } finally {
      release()
    }
    await expect(dialog.locator('[data-form-success-msg]')).toBeVisible()
  })

  test('submit button enabled after reopening the dialog', async ({ page }) => {
    const dialog = await openContactFormModal(page)

    await dialog.getByPlaceholder('Name').fill('John Doe')
    await dialog.getByPlaceholder('Email').fill('john@example.com')
    await dialog.getByPlaceholder('Message').fill('This is a test message')

    const submitButton = dialog.getByRole('button', {
      name: 'Send',
    })
    const closeButton = dialog.getByRole('button', { name: 'Close modal' })

    await submitButton.click()
    await expect(dialog).toHaveAttribute('data-submitting', 'true')
    await expect(dialog).toHaveAttribute('data-success', 'true')
    await expect(dialog).not.toHaveAttribute('data-submitting', 'true', {
      timeout: 10_000,
    })
    await closeButton.click()

    const reopened = await openContactFormModal(page)
    const submitButtonReopened = reopened.getByRole('button', { name: 'Send' })

    await expect(submitButtonReopened).toBeEnabled()
  })

  test('changing submit button text from "Send" to "Sending..." during submission', async ({
    page,
  }) => {
    const dialog = await openContactFormModal(page)

    await dialog.getByPlaceholder('Name').fill('John Doe')
    await dialog.getByPlaceholder('Email').fill('john@example.com')
    await dialog.getByPlaceholder('Message').fill('This is a test message')

    const submitButton = dialog.locator(
      'button[type="submit"][data-submit-contact-form]',
    )
    const sendText = submitButton.getByText('Send', { exact: true })
    const sendingText = submitButton.getByText('Sending...')

    const release = await holdContactRequest(page)

    await expect(sendText).toBeVisible()
    await expect(sendingText).toBeHidden()
    try {
      await submitButton.click()
      await expect(sendingText).toBeVisible()
      await expect(sendText).toBeHidden()
    } finally {
      release()
    }
    await expect(dialog.locator('[data-form-success-msg]')).toBeVisible()
  })
})
