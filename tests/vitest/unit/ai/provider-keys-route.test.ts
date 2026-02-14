import { describe, expect, it, vi } from 'vitest';

import {
  handleAiProviderKeysDelete,
  handleAiProviderKeysGet,
  handleAiProviderKeysUpsert
} from '../../../../src/app/api/internal/ai/provider-keys/route';

describe('handleAiProviderKeysGet', () => {
  it('returns 400 for invalid project id', async () => {
    const request = new Request('http://localhost/api/internal/ai/provider-keys?projectId=');

    const response = await handleAiProviderKeysGet(request, {
      resolveOwnerAccess: vi.fn(),
      listByokSecrets: vi.fn(),
      upsertByokSecret: vi.fn(),
      deleteByokSecret: vi.fn(),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      encrypt: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_project_id' });
  });

  it('returns 403 when user is not owner', async () => {
    const request = new Request('http://localhost/api/internal/ai/provider-keys?projectId=project-1');

    const response = await handleAiProviderKeysGet(request, {
      resolveOwnerAccess: vi.fn(async () => ({ ok: false, error: 'forbidden' })),
      listByokSecrets: vi.fn(),
      upsertByokSecret: vi.fn(),
      deleteByokSecret: vi.fn(),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      encrypt: vi.fn()
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'forbidden' });
  });

  it('returns provider key states', async () => {
    const request = new Request('http://localhost/api/internal/ai/provider-keys?projectId=project-1');

    const response = await handleAiProviderKeysGet(request, {
      resolveOwnerAccess: vi.fn(async () => ({
        ok: true,
        access: {
          projectId: 'project-1',
          billingMode: 'byok',
          organizationId: 'org-1',
          actorUserId: 'user-1'
        }
      })),
      listByokSecrets: vi.fn(async () => [
        { provider: 'google', keyLastFour: '1234' },
        { provider: 'openai', keyLastFour: '5555' }
      ]),
      upsertByokSecret: vi.fn(),
      deleteByokSecret: vi.fn(),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      encrypt: vi.fn()
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      projectId: 'project-1',
      billingMode: 'byok',
      providers: [
        { provider: 'google', configured: true, keyLastFour: '1234' },
        { provider: 'openai', configured: true, keyLastFour: '5555' },
        { provider: 'anthropic', configured: false, keyLastFour: null }
      ]
    });
  });
});

describe('handleAiProviderKeysUpsert', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/ai/provider-keys', {
      method: 'POST',
      body: JSON.stringify({ projectId: 'project-1', provider: 'bad' })
    });

    const response = await handleAiProviderKeysUpsert(request, {
      resolveOwnerAccess: vi.fn(),
      listByokSecrets: vi.fn(),
      upsertByokSecret: vi.fn(),
      deleteByokSecret: vi.fn(),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      encrypt: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('encrypts and upserts byok key', async () => {
    const request = new Request('http://localhost/api/internal/ai/provider-keys', {
      method: 'POST',
      body: JSON.stringify({
        projectId: 'project-1',
        provider: 'google',
        apiKey: 'abcd1234'
      })
    });

    const encrypt = vi.fn(() => 'enc:v1:abc');
    const upsertByokSecret = vi.fn(async () => {});
    const createAuditEvent = vi.fn(async () => {});
    const createBillingEntry = vi.fn(async () => {});

    const response = await handleAiProviderKeysUpsert(request, {
      resolveOwnerAccess: vi.fn(async () => ({
        ok: true,
        access: {
          projectId: 'project-1',
          billingMode: 'byok',
          organizationId: 'org-1',
          actorUserId: 'user-1'
        }
      })),
      listByokSecrets: vi.fn(),
      upsertByokSecret,
      deleteByokSecret: vi.fn(),
      createAuditEvent,
      createBillingEntry,
      encrypt,
      encryptionKey: '12345678901234567890123456789012'
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      provider: 'google',
      keyLastFour: '1234'
    });
    expect(encrypt).toHaveBeenCalledWith('abcd1234', '12345678901234567890123456789012');
    expect(upsertByokSecret).toHaveBeenCalledWith({
      organizationId: 'org-1',
      provider: 'google',
      encryptedKey: 'enc:v1:abc',
      keyLastFour: '1234'
    });
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        actorUserId: 'user-1',
        action: 'ai.byok_key_upserted'
      })
    );
    expect(createBillingEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        mode: 'byok',
        provider: 'google',
        model: 'byok_key_upsert',
        units: 1,
        amountUsd: 0
      })
    );
  });
});

describe('handleAiProviderKeysDelete', () => {
  it('deletes provider key', async () => {
    const request = new Request('http://localhost/api/internal/ai/provider-keys', {
      method: 'DELETE',
      body: JSON.stringify({
        projectId: 'project-1',
        provider: 'google'
      })
    });

    const deleteByokSecret = vi.fn(async () => true);
    const createAuditEvent = vi.fn(async () => {});
    const createBillingEntry = vi.fn(async () => {});

    const response = await handleAiProviderKeysDelete(request, {
      resolveOwnerAccess: vi.fn(async () => ({
        ok: true,
        access: {
          projectId: 'project-1',
          billingMode: 'byok',
          organizationId: 'org-1',
          actorUserId: 'user-1'
        }
      })),
      listByokSecrets: vi.fn(),
      upsertByokSecret: vi.fn(),
      deleteByokSecret,
      createAuditEvent,
      createBillingEntry,
      encrypt: vi.fn()
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true, deleted: true });
    expect(deleteByokSecret).toHaveBeenCalledWith({ organizationId: 'org-1', provider: 'google' });
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        actorUserId: 'user-1',
        action: 'ai.byok_key_deleted'
      })
    );
    expect(createBillingEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        mode: 'byok',
        provider: 'google',
        model: 'byok_key_delete',
        units: 1,
        amountUsd: 0
      })
    );
  });
});
