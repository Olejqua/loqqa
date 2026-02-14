'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type ReviewItem = {
  id: string;
  language: string;
  value: string;
  status: string;
  namespace: string;
  key: string;
  sourceText: string;
};

type HistoryItem = {
  id: string;
  action: string;
  createdAt: string;
  payload: unknown;
};

type Tone = 'neutral' | 'success' | 'danger';

async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const payload = await response.json();
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error ? String(payload.error) : `request_failed_${response.status}`);
  }
  return payload as T;
}

export function TranslationReviewPanel() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId') ?? 'project-1';

  const [language, setLanguage] = useState('fr');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [historyByTranslationId, setHistoryByTranslationId] = useState<Record<string, HistoryItem[]>>({});
  const [openHistoryIds, setOpenHistoryIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: Tone; message: string }>({
    tone: 'neutral',
    message: 'Ready'
  });

  const hasItems = useMemo(() => items.length > 0, [items.length]);

  async function loadDrafts(nextPage = 1) {
    setBusy(true);
    try {
      const result = await fetchJson<{
        ok: true;
        items: ReviewItem[];
        page: number;
        pageSize: number;
        hasMore: boolean;
      }>(
        `/api/internal/translations/review?projectId=${encodeURIComponent(projectId)}&language=${encodeURIComponent(language)}&q=${encodeURIComponent(search)}&page=${nextPage}&pageSize=20`
      );
      setItems(result.items);
      setSelectedIds([]);
      setHistoryByTranslationId({});
      setOpenHistoryIds([]);
      setPage(result.page);
      setHasMore(result.hasMore);
      setStatus({
        tone: 'success',
        message: result.items.length === 0 ? 'No ai_draft translations found.' : `Loaded ${result.items.length} draft items.`
      });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Failed to load drafts: ${(error as Error).message}`
      });
    } finally {
      setBusy(false);
    }
  }

  async function toggleHistory(translationId: string) {
    if (openHistoryIds.includes(translationId)) {
      setOpenHistoryIds((current) => current.filter((id) => id !== translationId));
      return;
    }

    setBusy(true);
    try {
      const result = await fetchJson<{ ok: true; items: HistoryItem[] }>(
        `/api/internal/translations/review/history?translationId=${encodeURIComponent(translationId)}`
      );
      setHistoryByTranslationId((current) => ({
        ...current,
        [translationId]: result.items
      }));
      setOpenHistoryIds((current) => [...current, translationId]);
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `History load failed: ${(error as Error).message}`
      });
    } finally {
      setBusy(false);
    }
  }

  async function approveTranslation(translationId: string) {
    setBusy(true);
    try {
      await fetchJson<{ ok: true; id: string; status: string }>(
        '/api/internal/translations/review/approve',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({ translationId })
        }
      );

      setItems((current) => current.filter((item) => item.id !== translationId));
      setSelectedIds((current) => current.filter((id) => id !== translationId));
      setStatus({
        tone: 'success',
        message: `Translation ${translationId} approved.`
      });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Approve failed: ${(error as Error).message}`
      });
    } finally {
      setBusy(false);
    }
  }

  async function rejectTranslation(translationId: string) {
    setBusy(true);
    try {
      await fetchJson<{ ok: true; id: string; status: string }>(
        '/api/internal/translations/review/reject',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({ translationId })
        }
      );

      setItems((current) => current.filter((item) => item.id !== translationId));
      setSelectedIds((current) => current.filter((id) => id !== translationId));
      setStatus({
        tone: 'success',
        message: `Translation ${translationId} rejected.`
      });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Reject failed: ${(error as Error).message}`
      });
    } finally {
      setBusy(false);
    }
  }

  async function saveDraftValue(item: ReviewItem) {
    setBusy(true);
    try {
      const updated = await fetchJson<{ ok: true; id: string; value: string }>(
        '/api/internal/translations/review',
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            translationId: item.id,
            value: item.value
          })
        }
      );

      setItems((current) =>
        current.map((entry) => (entry.id === updated.id ? { ...entry, value: updated.value } : entry))
      );
      setStatus({
        tone: 'success',
        message: `Draft ${updated.id} saved.`
      });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Save draft failed: ${(error as Error).message}`
      });
    } finally {
      setBusy(false);
    }
  }

  async function runBatchAction(action: 'approve' | 'reject') {
    if (selectedIds.length === 0) {
      setStatus({
        tone: 'danger',
        message: 'Select at least one draft item for batch action.'
      });
      return;
    }

    setBusy(true);
    try {
      const result = await fetchJson<{ ok: true; action: 'approve' | 'reject'; updatedCount: number }>(
        '/api/internal/translations/review/batch',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            projectId,
            translationIds: selectedIds,
            action
          })
        }
      );

      setItems((current) => current.filter((item) => !selectedIds.includes(item.id)));
      setSelectedIds([]);
      setStatus({
        tone: 'success',
        message: `Batch ${result.action} completed for ${result.updatedCount} items.`
      });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Batch action failed: ${(error as Error).message}`
      });
    } finally {
      setBusy(false);
    }
  }

  function toggleSelection(translationId: string, checked: boolean) {
    setSelectedIds((current) => {
      if (checked) {
        if (current.includes(translationId)) return current;
        return [...current, translationId];
      }
      return current.filter((id) => id !== translationId);
    });
  }

  return (
    <Card className="border-border/70 bg-card/95 shadow-lg backdrop-blur">
      <CardHeader className="border-b border-border/70">
        <CardTitle className="text-xl">Translation Review</CardTitle>
        <CardDescription>Review AI drafts and approve finalized translations.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-2">
            <Label htmlFor="review-language">Target locale</Label>
            <Input
              id="review-language"
              value={language}
              onChange={(event) => setLanguage(event.currentTarget.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="review-search">Search</Label>
            <Input
              id="review-search"
              placeholder="key, namespace, source, draft"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </div>
          <Button type="button" onClick={() => loadDrafts(1)} disabled={busy || language.trim().length === 0}>
            {busy ? 'Loading…' : 'Load AI Drafts'}
          </Button>
        </div>

        <div
          className={cn(
            'text-sm',
            status.tone === 'neutral' && 'text-muted-foreground',
            status.tone === 'success' && 'text-primary',
            status.tone === 'danger' && 'text-destructive'
          )}
          aria-live="polite"
        >
          {status.message}
        </div>

        {hasItems ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setSelectedIds(items.map((item) => item.id))}
              >
                Select All
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || selectedIds.length === 0}
                onClick={() => runBatchAction('approve')}
              >
                Batch Approve
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy || selectedIds.length === 0}
                onClick={() => runBatchAction('reject')}
              >
                Batch Reject
              </Button>
              <span className="text-xs text-muted-foreground">{selectedIds.length} selected</span>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || page <= 1}
                onClick={() => loadDrafts(page - 1)}
              >
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || !hasMore}
                onClick={() => loadDrafts(page + 1)}
              >
                Next
              </Button>
            </div>

            <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id} className="rounded-md border border-border/70 p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.namespace}.${item.key}`}
                    checked={selectedIds.includes(item.id)}
                    onChange={(event) => toggleSelection(item.id, event.currentTarget.checked)}
                  />
                  <span>
                    {item.namespace}.{item.key} [{item.language}]
                  </span>
                </div>
                <div className="mt-1 text-sm">
                  <div>
                    <span className="font-medium">Source:</span> {item.sourceText}
                  </div>
                  <div className="mt-2 grid gap-2">
                    <Label htmlFor={`draft-${item.id}`}>Draft</Label>
                    <Input
                      id={`draft-${item.id}`}
                      value={item.value}
                      onChange={(event) => {
                        const nextValue = event.currentTarget.value;
                        setItems((current) =>
                          current.map((entry) =>
                            entry.id === item.id ? { ...entry, value: nextValue } : entry
                          )
                        );
                      }}
                    />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => saveDraftValue(item)}
                    disabled={busy}
                  >
                    Save Draft
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => approveTranslation(item.id)}
                    disabled={busy}
                  >
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => rejectTranslation(item.id)}
                    disabled={busy}
                  >
                    Reject
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => toggleHistory(item.id)}
                    disabled={busy}
                  >
                    {openHistoryIds.includes(item.id) ? 'Hide History' : 'History'}
                  </Button>
                </div>
                {openHistoryIds.includes(item.id) ? (
                  <div className="mt-3 rounded-md border border-border/70 p-2">
                    <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">History</div>
                    <ul className="space-y-2 text-xs">
                      {(historyByTranslationId[item.id] ?? []).map((entry) => (
                        <li key={entry.id} className="rounded border border-border/50 p-2">
                          <div>
                            <span className="font-medium">{entry.action}</span>{' '}
                            <span className="text-muted-foreground">
                              {new Date(entry.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <pre className="mt-1 overflow-x-auto text-[11px] text-muted-foreground">
                            {JSON.stringify(entry.payload, null, 2)}
                          </pre>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </li>
            ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
