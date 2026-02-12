import { Suspense } from 'react';

import { GithubSettingsPanel } from '@/components/github/github-settings-panel';

export default function AppHomePage() {
  return (
    <Suspense fallback={<main className="page-shell">Loading GitHub settings...</main>}>
      <GithubSettingsPanel />
    </Suspense>
  );
}
