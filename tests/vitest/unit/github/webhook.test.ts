import { describe, expect, it, vi } from 'vitest';

import { handleGithubWebhook } from '../../../../src/lib/github/webhook';

describe('handleGithubWebhook', () => {
  it('returns 401 for invalid webhook signature', async () => {
    const request = new Request('http://localhost/api/internal/github/webhook', {
      method: 'POST',
      headers: {
        'x-github-event': 'push',
        'x-github-delivery': 'delivery-1',
        'x-hub-signature-256': 'sha256=invalid'
      },
      body: JSON.stringify({ ref: 'refs/heads/main' })
    });

    const response = await handleGithubWebhook(request, {
      verifySignature: vi.fn(async () => false),
      upsertDelivery: vi.fn(),
      onPushEvent: vi.fn(),
      onInstallationEvent: vi.fn()
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_signature' });
  });

  it('returns duplicate marker when delivery already processed', async () => {
    const request = new Request('http://localhost/api/internal/github/webhook', {
      method: 'POST',
      headers: {
        'x-github-event': 'push',
        'x-github-delivery': 'delivery-2',
        'x-hub-signature-256': 'sha256=valid'
      },
      body: JSON.stringify({ ref: 'refs/heads/main', repository: { id: 1 } })
    });

    const upsertDelivery = vi.fn(async () => ({ alreadyProcessed: true }));

    const response = await handleGithubWebhook(request, {
      verifySignature: vi.fn(async () => true),
      upsertDelivery,
      onPushEvent: vi.fn(),
      onInstallationEvent: vi.fn()
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, duplicate: true });
    expect(upsertDelivery).toHaveBeenCalledTimes(1);
  });

  it('routes push event when delivery is new', async () => {
    const request = new Request('http://localhost/api/internal/github/webhook', {
      method: 'POST',
      headers: {
        'x-github-event': 'push',
        'x-github-delivery': 'delivery-3',
        'x-hub-signature-256': 'sha256=valid'
      },
      body: JSON.stringify({ ref: 'refs/heads/main', repository: { id: 2 } })
    });

    const onPushEvent = vi.fn(async () => {});

    const response = await handleGithubWebhook(request, {
      verifySignature: vi.fn(async () => true),
      upsertDelivery: vi.fn(async () => ({ alreadyProcessed: false })),
      onPushEvent,
      onInstallationEvent: vi.fn()
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, handled: true });
    expect(onPushEvent).toHaveBeenCalledTimes(1);
    expect(onPushEvent).toHaveBeenCalledWith(
      expect.objectContaining({ ref: 'refs/heads/main' }),
      expect.objectContaining({ deliveryId: 'delivery-3' })
    );
  });

  it('routes installation event when delivery is new', async () => {
    const request = new Request('http://localhost/api/internal/github/webhook', {
      method: 'POST',
      headers: {
        'x-github-event': 'installation',
        'x-github-delivery': 'delivery-4',
        'x-hub-signature-256': 'sha256=valid'
      },
      body: JSON.stringify({ action: 'created', installation: { id: 10 } })
    });

    const onInstallationEvent = vi.fn(async () => {});

    const response = await handleGithubWebhook(request, {
      verifySignature: vi.fn(async () => true),
      upsertDelivery: vi.fn(async () => ({ alreadyProcessed: false })),
      onPushEvent: vi.fn(),
      onInstallationEvent
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, handled: true });
    expect(onInstallationEvent).toHaveBeenCalledTimes(1);
    expect(onInstallationEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'created' }),
      expect.objectContaining({ deliveryId: 'delivery-4' })
    );
  });
});
