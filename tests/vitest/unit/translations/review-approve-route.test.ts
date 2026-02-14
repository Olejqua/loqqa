import { describe, expect, it, vi } from 'vitest';

import { handleTranslationReviewApprove } from '../../../../src/app/api/internal/translations/review/approve/route';

describe('handleTranslationReviewApprove', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/approve', {
      method: 'POST',
      body: JSON.stringify({ translationId: '' })
    });

    const response = await handleTranslationReviewApprove(request, {
      getProjectIdForTranslation: vi.fn(),
      resolveReviewerActorContext: vi.fn(),
      approveTranslation: vi.fn(),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 404 when translation is not found', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/approve', {
      method: 'POST',
      body: JSON.stringify({ translationId: 'tr-missing' })
    });

    const response = await handleTranslationReviewApprove(request, {
      getProjectIdForTranslation: vi.fn(async () => null),
      resolveReviewerActorContext: vi.fn(async () => ({
        reviewedByMembershipId: null,
        actorUserId: null
      })),
      approveTranslation: vi.fn(async () => null),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'translation_not_found' });
  });

  it('approves ai draft translation', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/approve', {
      method: 'POST',
      body: JSON.stringify({ translationId: 'tr-1', reviewedByMembershipId: 'membership-1' })
    });

    const approveTranslation = vi.fn(async () => ({
      id: 'tr-1',
      status: 'approved'
    }));
    const getProjectIdForTranslation = vi.fn(async () => 'project-1');
    const resolveReviewerActorContext = vi.fn(async () => ({
      reviewedByMembershipId: 'membership-from-auth',
      actorUserId: 'user-1'
    }));
    const createAuditEvent = vi.fn(async () => {});

    const response = await handleTranslationReviewApprove(request, {
      getProjectIdForTranslation,
      resolveReviewerActorContext,
      approveTranslation,
      createAuditEvent
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      id: 'tr-1',
      status: 'approved'
    });
    expect(approveTranslation).toHaveBeenCalledWith({
      translationId: 'tr-1',
      reviewedByMembershipId: 'membership-1'
    });
    expect(getProjectIdForTranslation).toHaveBeenCalledWith('tr-1');
    expect(resolveReviewerActorContext).toHaveBeenCalledWith('project-1');
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        action: 'translation.approved',
        targetType: 'translation',
        targetId: 'tr-1',
        actorUserId: 'user-1'
      })
    );
  });

  it('uses auth-driven reviewer membership when payload does not include reviewer', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/approve', {
      method: 'POST',
      body: JSON.stringify({ translationId: 'tr-2' })
    });

    const approveTranslation = vi.fn(async () => ({
      id: 'tr-2',
      status: 'approved'
    }));

    const response = await handleTranslationReviewApprove(request, {
      getProjectIdForTranslation: vi.fn(async () => 'project-2'),
      resolveReviewerActorContext: vi.fn(async () => ({
        reviewedByMembershipId: 'membership-from-auth',
        actorUserId: 'user-2'
      })),
      approveTranslation,
      createAuditEvent: vi.fn(async () => {})
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      id: 'tr-2',
      status: 'approved'
    });
    expect(approveTranslation).toHaveBeenCalledWith({
      translationId: 'tr-2',
      reviewedByMembershipId: 'membership-from-auth'
    });
  });
});
