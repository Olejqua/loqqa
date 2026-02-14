import { expect, test } from '@playwright/test';

test('ai run trigger creates and executes job from app page', async ({ page }) => {
  let createPayload: Record<string, unknown> | null = null;
  let runPayload: Record<string, unknown> | null = null;

  await page.route('**/api/internal/ai/jobs', async (route) => {
    createPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, jobId: 'job-42', status: 'queued' })
    });
  });

  await page.route('**/api/internal/ai/jobs/run', async (route) => {
    runPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        jobId: 'job-42',
        status: 'completed',
        totalInputTokens: 40,
        totalOutputTokens: 18
      })
    });
  });

  await page.goto('/app?projectId=project-1');

  await page.getByRole('combobox', { name: 'AI Provider' }).click();
  await page.getByRole('option', { name: 'openai' }).click();
  await page.getByRole('combobox', { name: 'AI Model' }).click();
  await page.getByRole('option', { name: 'gpt-4.1', exact: true }).click();
  await page.getByLabel('Source locale').fill('en');
  await page.getByLabel('Target locale').fill('de');

  await page.getByRole('button', { name: 'Run AI Translation' }).click();

  await expect(page.getByText('AI translation completed. Job job-42 (58 tokens).')).toBeVisible();

  expect(createPayload).toMatchObject({
    projectId: 'project-1',
    provider: 'openai',
    model: 'gpt-4.1',
    sourceLocale: 'en',
    targetLocales: ['de']
  });

  expect(runPayload).toMatchObject({
    jobId: 'job-42'
  });
});
