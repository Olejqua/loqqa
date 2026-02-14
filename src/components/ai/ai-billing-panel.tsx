'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

type BillingMode = 'managed' | 'byok';
type ProviderName = 'google' | 'openai' | 'anthropic';

type ProviderState = {
  provider: ProviderName;
  configured: boolean;
  keyLastFour: string | null;
};

type StatusTone = 'neutral' | 'success' | 'danger';

type StatusState = {
  tone: StatusTone;
  message: string;
};

async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const payload = await response.json();

  if (!response.ok || payload?.ok === false) {
    const reason = payload?.error ? String(payload.error) : `request_failed_${response.status}`;
    throw new Error(reason);
  }

  return payload as T;
}

export function AiBillingPanel() {
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId') ?? 'project-1';

  const [billingMode, setBillingMode] = useState<BillingMode>('managed');
  const [providers, setProviders] = useState<ProviderState[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<ProviderName>('google');
  const [apiKey, setApiKey] = useState('');
  const [status, setStatus] = useState<StatusState>({ tone: 'neutral', message: 'Ready' });
  const [busyAction, setBusyAction] = useState<'load' | 'saveMode' | 'saveKey' | 'deleteKey' | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const isBusy = busyAction !== null;
  const writeActionsDisabled = isBusy || permissionDenied;

  const providerRows = useMemo(() => {
    if (providers.length > 0) {
      return providers;
    }

    return [
      { provider: 'google', configured: false, keyLastFour: null },
      { provider: 'openai', configured: false, keyLastFour: null },
      { provider: 'anthropic', configured: false, keyLastFour: null }
    ] satisfies ProviderState[];
  }, [providers]);

  useEffect(() => {
    setApiKey('');
  }, [selectedProvider]);

  async function loadSettings() {
    setBusyAction('load');
    try {
      const result = await fetchJson<{
        ok: true;
        projectId: string;
        billingMode: BillingMode;
        providers: ProviderState[];
      }>(`/api/internal/ai/provider-keys?projectId=${encodeURIComponent(projectId)}`);

      setBillingMode(result.billingMode);
      setProviders(result.providers);
      setPermissionDenied(false);
      setStatus({ tone: 'success', message: 'AI settings loaded.' });
    } catch (error) {
      if ((error as Error).message === 'forbidden') {
        setPermissionDenied(true);
        setStatus({
          tone: 'danger',
          message: 'Access denied: owner role required to manage billing and provider keys.'
        });
      } else {
        setStatus({ tone: 'danger', message: `Load failed: ${(error as Error).message}.` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function saveBillingMode() {
    setBusyAction('saveMode');
    try {
      const result = await fetchJson<{ ok: true; projectId: string; billingMode: BillingMode }>(
        '/api/internal/ai/billing-mode',
        {
          method: 'PATCH',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            projectId,
            billingMode
          })
        }
      );
      setBillingMode(result.billingMode);
      setStatus({ tone: 'success', message: `Billing mode updated: ${result.billingMode}.` });
    } catch (error) {
      if ((error as Error).message === 'forbidden') {
        setPermissionDenied(true);
        setStatus({
          tone: 'danger',
          message: 'Access denied: owner role required to manage billing and provider keys.'
        });
      } else {
        setStatus({ tone: 'danger', message: `Billing mode save failed: ${(error as Error).message}.` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function saveProviderKey() {
    if (apiKey.trim().length === 0) {
      setStatus({ tone: 'danger', message: 'API key is required.' });
      return;
    }

    setBusyAction('saveKey');
    try {
      const result = await fetchJson<{ ok: true; provider: ProviderName; keyLastFour: string }>(
        '/api/internal/ai/provider-keys',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            projectId,
            provider: selectedProvider,
            apiKey: apiKey.trim()
          })
        }
      );

      setProviders((prev) => {
        const next = prev.length > 0 ? [...prev] : providerRows;
        const idx = next.findIndex((item) => item.provider === result.provider);
        const updated: ProviderState = {
          provider: result.provider,
          configured: true,
          keyLastFour: result.keyLastFour
        };
        if (idx === -1) {
          next.push(updated);
          return next;
        }
        next[idx] = updated;
        return next;
      });
      setApiKey('');
      setStatus({ tone: 'success', message: `${result.provider} BYOK saved.` });
    } catch (error) {
      if ((error as Error).message === 'forbidden') {
        setPermissionDenied(true);
        setStatus({
          tone: 'danger',
          message: 'Access denied: owner role required to manage billing and provider keys.'
        });
      } else {
        setStatus({ tone: 'danger', message: `BYOK save failed: ${(error as Error).message}.` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function deleteProviderKey() {
    setBusyAction('deleteKey');
    try {
      const result = await fetchJson<{ ok: true; deleted: boolean }>('/api/internal/ai/provider-keys', {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          projectId,
          provider: selectedProvider
        })
      });

      setProviders((prev) =>
        prev.map((item) =>
          item.provider === selectedProvider ? { ...item, configured: false, keyLastFour: null } : item
        )
      );
      setStatus({
        tone: 'success',
        message: result.deleted ? `${selectedProvider} BYOK removed.` : `${selectedProvider} BYOK was not set.`
      });
    } catch (error) {
      if ((error as Error).message === 'forbidden') {
        setPermissionDenied(true);
        setStatus({
          tone: 'danger',
          message: 'Access denied: owner role required to manage billing and provider keys.'
        });
      } else {
        setStatus({ tone: 'danger', message: `BYOK remove failed: ${(error as Error).message}.` });
      }
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section>
      <Card className="border-border/70 bg-card/95 shadow-lg backdrop-blur">
        <CardHeader className="border-b border-border/70">
          <h2 className="text-muted-foreground text-xs font-semibold tracking-[0.12em] uppercase">AI Billing</h2>
          <CardTitle className="text-balance text-2xl">AI Billing and BYOK</CardTitle>
          <CardDescription className="text-pretty">
            Configure project billing mode and manage BYOK provider credentials.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="billing-mode">Billing mode</Label>
              <Select
                value={billingMode}
                onValueChange={(value) => setBillingMode(value as BillingMode)}
                disabled={writeActionsDisabled}
              >
                <SelectTrigger id="billing-mode" aria-label="Billing mode" disabled={writeActionsDisabled}>
                  <SelectValue placeholder="Select billing mode" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="managed">managed</SelectItem>
                  <SelectItem value="byok">byok</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="provider-select">Provider</Label>
              <Select
                value={selectedProvider}
                onValueChange={(value) => setSelectedProvider(value as ProviderName)}
                disabled={writeActionsDisabled}
              >
                <SelectTrigger id="provider-select" aria-label="Provider" disabled={writeActionsDisabled}>
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="google">google</SelectItem>
                  <SelectItem value="openai">openai</SelectItem>
                  <SelectItem value="anthropic">anthropic</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="provider-key">Provider API key</Label>
              <Input
                id="provider-key"
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.currentTarget.value)}
                placeholder="Paste provider key"
                autoComplete="off"
                disabled={writeActionsDisabled}
              />
            </div>

            <ul className="grid gap-1 text-sm">
              {providerRows.map((item) => (
                <li key={item.provider}>
                  {item.provider}: {item.configured ? `configured (••••${item.keyLastFour ?? ''})` : 'not configured'}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>

        <div className="flex flex-wrap gap-2 px-6 pb-4">
          <Button type="button" variant="outline" onClick={loadSettings} disabled={isBusy}>
            Load AI Settings
          </Button>
          <Button type="button" onClick={saveBillingMode} disabled={writeActionsDisabled}>
            Save Billing Mode
          </Button>
          <Button type="button" variant="secondary" onClick={saveProviderKey} disabled={writeActionsDisabled}>
            Save Provider Key
          </Button>
          <Button type="button" variant="destructive" onClick={deleteProviderKey} disabled={writeActionsDisabled}>
            Remove Provider Key
          </Button>
        </div>

        <div className="px-6 pb-6">
          <p
            className={cn(
              'rounded-md border px-3 py-2 text-sm',
              status.tone === 'danger' && 'border-destructive/40 text-destructive',
              status.tone === 'success' && 'border-emerald-500/40 text-emerald-700',
              status.tone === 'neutral' && 'border-border/70 text-muted-foreground'
            )}
          >
            {status.message}
          </p>
        </div>
      </Card>
    </section>
  );
}
