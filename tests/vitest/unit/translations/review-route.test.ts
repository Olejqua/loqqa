import { describe, expect, it, vi } from 'vitest';

import {
  handleTranslationReviewList,
  handleTranslationReviewUpdate
} from '../../../../src/app/api/internal/translations/review/route';

describe('handleTranslationReviewList', () => {
  it('returns 400 for invalid project id', async () => {
    const request = new Request('http://localhost/api/internal/translations/review?projectId=&language=fr');

    const response = await handleTranslationReviewList(request, {
      listDraftTranslations: vi.fn(async () => ({ items: [], hasMore: false })),
      updateDraftTranslation: vi.fn(),
      createAuditEvent: vi.fn(),
      resolveReviewerActorContext: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_project_id' });
  });

  it('returns 400 for invalid language', async () => {
    const request = new Request('http://localhost/api/internal/translations/review?projectId=project-1&language=');

    const response = await handleTranslationReviewList(request, {
      listDraftTranslations: vi.fn(async () => ({ items: [], hasMore: false })),
      updateDraftTranslation: vi.fn(),
      createAuditEvent: vi.fn(),
      resolveReviewerActorContext: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_language' });
  });

  it('returns ai draft translations for project and locale', async () => {
    const request = new Request(
      'http://localhost/api/internal/translations/review?projectId=project-1&language=fr'
    );

    const listDraftTranslations = vi.fn(async () => ({
      items: [
        {
          id: 'tr-1',
          language: 'fr',
          value: 'Bonjour',
          status: 'ai_draft',
          translationKey: {
            namespace: 'common',
            key: 'welcome',
            sourceText: 'Hello'
          }
        }
      ],
      hasMore: true
    }));

    const response = await handleTranslationReviewList(request, {
      listDraftTranslations,
      updateDraftTranslation: vi.fn(),
      createAuditEvent: vi.fn(),
      resolveReviewerActorContext: vi.fn()
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      items: [
        {
          id: 'tr-1',
          language: 'fr',
          value: 'Bonjour',
          status: 'ai_draft',
          namespace: 'common',
          key: 'welcome',
          sourceText: 'Hello'
        }
      ],
      page: 1,
      pageSize: 20,
      hasMore: true
    });
    expect(listDraftTranslations).toHaveBeenCalledWith({
      projectId: 'project-1',
      language: 'fr',
      search: '',
      page: 1,
      pageSize: 20
    });
  });

  it('passes search and pagination params to list query', async () => {
    const request = new Request(
      'http://localhost/api/internal/translations/review?projectId=project-1&language=fr&q=wel&page=2&pageSize=10'
    );

    const listDraftTranslations = vi.fn(async () => ({
      items: [],
      hasMore: false
    }));

    const response = await handleTranslationReviewList(request, {
      listDraftTranslations,
      updateDraftTranslation: vi.fn(),
      createAuditEvent: vi.fn(),
      resolveReviewerActorContext: vi.fn()
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      items: [],
      page: 2,
      pageSize: 10,
      hasMore: false
    });
    expect(listDraftTranslations).toHaveBeenCalledWith({
      projectId: 'project-1',
      language: 'fr',
      search: 'wel',
      page: 2,
      pageSize: 10
    });
  });
});

describe('handleTranslationReviewUpdate', () => {
  it('returns 400 for invalid payload', async () => {
    const request = new Request('http://localhost/api/internal/translations/review', {
      method: 'PATCH',
      body: JSON.stringify({ translationId: '' })
    });

    const response = await handleTranslationReviewUpdate(request, {
      listDraftTranslations: vi.fn(),
      updateDraftTranslation: vi.fn(),
      createAuditEvent: vi.fn(),
      resolveReviewerActorContext: vi.fn()
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'invalid_payload' });
  });

  it('returns 404 when translation is not found', async () => {
    const request = new Request('http://localhost/api/internal/translations/review', {
      method: 'PATCH',
      body: JSON.stringify({ translationId: 'tr-missing', value: 'Bonjour' })
    });

    const response = await handleTranslationReviewUpdate(request, {
      listDraftTranslations: vi.fn(),
      updateDraftTranslation: vi.fn(async () => null),
      createAuditEvent: vi.fn(),
      resolveReviewerActorContext: vi.fn()
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ ok: false, error: 'translation_not_found' });
  });

  it('updates draft translation text', async () => {
    const request = new Request('http://localhost/api/internal/translations/review', {
      method: 'PATCH',
      body: JSON.stringify({ translationId: 'tr-1', value: 'Bonjour modifie' })
    });

    const updateDraftTranslation = vi.fn(async () => ({
      id: 'tr-1',
      value: 'Bonjour modifie',
      previousValue: 'Bonjour',
      projectId: 'project-1'
    }));
    const createAuditEvent = vi.fn(async () => {});
    const resolveReviewerActorContext = vi.fn(async () => ({
      reviewedByMembershipId: 'membership-1',
      actorUserId: 'user-1'
    }));

    const response = await handleTranslationReviewUpdate(request, {
      listDraftTranslations: vi.fn(),
      updateDraftTranslation,
      createAuditEvent,
      resolveReviewerActorContext
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      id: 'tr-1',
      value: 'Bonjour modifie'
    });
    expect(updateDraftTranslation).toHaveBeenCalledWith({
      translationId: 'tr-1',
      value: 'Bonjour modifie'
    });
    expect(createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        action: 'translation.draft_updated',
        targetType: 'translation',
        targetId: 'tr-1',
        actorUserId: 'user-1'
      })
    );
  });
});
