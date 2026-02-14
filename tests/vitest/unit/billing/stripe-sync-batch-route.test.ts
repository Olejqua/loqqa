import { describe, expect, it, vi } from 'vitest';

import { handleStripeBillingSyncBatch } from '@/app/api/internal/billing/stripe/sync/batch/route';

describe('handleStripeBillingSyncBatch', () => {
  it('returns 500 when stripe secret key is missing', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync/batch', {
      method: 'POST',
      body: JSON.stringify({ limit: 10 })
    });

    const response = await handleStripeBillingSyncBatch(request, {
      listRetryableLedgerEntries: vi.fn(async () => []),
      syncLedgerToStripe: vi.fn(),
      markLedgerSyncStatus: vi.fn()
    });

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'stripe_secret_key_missing' });
  });

  it('processes retryable entries and returns summary', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync/batch', {
      method: 'POST',
      body: JSON.stringify({ limit: 2 })
    });

    const syncLedgerToStripe = vi
      .fn()
      .mockResolvedValueOnce({ eventName: 'ai_tokens', idempotencyKey: 'billing_ledger:ledger-1' })
      .mockRejectedValueOnce(new Error('stripe_api_error:500'));
    const markLedgerSyncStatus = vi.fn(async () => {});

    const response = await handleStripeBillingSyncBatch(request, {
      listRetryableLedgerEntries: vi.fn(async () => [
        {
          id: 'ledger-1',
          mode: 'managed',
          provider: 'openai',
          model: 'gpt-4.1-mini',
          units: 10,
          amountUsd: 0.01,
          createdAt: new Date('2026-02-14T10:00:00.000Z'),
          metadata: { stripeCustomerId: 'cus_123' },
          nextAttempts: 1
        },
        {
          id: 'ledger-2',
          mode: 'managed',
          provider: 'openai',
          model: 'gpt-4.1-mini',
          units: 11,
          amountUsd: 0.02,
          createdAt: new Date('2026-02-14T10:01:00.000Z'),
          metadata: { stripeCustomerId: 'cus_123' },
          nextAttempts: 2
        }
      ]),
      syncLedgerToStripe,
      markLedgerSyncStatus,
      stripeSecretKey: 'sk_test_123'
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      processed: 2,
      synced: 1,
      failed: 1
    });
    expect(markLedgerSyncStatus).toHaveBeenCalledWith(
      'ledger-1',
      expect.objectContaining({ status: 'synced', attempts: 1 })
    );
    expect(markLedgerSyncStatus).toHaveBeenCalledWith(
      'ledger-2',
      expect.objectContaining({ status: 'failed', attempts: 2, message: 'stripe_api_error:500' })
    );
  });
});
