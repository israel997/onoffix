'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ArchiveIcon, ChevronIcon, CopyIcon, FilterIcon, LayersIcon, TrashIcon } from '@/components/icons/office-icons';
import { OfficeNav } from '@/components/offices/office-nav';
import { TaskItem } from '@/components/tasks/task-item';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageSkeleton, Skeleton } from '@/components/ui/skeleton';
import {
  archiveOrganizerSubject,
  createOrganizerSubject,
  dupliquerOrganizerSubject,
  deleteOrganizerSubject,
  getBureau,
  getBureauOrganizer,
  listBureauTaches,
  updateTache,
  type BureauDetail,
  type OrganizerDetail,
  type StatutTache,
  type Tache,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

interface Group {
  conversationId: string | null;
  nom: string;
  taches: Tache[];
}

function groupBySubject(taches: Tache[]): Group[] {
  const groups = new Map<string, Group>();
  for (const tk of taches) {
    const key = tk.conversation?.id ?? 'none';
    const nom = tk.conversation?.nom ?? 'No subject';
    if (!groups.has(key)) groups.set(key, { conversationId: tk.conversation?.id ?? null, nom, taches: [] });
    groups.get(key)!.taches.push(tk);
  }
  return Array.from(groups.values());
}

function breakdown(taches: Tache[]) {
  const termine = taches.filter((tk) => tk.statut === 'VALIDE').length;
  const nonCommence = taches.filter((tk) => tk.statut === 'A_FAIRE').length;
  const enCours = taches.length - termine - nonCommence;
  return { termine, enCours, nonCommence };
}

type StatusFilter = 'ALL' | 'TODO' | 'IN_PROGRESS' | 'UNASSIGNED' | 'DECLARE' | 'VALIDE' | 'BLOCKED';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'TODO', label: 'To do' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'UNASSIGNED', label: 'Unassigned' },
  { value: 'DECLARE', label: 'Waiting for validation' },
  { value: 'VALIDE', label: 'Done' },
  { value: 'BLOCKED', label: 'Blocked' },
];

const IN_PROGRESS_STATUSES: StatutTache[] = ['ACCEPTEE', 'EN_COURS', 'A_REVOIR'];

// Sous-groupes du tri "par statut" (icône pile de couches), dans cet ordre — un
// groupe vide n'affiche rien. Le libellé reprend la couleur du badge de statut
// correspondant (cf. STATUT_TONE), pour repérer chaque section au premier coup d'œil.
const STATUS_GROUPS: { label: string; statuses: StatutTache[]; textClass: string; barClass: string }[] = [
  { label: 'To do', statuses: ['A_FAIRE'], textClass: 'text-muted-foreground', barClass: 'bg-muted-foreground' },
  {
    label: 'In progress',
    statuses: ['ACCEPTEE', 'EN_COURS'],
    textClass: 'text-brand-blue-dark',
    barClass: 'bg-brand-blue',
  },
  {
    label: 'Waiting for validation',
    statuses: ['DECLARE'],
    textClass: 'text-status-declared',
    barClass: 'bg-status-declared',
  },
  {
    label: 'Returned for rework',
    statuses: ['A_REVOIR'],
    textClass: 'text-status-review',
    barClass: 'bg-status-review',
  },
  { label: 'Validated', statuses: ['VALIDE'], textClass: 'text-status-validated', barClass: 'bg-status-validated' },
];

function applyFilter(taches: Tache[], filter: StatusFilter) {
  switch (filter) {
    case 'TODO':
      return taches.filter((tk) => tk.statut === 'A_FAIRE');
    case 'IN_PROGRESS':
      return taches.filter((tk) => IN_PROGRESS_STATUSES.includes(tk.statut));
    case 'UNASSIGNED':
      return taches.filter((tk) => !tk.assigneAId);
    case 'DECLARE':
      return taches.filter((tk) => tk.statut === 'DECLARE');
    case 'VALIDE':
      return taches.filter((tk) => tk.statut === 'VALIDE');
    case 'BLOCKED':
      return taches.filter((tk) => tk.sante === 'BLOQUEE');
    default:
      return taches;
  }
}

function isStatusFilter(value: string | null): value is StatusFilter {
  return !!value && STATUS_FILTERS.some((f) => f.value === value);
}

