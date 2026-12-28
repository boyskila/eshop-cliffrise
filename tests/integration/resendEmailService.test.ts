import { afterEach, describe, expect, it, vi } from 'vitest'
import { ResendEmailService } from '@services/email/ResendEmailService'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Resend SDK response handling', () => {
  // Exercise the installed SDK's HTTP parsing without contacting Resend.
  it.each([
    [503, null, true],
    [200, {}, true],
    [503, { name: 'validation_error', message: 'Rejected' }, false],
    [503, { statusCode: 422, message: 'Rejected' }, false],
    [422, { statusCode: 503, message: 'Unavailable' }, true],
  ] as const)(
    'classifies HTTP %i with JSON %j as retryable=%s',
    async (status, body, retryable) => {
      const request = vi.fn().mockResolvedValue(Response.json(body, { status }))
      vi.stubGlobal('fetch', request)
      const service = new ResendEmailService('re_local_fixture')

      const result = await service.send({
        from: 'store@example.com',
        to: 'customer@example.com',
        subject: 'Order confirmation',
        text: 'Thank you',
      })

      expect(request).toHaveBeenCalledOnce()
      expect(result).toMatchObject({ success: false, retryable })
    },
  )
})
