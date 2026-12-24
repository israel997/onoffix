'use client';

import { Loading } from '@/components/ui/loading';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Chat } from '@/components/chat/chat';
import { Button } from '@/components/ui/button';
import {
  createOrganizerSubject,
  deleteOrganizerSubject,
  listOrganizerMessages,
  listOrganizerSubjects,
  renameOrganizerSubject,
  retryOrganizerProcessing,
  sendOrganizerFile,
  type CouleurBureau,
  type Subject,
} from '@/lib/api';
import { BUREAU_COLORS } from '@/lib/bureau-colors';
import { useConfirm } from '@/lib/confirm-context';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

/** Le dernier événement pour ce Subject est-il un échec (pas encore résolu par un succès depuis) ? */
function hasFailedProcessing(subject: Subject) {
  if (!subject.dernierEchecTraitement) return false;
  if (!subject.derniereGenerationTaches) return true;
  return new Date(subject.dernierEchecTraitement) > new Date(subject.derniereGenerationTaches);
}

export function SubjectsChat({
  projetId,
  canManage,
  tasksHref,
  mentionableUsers,
  couleur,
  onSubjectsChanged,
}: {
  projetId: string;
  canManage: boolean;
  tasksHref?: string;
  mentionableUsers?: { id: string; nom: string }[];
  couleur?: CouleurBureau;
  /** Prévient le parent qu'un Subject a été créé/renommé/supprimé (ex. pour rafraîchir
   * un formulaire "Add task manually" qui a sa propre copie de la liste des Subjects). */
  onSubjectsChanged?: () => void;
}) {
  const t = useT();
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const toast = useToast();
  const confirmDialog = useConfirm();

  async function load(keepActive = true) {
    const list = await listOrganizerSubjects(projetId);
    setSubjects(list);
    setActiveId((prev) =>
      keepActive && prev && list.some((s) => s.id === prev) ? prev : (list[0]?.id ?? null),
    );
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(false);
    // Le traitement IA se termine en tâche de fond (parfois après plusieurs relances
    // en cas de panne) — sans ça, "Not processed yet" resterait affiché jusqu'à un
    // rechargement manuel même une fois le traitement effectivement terminé.
    const interval = setInterval(() => load(), 20_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projetId]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const nom = newName.trim();
    if (!nom) return;
    setCreating(true);
    try {
      const subject = await createOrganizerSubject(projetId, nom);
      setNewName('');
      await load();
      setActiveId(subject.id);
      onSubjectsChanged?.();
      toast(t('Subject "{nom}" created', { nom }));
    } finally {
      setCreating(false);
    }
  }

  async function handleRename(subject: Subject) {
    const nom = window.prompt('Rename subject', subject.nom)?.trim();
    if (!nom || nom === subject.nom) return;
    await renameOrganizerSubject(projetId, subject.id, nom);
    await load();
    onSubjectsChanged?.();
    toast(t('Subject renamed'));
  }

  async function handleDelete(subject: Subject) {
    const ok = await confirmDialog({
      title: t('Delete subject "{nom}"?', { nom: subject.nom }),
      description: t('Its messages will be lost.'),
      confirmLabel: t('Delete'),
      danger: true,
    });
    if (!ok) return;
    await deleteOrganizerSubject(projetId, subject.id);
    await load(false);
    onSubjectsChanged?.();
    toast(t('Subject deleted'));
  }

  async function handleRetry(subject: Subject) {
    setRetrying(true);
    try {
      await retryOrganizerProcessing(projetId, subject.id);
      toast(t('Retrying task generation…'));
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    } finally {
      setRetrying(false);
    }
  }

  function focusManualTaskForm() {
    document.getElementById('manual-task-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    document.getElementById('manual-task-title')?.focus();
  }

  const active = subjects?.find((s) => s.id === activeId) ?? null;
  const filteredSubjects = subjects?.filter((s) =>
    s.nom.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="flex flex-col gap-3">
      {subjects && subjects.length > 6 && (
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('Search subjects…')}
          className="h-8 w-full max-w-xs rounded-md border border-border bg-surface px-2 text-xs outline-none focus:border-brand-blue"
        />
      )}
      <div className="flex max-h-36 flex-wrap items-start gap-2 overflow-y-auto">
        {filteredSubjects?.map((s) => (
          <div key={s.id} className="group flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant={s.id === activeId ? 'primary' : 'secondary'}
              className={s.id === activeId ? undefined : 'hover:!border-indigo-600 hover:!text-indigo-600'}
              onClick={() => setActiveId(s.id)}
            >
              {s.nom}
            </Button>
            {canManage && (
              <span className="hidden items-center gap-1 group-hover:flex">
                <button
                  type="button"
                  aria-label={`Rename ${s.nom}`}
                  className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => handleRename(s)}
                >
                  ✎
                </button>
                {(subjects?.length ?? 0) > 1 && (
                  <button
                    type="button"
                    aria-label={`Delete ${s.nom}`}
                    className="text-xs text-muted-foreground hover:text-status-review"
                    onClick={() => handleDelete(s)}
                  >
                    ✕
                  </button>
                )}
              </span>
            )}
          </div>
        ))}
        {filteredSubjects?.length === 0 && (
          <p className="py-1 text-xs text-muted-foreground">{t('No subject matches "{search}".', { search })}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canManage && (
          <form onSubmit={handleCreate} className="flex items-center gap-1">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('New subject…')}
              className="h-8 w-32 rounded-md border border-border bg-surface px-2 text-xs outline-none focus:border-brand-blue"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={creating || !newName.trim()}>
              +
            </Button>
          </form>
        )}
        {tasksHref && active && (
          <Link
            href={`${tasksHref}#subject-${encodeURIComponent(active.nom)}`}
            className="ml-auto text-xs text-brand-blue hover:underline"
          >
            {t('View tasks →')}
          </Link>
        )}
      </div>

      {active && hasFailedProcessing(active) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-status-review/10 px-3 py-2 text-xs text-status-review">
          <span>{t('Task generation failed for this subject (temporary AI outage) — your messages are safe.')}</span>
          <div className="flex shrink-0 gap-2">
            {canManage && (
              <Button size="sm" variant="secondary" onClick={focusManualTaskForm}>
                {t('Add task manually (to save time)')}
              </Button>
            )}
            <Button size="sm" variant="danger" disabled={retrying} onClick={() => handleRetry(active)}>
              {retrying ? t('Retrying…') : t('Retry')}
            </Button>
          </div>
        </div>
      )}

      {active ? (
        <Chat
          key={active.id}
          roomId={active.id}
          roomKey="subjectId"
          joinEvent="organizer:join"
          leaveEvent="organizer:leave"
          messageEvent="organizer:message"
          fetchHistory={(subjectId, before) => listOrganizerMessages(projetId, subjectId, before)}
          uploadFile={(subjectId, file, contenu, replyToId, onProgress) =>
            sendOrganizerFile(projetId, subjectId, file, contenu, replyToId, onProgress)
          }
          mentionableUsers={mentionableUsers}
          accentColor={couleur ? { bubble: BUREAU_COLORS[couleur].bubble, bubbleDark: BUREAU_COLORS[couleur].bubbleDark } : undefined}
          title={active.nom}
          description={
            active.derniereGenerationTaches
              ? t('Last processed {v}', { v: new Date(active.derniereGenerationTaches).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })
              : t('Not processed yet: tasks are generated automatically.')
          }
        />
      ) : (
        <Loading className="text-sm" />
      )}
    </div>
  );
}
