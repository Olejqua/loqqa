import { expect, test } from '@playwright/test';

test('translation review flow loads ai drafts with search/pagination and supports edit + batch reject', async ({ page }) => {
  let updatePayload: Record<string, unknown> | null = null;
  let batchPayload: Record<string, unknown> | null = null;

  await page.route('**/api/internal/translations/review**', async (route) => {
    const url = new URL(route.request().url());
    const pageParam = url.searchParams.get('page') ?? '1';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        items:
          pageParam === '1'
            ? [
                {
                  id: 'tr-1',
                  language: 'fr',
                  value: 'Bonjour',
                  status: 'ai_draft',
                  namespace: 'common',
                  key: 'welcome',
                  sourceText: 'Hello'
                }
              ]
            : [],
        page: Number(pageParam),
        pageSize: 20,
        hasMore: false
      })
    });
  });

  await page.route('**/api/internal/translations/review', async (route) => {
    if (route.request().method() !== 'PATCH') {
      await route.continue();
      return;
    }

    updatePayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, id: 'tr-1', value: 'Salut' })
    });
  });

  await page.route('**/api/internal/translations/review/batch', async (route) => {
    batchPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, action: 'reject', updatedCount: 1 })
    });
  });

  await page.route('**/api/internal/translations/review/approve', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, id: 'tr-1', status: 'approved' })
    });
  });

  await page.route('**/api/internal/translations/review/history?translationId=*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        items: [
          {
            id: 'audit-1',
            action: 'translation.draft_updated',
            createdAt: '2026-02-13T12:00:00.000Z',
            payload: { previousValue: 'Bonjour', value: 'Salut' }
          }
        ]
      })
    });
  });

  await page.goto('/app?projectId=project-1');

  await page.getByLabel('Search').fill('wel');
  await page.getByRole('button', { name: 'Load AI Drafts' }).click();
  await expect(page.getByText('Loaded 1 draft items.')).toBeVisible();
  await expect(page.getByText('common.welcome [fr]')).toBeVisible();
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByText('translation.draft_updated')).toBeVisible();

  await page.getByLabel('Draft').fill('Salut');
  await page.getByRole('button', { name: 'Save Draft' }).click();
  await expect(page.getByText('Draft tr-1 saved.')).toBeVisible();

  await page.getByRole('button', { name: 'Select All' }).click();
  await page.getByRole('button', { name: 'Batch Reject' }).click();
  await expect(page.getByText('Batch reject completed for 1 items.')).toBeVisible();
  await expect(page.getByText('common.welcome [fr]')).not.toBeVisible();

  expect(updatePayload).toMatchObject({
    translationId: 'tr-1',
    value: 'Salut'
  });
  expect(batchPayload).toMatchObject({
    projectId: 'project-1',
    translationIds: ['tr-1'],
    action: 'reject'
  });
});
