import { expect, test } from '@playwright/test';

test('github settings flow saves selected repository configuration', async ({ page }) => {
  let savedPayload: Record<string, unknown> | null = null;

  await page.route('**/api/internal/github/settings?projectId=*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, settings: null })
    });
  });

  await page.route('**/api/internal/github/install-url?projectId=*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        installUrl: 'https://github.com/apps/ai-localiser-app/installations/new?state=project-1'
      })
    });
  });

  await page.route('**/api/internal/github/repositories?projectId=*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        repositories: [
          { id: 101, owner: 'acme', name: 'web-app', defaultBranch: 'main' },
          { id: 102, owner: 'acme', name: 'admin-panel', defaultBranch: 'master' }
        ]
      })
    });
  });

  await page.route('**/api/internal/github/settings', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }

    savedPayload = route.request().postDataJSON();

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, projectId: 'project-1' })
    });
  });

  await page.goto('/app?projectId=project-1');

  await expect(page.getByText('GitHub Integration Setup')).toBeVisible();

  await page.getByRole('button', { name: 'Generate Install URL' }).click();
  await expect(page.getByRole('link', { name: 'Open GitHub App Installation' })).toBeVisible();

  await page.getByRole('button', { name: 'Load Repositories' }).click();
  await page.getByRole('combobox', { name: 'Repository' }).click();
  await page.getByRole('option', { name: 'acme/admin-panel (master)' }).click();

  await page.getByRole('button', { name: 'Save GitHub Settings' }).click();

  await expect(page.getByText('GitHub settings saved.')).toBeVisible();
  expect(savedPayload).toMatchObject({
    projectId: 'project-1',
    repoId: 102,
    repoOwner: 'acme',
    repoName: 'admin-panel',
    defaultBranch: 'master',
    localePathPattern: 'messages/**/*.json'
  });
});
