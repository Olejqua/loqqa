import { describe, expect, it, vi } from 'vitest';

import { handleStripeBillingSync } from '@/app/api/internal/billing/stripe/sync/route';

describe('handleStripeBillingSync', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync', {
      method: 'POST',
      body: JSON.stringify({ ledgerId: '' })
    });

    const response = await handleStripeBillingSync(request, {
      getBillingLedger: vi.fn(),
      syncLedgerToStripe: vi.fn(),
      markLedgerSyncStatus: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 404 when ledger entry is not found', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync', {
      method: 'POST',
      body: JSON.stringify({ ledgerId: 'ledger-missing' })
    });

    const response = await handleStripeBillingSync(request, {
      getBillingLedger: vi.fn(async () => null),
      syncLedgerToStripe: vi.fn(),
      markLedgerSyncStatus: vi.fn(),
      stripeSecretKey: 'sk_test_123'
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'billing_ledger_not_found' });
  });

  it('returns 500 when stripe secret key is missing', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync', {
      method: 'POST',
      body: JSON.stringify({ ledgerId: 'ledger-1' })
    });

    const response = await handleStripeBillingSync(request, {
      getBillingLedger: vi.fn(async () => ({
        id: 'ledger-1',
        mode: 'managed',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        units: 10,
        amountUsd: 0.01,
        createdAt: new Date('2026-02-14T10:00:00.000Z'),
        metadata: {}
      })),
      syncLedgerToStripe: vi.fn(),
      markLedgerSyncStatus: vi.fn()
    });

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'stripe_secret_key_missing' });
  });

  it('syncs ledger entry and marks status as synced', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync', {
      method: 'POST',
      body: JSON.stringify({ ledgerId: 'ledger-1' })
    });

    const syncLedgerToStripe = vi.fn(async () => ({
      eventName: 'ai_tokens',
      idempotencyKey: 'billing_ledger:ledger-1'
    }));
    const markLedgerSyncStatus = vi.fn(async () => {});

    const response = await handleStripeBillingSync(request, {
      getBillingLedger: vi.fn(async () => ({
        id: 'ledger-1',
        mode: 'managed',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        units: 10,
        amountUsd: 0.01,
        createdAt: new Date('2026-02-14T10:00:00.000Z'),
        metadata: {}
      })),
      syncLedgerToStripe,
      markLedgerSyncStatus,
      stripeSecretKey: 'sk_test_123'
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      ledgerId: 'ledger-1',
      synced: true,
      eventName: 'ai_tokens'
    });
    expect(markLedgerSyncStatus).toHaveBeenCalledWith(
      'ledger-1',
      expect.objectContaining({
        status: 'synced',
        eventName: 'ai_tokens'
      })
    );
  });

  it('marks ledger sync as failed when stripe sync errors', async () => {
    const request = new Request('http://localhost/api/internal/billing/stripe/sync', {
      method: 'POST',
      body: JSON.stringify({ ledgerId: 'ledger-1' })
    });

    const markLedgerSyncStatus = vi.fn(async () => {});

    const response = await handleStripeBillingSync(request, {
      getBillingLedger: vi.fn(async () => ({
        id: 'ledger-1',
        mode: 'managed',
        provider: 'openai',
        model: 'gpt-4.1-mini',
        units: 10,
        amountUsd: 0.01,
        createdAt: new Date('2026-02-14T10:00:00.000Z'),
        metadata: {}
      })),
      syncLedgerToStripe: vi.fn(async () => {
        throw new Error('stripe_api_error:429');
      }),
      markLedgerSyncStatus,
      stripeSecretKey: 'sk_test_123'
    });

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'stripe_sync_failed' });
    expect(markLedgerSyncStatus).toHaveBeenCalledWith(
      'ledger-1',
      expect.objectContaining({
        status: 'failed',
        message: 'stripe_api_error:429'
      })
    );
  });
});
