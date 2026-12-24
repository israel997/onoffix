'use client';

import { PageSkeleton } from '@/components/ui/skeleton';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { OrganizerTab } from '@/components/my-space/organizer-tab';
import { TasksTab } from '@/components/my-space/tasks-tab';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

type Tab = 'organizer' | 'tasks';

const TABS: { key: Tab; label: string; description: string }[] = [
  { key: 'organizer', label: 'BrainDumper', description: 'Your private brain dump.' },
  { key: 'tasks', label: 'Tasks', description: 'Tasks from your personal BrainDumper.' },
];

function MySpaceContent() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const tab: Tab = params.get('tab') === 'tasks' ? 'tasks' : 'organizer';

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Personal') }]} />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('Personal')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t(TABS.find((tk) => tk.key === tab)?.description ?? '')}</p>
      </div>

      <div className="flex gap-1 border-b border-border">
        {TABS.map((tk) => (
          <button
            key={tk.key}
            onClick={() => router.replace(`/personal?tab=${tk.key}`)}
            className={cn(
              'shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              tab === tk.key
                ? 'border-brand-blue text-brand-blue'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(tk.label)}
          </button>
        ))}
      </div>

      {tab === 'organizer' ? <OrganizerTab /> : <TasksTab scope="personal" />}
    </div>
  );
}

export default function MySpacePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MySpaceContent />
    </Suspense>
  );
}
