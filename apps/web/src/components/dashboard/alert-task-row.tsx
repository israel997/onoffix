'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { assignerTache, getBureau, type AlerteTache, type Membre } from '@/lib/api';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

const RAISON_LABEL: Record<AlerteTache['raisons'][number], string> = {
  A_RISQUE: 'At risk',
  BLOQUEE: 'Blocked',
  ECHEANCE_PROCHE: 'Due soon',
  ECHEANCE_DEPASSEE: 'Overdue',
  TEMPS_DEPASSE: 'Over time',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatOvershoot(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Compteur du dépassement — continue de progresser tant que le chrono de la tâche tourne réellement. */
function OvershootCounter({ baseMinutes, live }: { baseMinutes: number; live: boolean }) {
  const [extraMs, setExtraMs] = useState(0);
  useEffect(() => {
    if (!live) return;
    const start = Date.now();
    const id = setInterval(() => setExtraMs(Date.now() - start), 1000);
    return () => clearInterval(id);
  }, [live]);
  return <span>{formatOvershoot(baseMinutes + extraMs / 60000)}</span>;
}

export function AlertTaskRow({
  tache,
  currentUserId,
  onReassigned,
}: {
  tache: AlerteTache;
  currentUserId: string;
  onReassigned: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const [reassigning, setReassigning] = useState(false);
  const [bureauMembres, setBureauMembres] = useState<Membre[] | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function openReassign() {
    setReassigning(true);
    if (!bureauMembres && tache.projet.bureau) {
      const bureau = await getBureau(tache.projet.bureau.id);
      setBureauMembres(bureau.membres);
    }
  }

  async function handleReassign(userId: string) {
    if (!userId) return;
    setSubmitting(true);
    try {
      await assignerTache(tache.id, userId);
      toast(t('Reassigned "{titre}"', { titre: tache.titre }));
      setReassigning(false);
      onReassigned();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const canContact = tache.assigneA && tache.assigneA.id !== currentUserId;

  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-foreground">{tache.titre}</p>
          <p className="text-xs text-muted-foreground">
            {tache.projet.bureau ? tache.projet.bureau.nom : t('Personal')}
            {tache.assigneA && ` · ${tache.assigneA.nom}`}
            {tache.dateEcheance && t(' · Due {date}', { date: formatDate(tache.dateEcheance) })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {tache.raisons.map((raison) => (
            <Badge
              key={raison}
              tone={
                raison === 'A_RISQUE' || raison === 'BLOQUEE' || raison === 'TEMPS_DEPASSE'
                  ? 'review'
                  : 'declared'
              }
            >
              {t(RAISON_LABEL[raison])}
            </Badge>
          ))}
        </div>
      </div>

      {tache.blocages.length > 0 && tache.blocages[0].cause && (
        <p className="text-xs text-status-review">{t('Blocked: {cause}', { cause: tache.blocages[0].cause })}</p>
      )}

      {tache.raisons.includes('TEMPS_DEPASSE') &&
        tache.dureeEstimeeMinutes != null &&
        tache.tempsReelMinutesActuel != null && (
          <p className="text-xs font-medium text-status-review">
            {t('Over the estimated time by')}{' '}
            <OvershootCounter
              baseMinutes={tache.tempsReelMinutesActuel - tache.dureeEstimeeMinutes}
              live={tache.sessionActive}
            />{' '}
            {t('and counting.')}
          </p>
        )}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={tache.lien}>
          <Button variant="ghost" size="sm">
            {t('View')}
          </Button>
        </Link>
        {canContact && (
          <a href={`mailto:${tache.assigneA?.email}`}>
            <Button variant="ghost" size="sm">
              {t('Contact')}
            </Button>
          </a>
        )}
        {tache.peutReassigner && !reassigning && (
          <Button variant="ghost" size="sm" onClick={openReassign}>
            {t('Reassign')}
          </Button>
        )}
        {reassigning && (
          <select
            autoFocus
            disabled={submitting || !bureauMembres}
            defaultValue=""
            onChange={(e) => handleReassign(e.target.value)}
            className="h-8 rounded-lg border border-border bg-surface px-2 text-xs"
          >
            <option value="" disabled>
              {bureauMembres ? t('Assign to…') : t('Loading…')}
            </option>
            {bureauMembres?.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.nom}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
