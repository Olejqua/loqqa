import { describe, expect, it, vi } from 'vitest';

import { handleProjectBillingModeUpdate } from '../../../../src/app/api/internal/ai/billing-mode/route';

describe('handleProjectBillingModeUpdate', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/ai/billing-mode', {
      method: 'PATCH',
      body: JSON.stringify({ projectId: 'project-1', billingMode: 'invalid' })
    });

    const response = await handleProjectBillingModeUpdate(request, {
      resolveOwnerAccess: vi.fn(),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      updateProjectBillingMode: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 403 when user is not owner', async () => {
    const request = new Request('http://localhost/api/internal/ai/billing-mode', {
      method: 'PATCH',
      body: JSON.stringify({ projectId: 'project-1', billingMode: 'byok' })
    });

    const response = await handleProjectBillingModeUpdate(request, {
      resolveOwnerAccess: vi.fn(async () => ({ ok: false, error: 'forbidden' })),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      updateProjectBillingMode: vi.fn(async () => null)
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'forbidden' });
  });

  it('returns 404 when project does not exist', async () => {
    const request = new Request('http://localhost/api/internal/ai/billing-mode', {
      method: 'PATCH',
      body: JSON.stringify({ projectId: 'project-1', billingMode: 'byok' })
    });

    const response = await handleProjectBillingModeUpdate(request, {
      resolveOwnerAccess: vi.fn(async () => ({ ok: false, error: 'project_not_found' })),
      createAuditEvent: vi.fn(),
      createBillingEntry: vi.fn(),
      updateProjectBillingMode: vi.fn(async () => null)
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'project_not_found' });
  });

  it('updates billing mode', async () => {
    const request = new Request('http://localhost/api/internal/ai/billing-mode', {
      method: 'PATCH',
      body: JSON.stringify({ projectId: 'project-1', billingMode: 'managed' })
    });

    const updateProjectBillingMode = vi.fn(async () => ({
      id: 'project-1',
      billingMode: 'managed'
    }));
    const createAuditEvent = vi.fn(async () => {});
    const createBillingEntry = vi.fn(async () => {});

    const response = await handleProjectBillingModeUpdate(request, {
      resolveOwnerAccess: vi.fn(async () => ({
        ok: true,
        access: {
          projectId: 'project-1',
          organizationId: 'org-1',
          billingMode: 'byok',
          actorUserId: 'user-1'
        }
      })),
      createAuditEvent,
      createBillingEntry,
      updateProjectBillingMode
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      projectId: 'project-1',
      billingMode: 'managed'
    });
    expect(updateProjectBillingMode).toHaveBeenCalledWith({
      projectId: 'project-1',
      billingMode: 'managed'
    });
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        actorUserId: 'user-1',
        action: 'ai.billing_mode_updated'
      })
    );
    expect(createBillingEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        projectId: 'project-1',
        mode: 'managed',
        provider: 'system',
        model: 'billing_mode_transition',
        units: 1,
        amountUsd: 0
      })
    );
  });
});
