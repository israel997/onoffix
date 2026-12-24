'use client';

import { Loading } from '@/components/ui/loading';

import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  creerBlocage,
  getChronoStatut,
  listBlocages,
  resoudreBlocage,
  retirerBlocage,
  type ChronoStatut,
  type Tache,
  type TacheBlocage,
  type TypeBlocage,
} from '@/lib/api';
import { PRIORITE_TONE, SANTE_LABEL, SANTE_TONE, STATUT_LABEL, STATUT_TONE } from '@/lib/tache-labels';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

function formatDate(iso: string | null) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}min`;
  return `${h}h${m > 0 ? ` ${m}min` : ''}`;
}

const BLOCAGE_TYPES: TypeBlocage[] = ['TACHE', 'PERSONNE', 'DECISION', 'CLIENT', 'RESSOURCE', 'EXTERNE'];

export function TaskDetailModal({
  tache,
  isManager,
  currentUserId,
  focusBlockerForm = false,
  onClose,
  onChange,
}: {
  tache: Tache;
  isManager: boolean;
  currentUserId: string;
  /** Ouvert depuis "Report a problem" — on saute direct au formulaire, pas au reste du détail. */
  focusBlockerForm?: boolean;
  onClose: () => void;
  onChange: () => void;
}) {
  const t = useT();
  const canReportBlocker = isManager || tache.assigneAId === currentUserId;
  const [blocages, setBlocages] = useState<TacheBlocage[] | null>(null);
  const [chrono, setChrono] = useState<ChronoStatut | null>(null);
  const [newCause, setNewCause] = useState('');
  const [newType, setNewType] = useState<TypeBlocage>('TACHE');
  const [causeError, setCauseError] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const causeInputRef = useRef<HTMLInputElement>(null);
  const blockersRef = useRef<HTMLDivElement>(null);

  async function load() {
    const [b, c] = await Promise.all([listBlocages(tache.id), getChronoStatut(tache.id)]);
    setBlocages(b);
    setChrono(c);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tache.id]);

  useEffect(() => {
    if (focusBlockerForm) {
      blockersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      causeInputRef.current?.focus();
    }
  }, [focusBlockerForm]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await load();
      onChange();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    } finally {
      setBusy(false);
    }
  }

  function handleAddBlocker() {
    if (!newCause.trim()) {
      setCauseError(true);
      causeInputRef.current?.focus();
      return;
    }
    setCauseError(false);
    run(() => creerBlocage(tache.id, { type: newType, cause: newCause.trim() })).then(() => setNewCause(''));
  }

  return (
    <Modal onClose={onClose}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">{tache.titre}</h2>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label={t('Close')}>
          ✕
        </button>
      </div>
      {tache.description && <p className="mt-2 text-sm text-muted-foreground">{tache.description}</p>}

      <div className="mt-4 grid grid-cols-2 items-center gap-x-4 gap-y-2 text-sm">
        <span className="text-muted-foreground">{t('Status')}</span>
        <span>
          <Badge tone={STATUT_TONE[tache.statut]}>{t(STATUT_LABEL[tache.statut])}</Badge>
        </span>
        <span className="text-muted-foreground">{t('Health')}</span>
        <span>
          <Badge tone={SANTE_TONE[tache.sante]}>{t(SANTE_LABEL[tache.sante])}</Badge>
        </span>
        <span className="text-muted-foreground">{t('Priority')}</span>
        <span>
          <Badge tone={PRIORITE_TONE[tache.priorite]}>{tache.priorite}</Badge>
        </span>
        <span className="text-muted-foreground">{t('Assigned to')}</span>
        <span className="text-foreground">{tache.assigneA?.nom ?? t('Unassigned')}</span>
        {tache.assigneA && (
          <>
            <span className="text-muted-foreground">{t('Assigned on')}</span>
            <span className="text-foreground">
              {formatDate(tache.dateAssignation ?? tache.createdAt)}
              {tache.assignePar && t(' · by {nom}', { nom: tache.assignePar.nom })}
            </span>
          </>
        )}
        <span className="text-muted-foreground">{t('Created')}</span>
        <span className="text-foreground">{formatDate(tache.createdAt)}</span>
        <span className="text-muted-foreground">{t('Started')}</span>
        <span className="text-foreground">{formatDate(tache.dateDebut)}</span>
        <span className="text-muted-foreground">{t('Declared done')}</span>
        <span className="text-foreground">{formatDate(tache.dateDeclaration)}</span>
        <span className="text-muted-foreground">{t('Validated')}</span>
        <span className="text-foreground">{formatDate(tache.dateValidation)}</span>
        {tache.commentaireValidation && (
          <>
            <span className="text-muted-foreground">{t('Validator note')}</span>
            <span className="text-foreground italic">{t('“{commentaireValidation}”', { commentaireValidation: tache.commentaireValidation })}</span>
          </>
        )}
        <span className="text-muted-foreground">{t('Due')}</span>
        <span className="text-foreground">{formatDate(tache.dateEcheance)}</span>
        {tache.conversation && (
          <>
            <span className="text-muted-foreground">{t('Subject')}</span>
            <span>
              <Badge tone="brand">{tache.conversation.nom}</Badge>
            </span>
          </>
        )}
      </div>

      <div className="mt-4 border-t border-border pt-4">
        <p className="text-sm font-semibold text-foreground">{t('Time tracking')}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {chrono ? formatMinutes(chrono.dureeReelleMinutes) : '-'}{' '}{t('logged')}
          {tache.dureeEstimeeMinutes ? t(' / {minutes} estimated', { minutes: formatMinutes(tache.dureeEstimeeMinutes) }) : ''}
          {chrono?.enCours && t(' · running now')}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('Tracked automatically: it starts when the task is started and stops once marked as done.')}
        </p>
      </div>

      <div ref={blockersRef} className="mt-4 border-t border-border pt-4">
        <p className="text-sm font-semibold text-foreground">{t('Blockers')}</p>
        <div className="mt-2 flex flex-col gap-2">
          {blocages === null ? (
            <Loading className="text-xs" />
          ) : blocages.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('None.')}</p>
          ) : (
            blocages.map((b) => {
              const canRetract = !b.dateFin && (b.signalePar?.id === currentUserId || isManager);
              return (
                <div key={b.id} className="rounded-lg border border-border p-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <Badge tone={b.dateFin ? 'validated' : 'review'}>{b.type}</Badge>
                      {b.cause && <span className="ml-2 text-foreground">{b.cause}</span>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!b.dateFin && isManager && (
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => resoudreBlocage(tache.id, b.id))}>
                          {t('Resolve')}
                        </Button>
                      )}
                      {canRetract && (
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => retirerBlocage(tache.id, b.id))}>
                          {t('Retract')}
                        </Button>
                      )}
                    </div>
                  </div>
                  {b.signalePar && (
                    <p className="mt-1 text-muted-foreground">
                      {t('Reported by {nom} · {date}', { nom: b.signalePar.nom, date: formatDate(b.dateDebut) })}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
        {canReportBlocker && (
          <div className="mt-3 flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as TypeBlocage)}
                className="h-8 rounded-lg border border-border bg-surface px-2 text-xs"
              >
                {BLOCAGE_TYPES.map((tk) => (
                  <option key={tk} value={tk}>
                    {tk}
                  </option>
                ))}
              </select>
              <input
                ref={causeInputRef}
                value={newCause}
                onChange={(e) => {
                  setNewCause(e.target.value);
                  if (causeError) setCauseError(false);
                }}
                placeholder={t('What\'s blocking it? (required)')}
                className={`h-8 flex-1 rounded-lg border bg-surface px-2 text-xs ${causeError ? 'border-status-review' : 'border-border'}`}
              />
              <Button size="sm" disabled={busy} onClick={handleAddBlocker}>
                {t('Add')}
              </Button>
            </div>
            {causeError && <p className="text-xs text-status-review">{t('Explain what\'s blocking it before reporting.')}</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
