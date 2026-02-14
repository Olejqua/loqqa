'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

type RepoOption = {
  id: number;
  owner: string;
  name: string;
  defaultBranch: string;
};

type SettingsPayload = {
  projectId: string;
  githubInstallationId: string | null;
  repoId: string;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  localePathPattern: string;
};

type StatusTone = 'neutral' | 'success' | 'danger';

type StatusState = {
  tone: StatusTone;
  message: string;
};

type AiProviderOption = 'google' | 'openai' | 'anthropic';

const AI_MODELS_BY_PROVIDER: Record<AiProviderOption, string[]> = {
  google: ['gemini-2.0-flash-lite', 'gemini-2.0-flash'],
  openai: ['gpt-4.1-mini', 'gpt-4.1'],
  anthropic: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest']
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

function getRepoLabel(repo: RepoOption): string {
  return `${repo.owner}/${repo.name} (${repo.defaultBranch})`;
}

export function GithubSettingsPanel() {
  const searchParams = useSearchParams();
  const searchParamsValue = searchParams.toString();
  const pathname = usePathname();
  const router = useRouter();

  const [projectId, setProjectId] = useState(searchParams.get('projectId') ?? 'project-1');
  const [repoOptions, setRepoOptions] = useState<RepoOption[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState('');
  const [defaultBranch, setDefaultBranch] = useState('main');
  const [localePathPattern, setLocalePathPattern] = useState('messages/**/*.json');
  const [installUrl, setInstallUrl] = useState<string | null>(null);
  const [installationLinked, setInstallationLinked] = useState(false);
  const [status, setStatus] = useState<StatusState>({ tone: 'neutral', message: 'Ready' });
  const [aiProvider, setAiProvider] = useState<AiProviderOption>('google');
  const [aiModel, setAiModel] = useState<string>(AI_MODELS_BY_PROVIDER.google[0]);
  const [sourceLocale, setSourceLocale] = useState('en');
  const [targetLocale, setTargetLocale] = useState('fr');
  const [busyAction, setBusyAction] = useState<
    'loadSettings' | 'installUrl' | 'loadRepositories' | 'save' | 'runAi' | null
  >(null);
  const isBusy = busyAction !== null;
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    JSON.stringify({
      projectId: 'project-1',
      selectedRepoId: '',
      defaultBranch: 'main',
      localePathPattern: 'messages/**/*.json'
    })
  );

  useEffect(() => {
    const nextProjectId = new URLSearchParams(searchParamsValue).get('projectId') ?? 'project-1';
    if (nextProjectId !== projectId) {
      setProjectId(nextProjectId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsValue]);

  useEffect(() => {
    const params = new URLSearchParams(searchParamsValue);
    if (projectId.trim().length > 0) {
      params.set('projectId', projectId.trim());
    } else {
      params.delete('projectId');
    }

    const nextQuery = params.toString();
    const currentQuery = searchParamsValue;
    if (currentQuery === nextQuery) {
      return;
    }

    const nextUrl = nextQuery.length > 0 ? `${pathname}?${nextQuery}` : pathname;
    router.replace(nextUrl, { scroll: false });
  }, [pathname, projectId, router, searchParamsValue]);

  const selectedRepo = useMemo(
    () => repoOptions.find((repo) => String(repo.id) === selectedRepoId) ?? null,
    [repoOptions, selectedRepoId]
  );
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        projectId,
        selectedRepoId,
        defaultBranch,
        localePathPattern
      }),
    [projectId, selectedRepoId, defaultBranch, localePathPattern]
  );
  const isDirty = installationLinked && currentSnapshot !== savedSnapshot;

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  async function loadCurrentSettings() {
    setBusyAction('loadSettings');
    try {
      const result = await fetchJson<{ ok: true; settings: SettingsPayload | null }>(
        `/api/internal/github/settings?projectId=${encodeURIComponent(projectId)}`
      );

      if (!result.settings) {
        setInstallationLinked(false);
        setSelectedRepoId('');
        setStatus({
          tone: 'neutral',
          message: 'Settings not found for this project yet. Generate install URL first.'
        });
        return;
      }

      const settings = result.settings;
      setInstallationLinked(Boolean(settings.githubInstallationId));
      setSelectedRepoId(settings.repoId);
      setDefaultBranch(settings.defaultBranch);
      setLocalePathPattern(settings.localePathPattern);
      setSavedSnapshot(
        JSON.stringify({
          projectId: settings.projectId,
          selectedRepoId: settings.repoId,
          defaultBranch: settings.defaultBranch,
          localePathPattern: settings.localePathPattern
        })
      );
      setStatus({ tone: 'success', message: 'Current settings loaded.' });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Failed to load settings: ${(error as Error).message}. Check project ID and retry.`
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function loadInstallUrl() {
    setBusyAction('installUrl');
    try {
      const result = await fetchJson<{ ok: true; installUrl: string }>(
        `/api/internal/github/install-url?projectId=${encodeURIComponent(projectId)}`
      );
      setInstallUrl(result.installUrl);
      setStatus({ tone: 'success', message: 'Install URL generated. Open it to connect GitHub App.' });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Install URL error: ${(error as Error).message}. Verify project ID and try again.`
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function loadRepositories() {
    setBusyAction('loadRepositories');
    try {
      const result = await fetchJson<{ ok: true; repositories: RepoOption[] }>(
        `/api/internal/github/repositories?projectId=${encodeURIComponent(projectId)}`
      );
      setRepoOptions(result.repositories);
      setInstallationLinked(true);
      if (result.repositories.length > 0 && !selectedRepoId) {
        setSelectedRepoId(String(result.repositories[0].id));
        setDefaultBranch(result.repositories[0].defaultBranch);
      }
      setStatus({ tone: 'success', message: 'Repositories loaded from linked installation.' });
    } catch (error) {
      setInstallationLinked(false);
      setStatus({
        tone: 'danger',
        message: `Repositories error: ${(error as Error).message}. Complete GitHub App install first.`
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function saveSettings() {
    if (!selectedRepo) {
      setStatus({ tone: 'danger', message: 'Select a repository before saving.' });
      return;
    }

    setBusyAction('save');
    try {
      await fetchJson<{ ok: true; projectId: string }>('/api/internal/github/settings', {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          projectId,
          repoId: selectedRepo.id,
          repoOwner: selectedRepo.owner,
          repoName: selectedRepo.name,
          defaultBranch,
          localePathPattern
        })
      });

      setSavedSnapshot(currentSnapshot);
      setStatus({ tone: 'success', message: 'GitHub settings saved.' });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `Save failed: ${(error as Error).message}. Refresh repositories and retry.`
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function runAiTranslation() {
    if (projectId.trim().length === 0) {
      setStatus({ tone: 'danger', message: 'Project ID is required before running AI translation.' });
      return;
    }

    setBusyAction('runAi');
    try {
      const createResult = await fetchJson<{ ok: true; jobId: string; status: string }>('/api/internal/ai/jobs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          projectId: projectId.trim(),
          provider: aiProvider,
          model: aiModel,
          sourceLocale: sourceLocale.trim(),
          targetLocales: [targetLocale.trim()]
        })
      });

      const runResult = await fetchJson<{
        ok: true;
        jobId: string;
        status: string;
        totalInputTokens: number;
        totalOutputTokens: number;
      }>('/api/internal/ai/jobs/run', {
        method: 'POST',
        headers: {
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          jobId: createResult.jobId
        })
      });

      const totalTokens = runResult.totalInputTokens + runResult.totalOutputTokens;
      setStatus({
        tone: 'success',
        message: `AI translation completed. Job ${runResult.jobId} (${totalTokens} tokens).`
      });
    } catch (error) {
      setStatus({
        tone: 'danger',
        message: `AI translation failed: ${(error as Error).message}.`
      });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <section>
      <Card className="border-border/70 bg-card/95 shadow-lg backdrop-blur">
        <CardHeader className="border-b border-border/70">
          <h1 className="text-muted-foreground text-xs font-semibold tracking-[0.12em] uppercase">
            GitHub Setup
          </h1>
          <CardTitle className="text-balance text-2xl">GitHub Integration Setup</CardTitle>
          <CardDescription className="text-pretty">
            Connect GitHub App, select repository, and save locale import settings.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="project-id">Project ID</Label>
              <Input
                id="project-id"
                name="projectId"
                autoComplete="off"
                value={projectId}
                onChange={(event) => setProjectId(event.currentTarget.value)}
                placeholder="project-uuid-or-slug…"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" type="button" onClick={loadCurrentSettings} disabled={isBusy}>
                {busyAction === 'loadSettings' ? 'Loading…' : 'Load Current Settings'}
              </Button>
              <Button variant="outline" type="button" onClick={loadInstallUrl} disabled={isBusy}>
                {busyAction === 'installUrl' ? 'Generating…' : 'Generate Install URL'}
              </Button>
              <Button variant="outline" type="button" onClick={loadRepositories} disabled={isBusy}>
                {busyAction === 'loadRepositories' ? 'Loading…' : 'Load Repositories'}
              </Button>
            </div>

            {installUrl ? (
              <a
                href={installUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-9 items-center rounded-md border border-dashed border-primary/40 px-3 text-sm font-medium text-primary transition hover:bg-accent"
              >
                Open GitHub App Installation
              </a>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="repo-select">Repository</Label>
              <Select
                value={selectedRepoId}
                onValueChange={(value) => {
                  setSelectedRepoId(value);
                  const repo = repoOptions.find((option) => String(option.id) === value);
                  if (repo) {
                    setDefaultBranch(repo.defaultBranch);
                  }
                }}
                disabled={!installationLinked || repoOptions.length === 0}
              >
                <SelectTrigger id="repo-select" aria-label="Repository" className="w-full">
                  <SelectValue placeholder="Select repository" />
                </SelectTrigger>
                <SelectContent>
                  {repoOptions.length === 0 ? (
                    <SelectItem value="__none" disabled>
                      No repositories available
                    </SelectItem>
                  ) : null}
                {repoOptions.map((repo) => (
                    <SelectItem key={repo.id} value={String(repo.id)}>
                    {getRepoLabel(repo)}
                    </SelectItem>
                ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="default-branch">Default branch</Label>
                <Input
                  id="default-branch"
                  name="defaultBranch"
                  autoComplete="off"
                  value={defaultBranch}
                  onChange={(event) => setDefaultBranch(event.currentTarget.value)}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="locale-pattern">Locale path pattern</Label>
                <Input
                  id="locale-pattern"
                  name="localePathPattern"
                  autoComplete="off"
                  value={localePathPattern}
                  onChange={(event) => setLocalePathPattern(event.currentTarget.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 rounded-md border border-border/70 p-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <h2 className="text-sm font-semibold tracking-wide uppercase text-muted-foreground">
                  AI Run Configuration
                </h2>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="ai-provider-select">AI provider</Label>
                <Select
                  value={aiProvider}
                  onValueChange={(value) => {
                    const provider = value as AiProviderOption;
                    setAiProvider(provider);
                    setAiModel(AI_MODELS_BY_PROVIDER[provider][0]);
                  }}
                >
                  <SelectTrigger id="ai-provider-select" aria-label="AI Provider" className="w-full">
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
                <Label htmlFor="ai-model-select">AI model</Label>
                <Select value={aiModel} onValueChange={setAiModel}>
                  <SelectTrigger id="ai-model-select" aria-label="AI Model" className="w-full">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    {AI_MODELS_BY_PROVIDER[aiProvider].map((model) => (
                      <SelectItem key={model} value={model}>
                        {model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="source-locale">Source locale</Label>
                <Input
                  id="source-locale"
                  name="sourceLocale"
                  autoComplete="off"
                  value={sourceLocale}
                  onChange={(event) => setSourceLocale(event.currentTarget.value)}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="target-locale">Target locale</Label>
                <Input
                  id="target-locale"
                  name="targetLocale"
                  autoComplete="off"
                  value={targetLocale}
                  onChange={(event) => setTargetLocale(event.currentTarget.value)}
                />
              </div>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col items-start gap-3 border-t border-border/70 sm:flex-row sm:items-center sm:justify-between">
          <div
            className={cn(
              'text-sm',
              status.tone === 'danger' && 'text-destructive',
              status.tone === 'success' && 'text-primary',
              status.tone === 'neutral' && 'text-muted-foreground'
            )}
            data-tone={status.tone}
            aria-live="polite"
          >
            {status.message}
            {isDirty ? ' Unsaved changes.' : ''}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={runAiTranslation} disabled={isBusy || !projectId.trim()}>
              {busyAction === 'runAi' ? 'Running…' : 'Run AI Translation'}
            </Button>
            <Button type="button" onClick={saveSettings} disabled={isBusy || !installationLinked}>
              {busyAction === 'save' ? 'Saving…' : 'Save GitHub Settings'}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </section>
  );
}