function TasksPageContent() {
  const t = useT();
  const params = useParams<{ bureauId: string }>();
  const bureauId = params.bureauId;
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const cacheKey = `tasks:${bureauId}`;
  const cached = getCached<{ taches: Tache[]; bureau: BureauDetail; organizer: OrganizerDetail }>(cacheKey);
  const [taches, setTaches] = useState<Tache[] | null>(cached?.taches ?? null);
  const [bureau, setBureau] = useState<BureauDetail | null>(cached?.bureau ?? null);
  const [organizer, setOrganizer] = useState<OrganizerDetail | null>(cached?.organizer ?? null);
  const initialStatus = searchParams.get('status');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    isStatusFilter(initialStatus) ? initialStatus : 'ALL',
  );
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [sortedGroups, setSortedGroups] = useState<Set<string>>(new Set());
  const [showArchived, setShowArchived] = useState(false);

  async function load() {
    const [tk, bur, org] = await Promise.all([
      listBureauTaches(bureauId),
      getBureau(bureauId),
      getBureauOrganizer(bureauId),
    ]);
    setTaches(tk);
    setBureau(bur);
    setOrganizer(org);
    setCached(cacheKey, { taches: tk, bureau: bur, organizer: org });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Un collaborateur qui accepte/démarre/déclare une tâche ailleurs ne déclenche rien
    // ici — on repasse périodiquement pour refléter les changements sans obliger à
    // recharger la page manuellement.
    const interval = setInterval(load, 20_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bureauId]);

  // "No subject" n'est pas une vraie catégorie en base — juste l'étiquette affichée
  // pour les tâches sans conversationId. La "renommer" crée une vraie catégorie et
  // y déplace ces tâches, pour qu'elle devienne renommable/gérable comme les autres.
  async function handleRenameNoSubject(g: Group) {
    if (!organizer) return;
    const nom = window.prompt('Name this subject', '')?.trim();
    if (!nom) return;
    try {
      const subject = await createOrganizerSubject(organizer.id, nom);
      await Promise.all(g.taches.map((tk) => updateTache(tk.id, { conversationId: subject.id })));
      await load();
      toast(t('Subject created'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleDeleteSubject(g: Group) {
    if (!organizer || !g.conversationId) return;
    const ok = await confirm({
      title: t('Delete "{nom}"?', { nom: g.nom }),
      description: t('This deletes the subject and its {length} task{v}. This can\'t be undone.', { length: g.taches.length, v: g.taches.length > 1 ? 's' : '' }),
      confirmLabel: t('Delete'),
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteOrganizerSubject(organizer.id, g.conversationId);
      await load();
      toast(t('Subject deleted'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleArchiveSubject(g: Group) {
    if (!organizer || !g.conversationId) return;
    const ok = await confirm({
      title: t('Archive "{nom}"?', { nom: g.nom }),
      description: t('This hides the subject and its {length} task{v} from this list. Nothing is deleted.', { length: g.taches.length, v: g.taches.length > 1 ? 's' : '' }),
      confirmLabel: t('Archive'),
    });
    if (!ok) return;
    try {
      await archiveOrganizerSubject(organizer.id, g.conversationId, true);
      await load();
      toast(t('Subject archived'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleUnarchiveSubject(subjectId: string) {
    if (!organizer) return;
    try {
      await archiveOrganizerSubject(organizer.id, subjectId, false);
      await load();
      toast(t('Subject unarchived'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleDuplicateSubject(g: Group) {
    if (!organizer || !g.conversationId) return;
    const ok = await confirm({
      title: t('Duplicate "{nom}"?', { nom: g.nom }),
      description: t('This creates a copy of the subject and its {length} task{v}.', { length: g.taches.length, v: g.taches.length > 1 ? 's' : '' }),
      confirmLabel: t('Duplicate'),
    });
    if (!ok) return;
    try {
      await dupliquerOrganizerSubject(organizer.id, g.conversationId);
      await load();
      toast(t('Subject duplicated'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  function toggleGroup(key: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSort(key: string) {
    setSortedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const isAdmin = user?.roleGlobal === 'ADMIN';
  const isManager =
    isAdmin ||
    (user?.roleGlobal === 'MANAGER' && bureau?.membres.some((m) => m.user.id === user?.id)) ||
    false;

  if (!taches || !bureau || !organizer) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-32" />
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <Skeleton className="h-4 w-40" />
            <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  const byStatus = applyFilter(taches, statusFilter);
  const filtered =
    assigneeFilter === 'ALL'
      ? byStatus
      : byStatus.filter(
          (tk) => tk.assigneAId === assigneeFilter || tk.coAssignes.some((c) => c.user.id === assigneeFilter),
        );
  const groups = groupBySubject(filtered);
  const archivedSubjects = organizer.conversations.filter((c) => c.estArchive);
  // Toutes les subjects du projet, pas seulement celles qui ont déjà une tâche —
  // sinon impossible de déplacer une tâche vers une subject encore vide.
  const moveTargets = [
    { conversationId: null as string | null, nom: 'No subject' },
    ...organizer.conversations
      .filter((c) => !c.estArchive)
      .map((c) => ({ conversationId: c.id as string | null, nom: c.nom })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: t('Dashboard'), href: '/dashboard' },
          { label: t('Spaces'), href: '/spaces' },
          { label: bureau.nom, href: `/spaces/${bureauId}` },
          { label: t('Tasks') },
        ]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t('Tasks')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('{length} task(s) in this space.', { length: taches.length })}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <FilterIcon className="h-4 w-4 text-muted-foreground" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-9 rounded-lg border border-border bg-surface px-3 text-sm"
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {t(f.label)}
              </option>
            ))}
          </select>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-9 rounded-lg border border-border bg-surface px-3 text-sm"
          >
            <option value="ALL">{t('Assigned to: anyone')}</option>
            {bureau.membres.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.nom}
              </option>
            ))}
          </select>
        </div>
      </div>

      <OfficeNav bureauId={bureauId} showSettings={isManager} />

      {taches.length === 0 ? (
        <Card>
          <EmptyState>{t('Nothing yet.')}</EmptyState>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState>{t('No task matches this filter.')}</EmptyState>
        </Card>
      ) : (
        groups.map((g) => {
          const key = g.conversationId ?? 'none';
          const { termine, enCours, nonCommence } = breakdown(g.taches);
          const open = openGroups.has(key);
          const sortByStatus = sortedGroups.has(key);
          return (
            <Card key={key} id={`subject-${g.nom}`}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => toggleGroup(key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleGroup(key);
                  }
                }}
                className="flex w-full flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <ChevronIcon
                    className={`h-3 w-3 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-90' : ''}`}
                  />
                  <h2 className="text-sm font-semibold text-foreground">
                    {t('{nom} ({length} task', { nom: g.nom, length: g.taches.length })}{g.taches.length > 1 ? 's' : ''})
                  </h2>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSort(key);
                    }}
                    aria-label={sortByStatus ? t('Unsort by status') : t('Sort by status')}
                    title={sortByStatus ? t('Sorted by status — click to turn off') : t('Sort tasks by status')}
                    className={`rounded p-1.5 ${sortByStatus ? 'text-brand-blue' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    <LayersIcon className="h-4 w-4" />
                  </button>
                  {isManager && g.conversationId === null && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRenameNoSubject(g);
                      }}
                      aria-label={t('Name this subject')}
                      title={t('Name this subject')}
                      className="rounded px-1 text-muted-foreground hover:text-foreground"
                    >
                      ✎
                    </button>
                  )}
                  {isManager && g.conversationId !== null && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDuplicateSubject(g);
                        }}
                        aria-label={t('Duplicate subject')}
                        title={t('Duplicate subject')}
                        className="rounded p-1.5 text-muted-foreground hover:text-foreground"
                      >
                        <CopyIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleArchiveSubject(g);
                        }}
                        aria-label={t('Archive subject')}
                        title={t('Archive subject')}
                        className="rounded p-1.5 text-indigo-600 hover:text-indigo-700"
                      >
                        <ArchiveIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSubject(g);
                        }}
                        aria-label={t('Delete subject')}
                        title={t('Delete subject')}
                        className="rounded p-1.5 text-red-600 hover:text-red-700"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('{enCours} in progress · {termine} done · {nonCommence} not started', { enCours, termine, nonCommence })}
                </p>
              </div>
              {open && (() => {
                const renderTask = (tk: Tache) =>
                  user && (
                    <TaskItem
                      key={tk.id}
                      tache={tk}
                      currentUserId={user.id}
                      isManager={isManager}
                      isAdmin={isAdmin}
                      assignableMembres={bureau.membres}
                      moveTargets={moveTargets.filter((m) => m.conversationId !== g.conversationId)}
                      onChange={load}
                    />
                  );

                if (!sortByStatus) {
                  return (
                    <div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
                      {[...g.taches]
                        // Par défaut : les tâches validées descendent en bas de liste.
                        .sort((a, b) => Number(a.statut === 'VALIDE') - Number(b.statut === 'VALIDE'))
                        .map(renderTask)}
                    </div>
                  );
                }

                return (
                  <div className="mt-3 flex flex-col gap-4">
                    {STATUS_GROUPS.map((grp) => {
                      const items = g.taches.filter((tk) => grp.statuses.includes(tk.statut));
                      if (items.length === 0) return null;
                      return (
                        <div key={grp.label}>
                          <div
                            className={`mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide ${grp.textClass}`}
                          >
                            <span className="whitespace-nowrap">
                              {t(grp.label)} ({items.length})
                            </span>
                            <span className={`h-px min-w-4 flex-1 ${grp.barClass}`} />
                          </div>
                          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                            {items.map(renderTask)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </Card>
          );
        })
      )}

      {isManager && archivedSubjects.length > 0 && (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="self-start text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {showArchived ? t('Hide') : t('Show')}{' '}{t('archived ({length}', { length: archivedSubjects.length })})
          </button>
          {showArchived &&
            archivedSubjects.map((s) => (
              <Card key={s.id} className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-muted-foreground">{s.nom}</h2>
                <button
                  type="button"
                  onClick={() => handleUnarchiveSubject(s.id)}
                  className="rounded px-2 py-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {t('Unarchive')}
                </button>
              </Card>
            ))}
        </div>
      )}
    </div>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TasksPageContent />
    </Suspense>
  );
}
