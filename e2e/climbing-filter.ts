import { expect, type Page } from '@playwright/test'

export async function setGrade(
  page: Page,
  bound: 'Minimum' | 'Maximum',
  grade: string,
) {
  const filter = page.locator('[data-grade-controls]')
  const grades: string[] = JSON.parse(
    (await filter.getAttribute('data-grades'))!,
  )
  const slider = filter.getByRole('slider', { name: bound + ' grade' })
  const index = grades.indexOf(grade)
  expect(index).toBeGreaterThanOrEqual(0)
  await slider.fill(String(index))
  await expect(slider).toHaveAttribute('aria-valuetext', grade)
}
