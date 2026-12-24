'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlarmIcon } from '@/components/icons/office-icons';
import { ValidationsToday } from '@/components/rituel/validations-today';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ListSkeleton } from '@/components/ui/skeleton';
import { getBureauxAValider, type BureauAValider } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useT } from '@/lib/i18n';

const VALIDATIONS_CACHE_KEY = 'validations-a-valider';

export default function ValidationsPage() {
  const t = useT();
  const { user } = useAuth();
  const isManager = user?.roleGlobal === 'ADMIN' || user?.roleGlobal === 'MANAGER';
  const [bureaux, setBureaux] = useState<BureauAValider[] | null>(
    getCached<BureauAValider[]>(VALIDATIONS_CACHE_KEY) ?? null,
  );

  useEffect(() => {
    if (isManager) {
      getBureauxAValider().then((data) => {
        setBureaux(data);
        setCached(VALIDATIONS_CACHE_KEY, data);
      });
    }
  }, [isManager]);

  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Validations') }]} />
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-foreground">
          <AlarmIcon className="h-6 w-6 text-brand-blue" />
          {t('Validations')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('Review what got done across your spaces today.')}
        </p>
      </div>

      {isManager && (
        <Card>
          <CardTitle>{t('Your teams\' Check-In')}</CardTitle>
          <CardDescription>
            {t('Spaces with a task in progress or waiting for your validation — quiet spaces aren\'t shown.')}
          </CardDescription>
          {bureaux === null ? (
            <div className="mt-3">
              <ListSkeleton rows={2} />
            </div>
          ) : bureaux.length === 0 ? (
            <div className="mt-3">
              <EmptyState>{t('Nothing in progress or waiting for validation right now.')}</EmptyState>
            </div>
          ) : (
            <div className="mt-3 flex flex-col divide-y divide-border">
              {bureaux.map((b) => (
                <Link
                  key={b.id}
                  href={`/spaces/${b.id}/check-in`}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm text-foreground hover:text-brand-blue"
                >
                  <span className="min-w-0 truncate">{b.nom}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {b.enCours > 0 && <Badge tone="brand">{t('{enCours} in progress', { enCours: b.enCours })}</Badge>}
                    {b.aValider > 0 && <Badge tone="declared">{t('{aValider} to validate', { aValider: b.aValider })}</Badge>}
                    <span className="text-xs text-muted-foreground">{t('View →')}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}

      <div>
        <h2 className="text-lg font-bold text-foreground">{t('Validated today')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('Who got a task done today, across your spaces.')}</p>
      </div>
      <ValidationsToday />
    </div>
  );
}
