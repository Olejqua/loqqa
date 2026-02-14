import { describe, expect, it, vi } from 'vitest';

import { handleTranslationReviewReject } from '../../../../src/app/api/internal/translations/review/reject/route';

describe('handleTranslationReviewReject', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/reject', {
      method: 'POST',
      body: JSON.stringify({ translationId: '' })
    });

    const response = await handleTranslationReviewReject(request, {
      getProjectIdForTranslation: vi.fn(),
      resolveReviewerActorContext: vi.fn(),
      rejectTranslation: vi.fn(),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 404 when translation is not found', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/reject', {
      method: 'POST',
      body: JSON.stringify({ translationId: 'tr-missing' })
    });

    const response = await handleTranslationReviewReject(request, {
      getProjectIdForTranslation: vi.fn(async () => null),
      resolveReviewerActorContext: vi.fn(async () => ({
        reviewedByMembershipId: null,
        actorUserId: null
      })),
      rejectTranslation: vi.fn(async () => null),
      createAuditEvent: vi.fn()
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'translation_not_found' });
  });

  it('marks translation as reviewed and stores reviewer membership', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/reject', {
      method: 'POST',
      body: JSON.stringify({ translationId: 'tr-1', reviewedByMembershipId: 'membership-1' })
    });

    const rejectTranslation = vi.fn(async () => ({
      id: 'tr-1',
      status: 'reviewed'
    }));
    const createAuditEvent = vi.fn(async () => {});

    const response = await handleTranslationReviewReject(request, {
      getProjectIdForTranslation: vi.fn(async () => 'project-1'),
      resolveReviewerActorContext: vi.fn(async () => ({
        reviewedByMembershipId: 'membership-from-auth',
        actorUserId: 'user-1'
      })),
      rejectTranslation,
      createAuditEvent
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      id: 'tr-1',
      status: 'reviewed'
    });
    expect(rejectTranslation).toHaveBeenCalledWith({
      translationId: 'tr-1',
      reviewedByMembershipId: 'membership-1'
    });
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        action: 'translation.rejected',
        targetType: 'translation',
        targetId: 'tr-1',
        actorUserId: 'user-1'
      })
    );
  });

  it('uses auth-driven reviewer membership when payload reviewer is missing', async () => {
    const request = new Request('http://localhost/api/internal/translations/review/reject', {
      method: 'POST',
      body: JSON.stringify({ translationId: 'tr-2' })
    });

    const rejectTranslation = vi.fn(async () => ({
      id: 'tr-2',
      status: 'reviewed'
    }));

    const response = await handleTranslationReviewReject(request, {
      getProjectIdForTranslation: vi.fn(async () => 'project-2'),
      resolveReviewerActorContext: vi.fn(async () => ({
        reviewedByMembershipId: 'membership-from-auth',
        actorUserId: 'user-2'
      })),
      rejectTranslation,
      createAuditEvent: vi.fn(async () => {})
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      id: 'tr-2',
      status: 'reviewed'
    });
    expect(rejectTranslation).toHaveBeenCalledWith({
      translationId: 'tr-2',
      reviewedByMembershipId: 'membership-from-auth'
    });
  });
});
