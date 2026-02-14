import { expect, test } from '@playwright/test';

test('ai billing panel loads settings and updates billing mode', async ({ page }) => {
  let patchPayload: Record<string, unknown> | null = null;

  await page.route('**/api/internal/ai/provider-keys?projectId=project-1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        projectId: 'project-1',
        billingMode: 'managed',
        providers: [
          { provider: 'google', configured: true, keyLastFour: '1234' },
          { provider: 'openai', configured: false, keyLastFour: null },
          { provider: 'anthropic', configured: false, keyLastFour: null }
        ]
      })
    });
  });

  await page.route('**/api/internal/ai/billing-mode', async (route) => {
    patchPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        projectId: 'project-1',
        billingMode: 'byok'
      })
    });
  });

  await page.goto('/app?projectId=project-1');

  await page.getByRole('button', { name: 'Load AI Settings' }).click();
  await expect(page.getByText('AI settings loaded.')).toBeVisible();
  await expect(page.getByText('google: configured (••••1234)')).toBeVisible();

  await page.getByRole('combobox', { name: 'Billing mode' }).click();
  await page.getByRole('option', { name: 'byok' }).click();
  await page.getByRole('button', { name: 'Save Billing Mode' }).click();

  await expect(page.getByText('Billing mode updated: byok.')).toBeVisible();
  expect(patchPayload).toEqual({
    projectId: 'project-1',
    billingMode: 'byok'
  });
});

test('ai billing panel locks write actions for non-owner access', async ({ page }) => {
  await page.route('**/api/internal/ai/provider-keys?projectId=project-1', async (route) => {
    await route.fulfill({
      status: 403,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: false,
        error: 'forbidden'
      })
    });
  });

  await page.goto('/app?projectId=project-1');

  await page.getByRole('button', { name: 'Load AI Settings' }).click();
  await expect(
    page.getByText('Access denied: owner role required to manage billing and provider keys.')
  ).toBeVisible();

  await expect(page.getByRole('button', { name: 'Save Billing Mode' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save Provider Key' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Remove Provider Key' })).toBeDisabled();
});
