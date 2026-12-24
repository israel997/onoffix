'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChartIcon, LockIcon } from '@/components/icons/office-icons';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { ListSkeleton } from '@/components/ui/skeleton';
import { createRapport, listRapports, type RapportSummary, type TypeRapport } from '@/lib/api';
import { getCached, setCached } from '@/lib/page-cache';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

const REPORTING_LIST_CACHE_KEY = 'reporting-list';

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
}

function NewReportModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const t = useT();
  const [nom, setNom] = useState('');
  const [type, setType] = useState<TypeRapport>('GENERAL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function handleCreate() {
    if (!nom.trim()) {
      setError(t('Name is required.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const rapport = await createRapport(nom.trim(), type);
      toast(t('Report created'));
      onCreated(rapport.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2 className="text-lg font-bold text-foreground">{t('New report')}</h2>
      <div className="mt-4 flex flex-col gap-3">
        <Label>
          {t('Name')}
          <Input value={nom} onChange={(e) => setNom(e.target.value)} placeholder={t('e.g. Marketing — Week 37')} />
        </Label>
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">{t('Type')}</p>
          <div className="flex gap-2">
            {(['GENERAL', 'WEEKLY'] as const).map((tk) => (
              <button
                key={tk}
                type="button"
                onClick={() => setType(tk)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                  type === tk
                    ? 'border-brand-blue bg-brand-blue-light text-brand-blue-dark'
                    : 'border-border bg-surface text-muted-foreground hover:border-brand-blue/50'
                }`}
              >
                {tk === 'GENERAL' ? t('General') : t('Weekly')}
              </button>
            ))}
          </div>
        </div>
        {error && <p className="text-xs text-status-review">{error}</p>}
        <div className="mt-1 flex gap-2">
          <Button size="sm" disabled={busy} onClick={handleCreate}>
            {busy ? t('Creating…') : t('Create')}
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={onClose}>
            {t('Cancel')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

type TypeFilter = 'ALL' | TypeRapport;

export default function ReportingPage() {
  const t = useT();
  const router = useRouter();
  const [reports, setReports] = useState<RapportSummary[] | null>(getCached<RapportSummary[]>(REPORTING_LIST_CACHE_KEY) ?? null);
  const [showNew, setShowNew] = useState(false);
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterCreatorId, setFilterCreatorId] = useState('');
  const [filterType, setFilterType] = useState<TypeFilter>('ALL');

  async function load() {
    const data = await listRapports(false);
    setReports(data);
    setCached(REPORTING_LIST_CACHE_KEY, data);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const creators = Array.from(new Map((reports ?? []).map((r) => [r.createur.id, r.createur])).values());

  const filtered = (reports ?? []).filter((r) => {
    if (filterType !== 'ALL' && r.type !== filterType) return false;
    if (filterCreatorId && r.createur.id !== filterCreatorId) return false;
    const created = r.createdAt.slice(0, 10);
    if (filterFrom && created < filterFrom) return false;
    if (filterTo && created > filterTo) return false;
    return true;
  });

  return (
    <div className="relative flex flex-col gap-6 overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[420px] w-[420px] rounded-full bg-brand-blue/15 blur-3xl"
      />
      <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Reporting') }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-foreground">
            <ChartIcon className="h-6 w-6 text-brand-blue" />
            {t('Reporting')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('Project reports, shared across the organisation.')}</p>
        </div>
        <Button onClick={() => setShowNew(true)}>{t('New report')}</Button>
      </div>

      {reports && reports.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('From')}
              <input
                type="date"
                value={filterFrom}
                max={filterTo || undefined}
                onChange={(e) => setFilterFrom(e.target.value)}
                className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('To')}
              <input
                type="date"
                value={filterTo}
                min={filterFrom || undefined}
                onChange={(e) => setFilterTo(e.target.value)}
                className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('Person')}
              <select
                value={filterCreatorId}
                onChange={(e) => setFilterCreatorId(e.target.value)}
                className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
              >
                <option value="">{t('Anyone')}</option>
                {creators.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
              {t('Type')}
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as TypeFilter)}
                className="h-9 rounded-lg border border-border bg-surface px-2 text-sm"
              >
                <option value="ALL">{t('All')}</option>
                <option value="GENERAL">{t('General')}</option>
                <option value="WEEKLY">{t('Weekly')}</option>
              </select>
            </label>
            {(filterFrom || filterTo || filterCreatorId || filterType !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setFilterFrom('');
                  setFilterTo('');
                  setFilterCreatorId('');
                  setFilterType('ALL');
                }}
                className="h-9 text-xs font-medium text-brand-blue hover:underline"
              >
                {t('Clear filters')}
              </button>
            )}
          </div>
        </Card>
      )}

      <Card>
        <CardTitle>{t('Reports')}</CardTitle>
        {reports === null ? (
          <div className="mt-3">
            <ListSkeleton rows={4} />
          </div>
        ) : reports.length === 0 ? (
          <div className="mt-3">
            <EmptyState>{t('No report yet.')}</EmptyState>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-3">
            <EmptyState>{t('No report matches these filters.')}</EmptyState>
          </div>
        ) : (
          <div className="mt-3 flex flex-col divide-y divide-border">
            {filtered.map((r) => (
              <button
                key={r.id}
                onClick={() => router.push(`/reporting/${r.id}`)}
                className="flex items-center justify-between gap-3 py-3 text-left hover:bg-surface-muted"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {r.estPrive && <LockIcon className="h-4 w-4 shrink-0 text-muted-foreground" />}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{r.nom}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.createur.nom} · {formatDate(r.createdAt)}
                    </p>
                  </div>
                </div>
                <Badge tone={r.type === 'WEEKLY' ? 'brand' : 'neutral'}>
                  {r.type === 'WEEKLY' ? t('Weekly') : t('General')}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </Card>

      {showNew && (
        <NewReportModal
          onClose={() => setShowNew(false)}
          onCreated={(id) => router.push(`/reporting/${id}`)}
        />
      )}
    </div>
  );
}
