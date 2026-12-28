import { Resend, type ErrorResponse } from 'resend'
import type { EmailData, EmailResult, EmailService } from '@types'

// Resend defines the names (https://resend.com/docs/api-reference/errors).
// We decide which rejections should stop retries when statusCode is absent.
const permanentErrors: ReadonlySet<string> = new Set<string>([
  'validation_error',
  'missing_api_key',
  'restricted_api_key',
  'invalid_api_key',
  'not_found',
  'method_not_allowed',
  'invalid_attachment',
  'invalid_from_address',
  'invalid_access',
  'invalid_parameter',
  'invalid_region',
  'missing_required_field',
  'security_error',
] satisfies ErrorResponse['name'][])

const isRetryable = (error: unknown) => {
  if (!error || typeof error !== 'object') return true

  // For JSON errors, Resend 6.12.3 passes through the response body and
  // does not expose the HTTP status separately.
  if ('statusCode' in error && typeof error.statusCode === 'number') {
    const status = error.statusCode
    return (
      status < 400 || status >= 500 || [408, 409, 425, 429].includes(status)
    )
  }

  if ('name' in error && typeof error.name === 'string') {
    return !permanentErrors.has(error.name)
  }
  return true
}

export class ResendEmailService implements EmailService {
  private resend: Resend

  constructor(apiKey: string) {
    this.resend = new Resend(apiKey)
  }

  async send(data: EmailData): Promise<EmailResult> {
    try {
      const { data: email, error } = await this.resend.emails.send(data)
      if (error) {
        return {
          success: false,
          error: error.message,
          retryable: isRetryable(error),
        }
      }

      if (typeof email?.id !== 'string' || !email.id.trim()) {
        return {
          success: false,
          error: 'Resend returned no valid email ID',
          retryable: true,
        }
      }
      return { success: true }
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Unknown error',
        retryable: isRetryable(err),
      }
    }
  }
}
