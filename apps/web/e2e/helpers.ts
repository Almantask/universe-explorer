import { expect, type Page } from '@playwright/test';

/** Opens the app and fails the test on any page or shader error. Returns the list to check at the end. */
export async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('THREE.')) errors.push(message.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => window.universe && window.universe.renderer.layers.length > 0);
  expect(errors).toEqual([]);
  return errors;
}
