import { Suspense } from 'react';

import { GithubSettingsPanel } from '@/components/github/github-settings-panel';

export default function AppHomePage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-5xl px-4 py-12">Loading GitHub settings...</main>}>
      <GithubSettingsPanel />
    </Suspense>
  );
}
