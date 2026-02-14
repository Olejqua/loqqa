import { describe, expect, it, vi } from 'vitest';

import { handleStripeBillingSyncCron } from '@/app/api/internal/billing/stripe/sync/cron/route';

describe('handleStripeBillingSyncCron', () => {
  it('returns 500 when cron secret is not configured', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync/cron', {
      method: 'POST'
    });

    const response = await handleStripeBillingSyncCron(request, {
      runBatchSync: vi.fn()
    });

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'cron_secret_missing' });
  });

  it('returns 401 when secret is invalid', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync/cron', {
      method: 'POST',
      headers: {
        'x-cron-secret': 'bad'
      }
    });

    const response = await handleStripeBillingSyncCron(request, {
      runBatchSync: vi.fn(),
      cronSecret: 'good'
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'unauthorized' });
  });

  it('runs batch sync and returns summary', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync/cron', {
      method: 'POST',
      headers: {
        'x-cron-secret': 'good'
      },
      body: JSON.stringify({ limit: 25 })
    });

    const runBatchSync = vi.fn(async () => ({
      processed: 3,
      synced: 2,
      failed: 1
    }));

    const response = await handleStripeBillingSyncCron(request, {
      runBatchSync,
      cronSecret: 'good'
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      processed: 3,
      synced: 2,
      failed: 1
    });
    expect(runBatchSync).toHaveBeenCalledWith(25);
  });
});
