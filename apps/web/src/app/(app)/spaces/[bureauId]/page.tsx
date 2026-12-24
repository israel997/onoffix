'use client';

import { PageSkeleton } from '@/components/ui/skeleton';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BureauChat } from '@/components/chat/bureau-chat';
import { ChairIcon, ChartIcon, ExitIcon, GroupIcon } from '@/components/icons/office-icons';
import { MemberDetailPanel } from '@/components/offices/member-detail-panel';
import { MembreStatsModal } from '@/components/offices/membre-stats-modal';
import { OfficeNav } from '@/components/offices/office-nav';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  addMembre,
  cancelBureauInvitation,
  getBureau,
  getBureauStats,
  listBureauInvitations,
  listOrganisationMembres,
  removeMembre,
  type BureauDetail,
  type BureauInvitation,
  type BureauStats,
  type OrganisationMembre,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

function roleLabel(roleGlobal: 'ADMIN' | 'MANAGER' | 'MEMBRE' | undefined) {
  if (roleGlobal === 'ADMIN') return 'Authority';
  if (roleGlobal === 'MANAGER') return 'Manager';
  return 'Collaborator';
}

export default function OfficeDetailPage() {
  const t = useT();
  const params = useParams<{ bureauId: string }>();
  const bureauId = params.bureauId;
  const { user } = useAuth();
  const toast = useToast();

  const cacheKey = `office-overview:${bureauId}`;
  const cached = getCached<{ bureau: BureauDetail; orgMembres: OrganisationMembre[]; stats: BureauStats }>(cacheKey);
  const [bureau, setBureau] = useState<BureauDetail | null>(cached?.bureau ?? null);
  const [orgMembres, setOrgMembres] = useState<OrganisationMembre[] | null>(cached?.orgMembres ?? null);
  const [invitations, setInvitations] = useState<BureauInvitation[]>([]);
  const [stats, setStats] = useState<BureauStats | null>(cached?.stats ?? null);
  const [statsMember, setStatsMember] = useState<{ id: string; nom: string } | null>(null);
  const [detailMembre, setDetailMembre] = useState<OrganisationMembre | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState('');
  const [roleInterne, setRoleInterne] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Manager/Collaborator est désormais un rôle global à la personne (voir Members) — un
  // Manager n'a la main que dans les bureaux dont il fait déjà partie ; une Authority
  // gère tout, même sans en être membre.
  const isManagerOf = (b: BureauDetail | null) =>
    user?.roleGlobal === 'ADMIN' ||
    (user?.roleGlobal === 'MANAGER' && b?.membres.some((m) => m.user.id === user?.id));

  async function load() {
    const [bureauData, membresData, statsData] = await Promise.all([
      getBureau(bureauId),
      listOrganisationMembres(),
      getBureauStats(bureauId),
    ]);
    setBureau(bureauData);
    setOrgMembres(membresData);
    setStats(statsData);
    setCached(cacheKey, { bureau: bureauData, orgMembres: membresData, stats: statsData });
    if (isManagerOf(bureauData)) {
      setInvitations(await listBureauInvitations(bureauId));
    } else {
      setInvitations([]);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Un collaborateur qui accepte une invitation ailleurs (ou sur un autre onglet)
    // ne déclenche rien ici — on repasse périodiquement pour refléter les changements
    // sans obliger à recharger la page manuellement.
    const interval = setInterval(load, 20_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bureauId]);

  const isManager = isManagerOf(bureau);

  const availableMembres = useMemo(() => {
    if (!bureau || !orgMembres) return [];
    const alreadyIn = new Set([
      ...bureau.membres.map((m) => m.user.id),
      ...invitations.map((inv) => inv.user.id),
    ]);
    return orgMembres.filter((m) => !alreadyIn.has(m.id));
  }, [bureau, orgMembres, invitations]);

  async function handleCancelInvitation(invitationId: string) {
    setCancellingId(invitationId);
    try {
      await cancelBureauInvitation(bureauId, invitationId);
      toast(t('Invitation cancelled'));
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    } finally {
      setCancellingId(null);
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!selectedEmail) {
      setError(t('Pick a collaborator to add.'));
      return;
    }
    setSubmitting(true);
    try {
      await addMembre(bureauId, {
        email: selectedEmail,
        roleInterne: roleInterne || undefined,
      });
      toast(t('Invitation sent: they need to accept before joining.'));
      setSelectedEmail('');
      setRoleInterne('');
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(userId: string) {
    if (!confirm('Remove this member from the space?')) return;
    await removeMembre(bureauId, userId);
    await load();
  }

  if (!bureau) return <PageSkeleton />;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: t('Dashboard'), href: '/dashboard' },
          { label: t('Spaces'), href: '/spaces' },
          { label: bureau.nom },
        ]}
      />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{bureau.nom}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('Daily check-in at {heureDeclaration} ({fuseauHoraire}', { heureDeclaration: bureau.heureDeclaration, fuseauHoraire: bureau.fuseauHoraire })})
        </p>
      </div>

      {bureau.niveauAlerte !== 'AUCUNE' && (
        <div
          className={`rounded-xl px-4 py-3 text-center text-sm font-semibold text-white ${bureau.niveauAlerte === 'ROUGE' ? 'bg-status-review' : 'bg-status-declared'}`}
        >
          {bureau.niveauAlerte === 'ROUGE' ? t('This Space is on fire') : t('This space is on alert!')}
        </div>
      )}

      <OfficeNav bureauId={bureauId} showSettings={!!isManager} />

      {stats && (
        <Card>
          <CardTitle className="flex items-center gap-2">
            <ChartIcon className="h-5 w-5 text-brand-blue" />
            {t('Team stats')}
          </CardTitle>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-6">
            <Link href={`/spaces/${bureauId}/tasks`} className="hover:underline">
              <p className="text-lg font-bold text-foreground">{stats.totalTaches}</p>
              <p className="text-xs text-muted-foreground">{t('Tasks')}</p>
            </Link>
            <div>
              <p className="text-lg font-bold text-foreground">
                {stats.progression === null ? '-' : `${stats.progression}%`}
              </p>
              <p className="text-xs text-muted-foreground">{t('Progress')}</p>
            </div>
            <Link href={`/spaces/${bureauId}/tasks?status=IN_PROGRESS`} className="hover:underline">
              <p className="text-lg font-bold text-status-declared">{stats.tachesEnCours}</p>
              <p className="text-xs text-muted-foreground">{t('In progress')}</p>
            </Link>
            <Link href={`/spaces/${bureauId}/tasks?status=VALIDE`} className="hover:underline">
              <p className="text-lg font-bold text-status-validated">{stats.tachesTerminees}</p>
              <p className="text-xs text-muted-foreground">{t('Done')}</p>
            </Link>
            <Link href={`/spaces/${bureauId}/tasks?status=BLOCKED`} className="hover:underline">
              <p className="text-lg font-bold text-status-review">{stats.tachesBloquees}</p>
              <p className="text-xs text-muted-foreground">{t('Blocked')}</p>
            </Link>
            <div>
              <p className="text-lg font-bold text-foreground">
                {stats.respectDeadlines === null ? '-' : `${stats.respectDeadlines}%`}
              </p>
              <p className="text-xs text-muted-foreground">{t('Deadlines met')}</p>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <GroupIcon className="h-5 w-5 text-brand-blue" />
              {t('Members')}
            </CardTitle>
            <CardDescription>{t('{length} people in this space.', { length: bureau.membres.length })}</CardDescription>
          </div>
          {isManager && (
            <Button
              size="sm"
              onClick={() => setShowForm((v) => !v)}
              aria-label={showForm ? t('Cancel') : t('Add member')}
              title={showForm ? t('Cancel') : t('Add member')}
            >
              {showForm ? '✕' : <ChairIcon className="h-4 w-4" />}
            </Button>
          )}
        </div>

        {showForm && (
          <form onSubmit={handleAdd} className="mb-6 flex flex-col gap-3 rounded-xl bg-surface-muted p-4">
            {availableMembres.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('Every organisation member is already in this space. Add new people from the')}{' '}
                <a href="/members" className="font-medium text-brand-blue hover:underline">
                  {t('Members')}
                </a>{' '}
                {t('page first.')}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <Label>
                  {t('Collaborator')}
                  <select
                    value={selectedEmail}
                    onChange={(e) => setSelectedEmail(e.target.value)}
                    className="h-10 rounded-lg border border-border bg-surface px-3 text-sm"
                  >
                    <option value="">{t('Select someone…')}</option>
                    {availableMembres.map((m) => (
                      <option key={m.id} value={m.email}>
                        {m.nom} ({m.email})
                      </option>
                    ))}
                  </select>
                </Label>
                <Label>
                  {t('Internal role')}
                  <Input
                    value={roleInterne}
                    onChange={(e) => setRoleInterne(e.target.value)}
                    placeholder={t('Developer, Designer…')}
                  />
                </Label>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {t('Their Authority/Manager/Collaborator level is set once for the whole organisation on the')}{' '}
              <a href="/members" className="font-medium text-brand-blue hover:underline">
                {t('Members')}
              </a>{' '}
              {t('page.')}
            </p>
            {error && <p className="text-sm text-status-review">{error}</p>}
            {availableMembres.length > 0 && (
              <Button type="submit" disabled={submitting} className="w-fit">
                {submitting ? t('Adding…') : t('Add to space')}
              </Button>
            )}
          </form>
        )}

        <div className="flex flex-col divide-y divide-border">
          {bureau.membres.map((m) => (
            <div key={m.user.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <button
                  className="text-left"
                  onClick={() => {
                    const full = orgMembres?.find((om) => om.id === m.user.id);
                    if (full) setDetailMembre(full);
                  }}
                >
                  <p className="text-sm font-medium text-foreground hover:underline">{m.user.nom}</p>
                  <p className="text-xs text-muted-foreground">{m.user.email}</p>
                </button>
                <button
                  onClick={() => setStatsMember({ id: m.user.id, nom: m.user.nom })}
                  aria-label={`View ${m.user.nom}'s task stats`}
                  title={t('Task stats')}
                  className="rounded p-1 text-muted-foreground hover:text-brand-blue"
                >
                  <ChartIcon className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {m.roleInterne && <Badge tone="brand">{m.roleInterne}</Badge>}
                <Badge tone="neutral">{roleLabel(orgMembres?.find((om) => om.id === m.user.id)?.roleGlobal)}</Badge>
                {isManager && (
                  <button
                    onClick={() => handleRemove(m.user.id)}
                    aria-label={`Remove ${m.user.nom}`}
                    title={`Remove ${m.user.nom}`}
                    className="rounded p-1 text-muted-foreground hover:text-status-review"
                  >
                    <ExitIcon className="h-[18px] w-[18px]" />
                  </button>
                )}
              </div>
            </div>
          ))}
          {isManager &&
            invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">{inv.user.nom}</p>
                  <p className="text-xs text-muted-foreground">{inv.user.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="declared">{t('Pending')}</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={cancellingId === inv.id}
                    onClick={() => handleCancelInvitation(inv.id)}
                  >
                    {t('Cancel')}
                  </Button>
                </div>
              </div>
            ))}
          {bureau.membres.length === 0 && invitations.length === 0 && (
            <p className="py-3 text-sm text-muted-foreground">{t('No member yet.')}</p>
          )}
        </div>
      </Card>

      <BureauChat
        bureauId={bureauId}
        mentionableUsers={bureau.membres.map((m) => ({ id: m.user.id, nom: m.user.nom }))}
        couleur={bureau.couleur}
      />

      {statsMember && (
        <MembreStatsModal
          userId={statsMember.id}
          nom={statsMember.nom}
          onClose={() => setStatsMember(null)}
        />
      )}

      {detailMembre && <MemberDetailPanel membre={detailMembre} onClose={() => setDetailMembre(null)} />}
    </div>
  );
}
