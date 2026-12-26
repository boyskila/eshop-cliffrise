import type { EmailService } from '@types'
import { fakeEmailService } from './FakeEmailService'
import { ResendEmailService } from './ResendEmailService'
import { isTestMode } from '@utils/func'
import { RESEND_API_KEY } from 'astro:env/server'

class EmailServiceSingleton {
  private static instance: EmailService | null = null

  static getInstance(request: Request): EmailService {
    if (EmailServiceSingleton.instance) {
      return EmailServiceSingleton.instance
    }

    if (isTestMode) {
      return fakeEmailService(request)
    }
    EmailServiceSingleton.instance = new ResendEmailService(RESEND_API_KEY)
    return EmailServiceSingleton.instance
  }

  static setInstance(service: EmailService): void {
    EmailServiceSingleton.instance = service
  }

  static resetInstance(): void {
    EmailServiceSingleton.instance = null
  }
}

export const emailService = {
  get: (request: Request) => EmailServiceSingleton.getInstance(request),
  set: (service: EmailService) => EmailServiceSingleton.setInstance(service),
  reset: () => EmailServiceSingleton.resetInstance(),
}
