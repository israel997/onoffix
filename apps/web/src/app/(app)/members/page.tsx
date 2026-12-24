'use client';

import { ListSkeleton, PageSkeleton } from '@/components/ui/skeleton';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { ChairIcon, ExitIcon, KeyIcon } from '@/components/icons/office-icons';
import { MemberDetailPanel } from '@/components/offices/member-detail-panel';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  addOrganisationMembre,
  cancelOrganisationInvitation,
  listOrganisationInvitations,
  listOrganisationMembres,
  removeOrganisationMembre,
  transferOwnership,
  updateMembrePoste,
  updateOrganisationMembreRole,
  type Invitation,
  type OrganisationMembre,
} from '@/lib/api';

const ROLE_LABEL: Record<'ADMIN' | 'MANAGER' | 'MEMBRE', string> = {
  ADMIN: 'Authority',
  MANAGER: 'Manager',
  MEMBRE: 'Collaborator',
};

import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

const MEMBERS_CACHE_KEY = 'members-list';

function MembersPageContent() {
  const t = useT();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const highlightUserId = searchParams.get('userId');
  const toast = useToast();
  const confirmDialog = useConfirm();
  const cached = getCached<{ membres: OrganisationMembre[]; invitations: Invitation[] }>(MEMBERS_CACHE_KEY);
  const [membres, setMembres] = useState<OrganisationMembre[] | null>(cached?.membres ?? null);
  const [invitations, setInvitations] = useState<Invitation[] | null>(cached?.invitations ?? null);
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [nom, setNom] = useState('');
  const [poste, setPoste] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [editingPosteId, setEditingPosteId] = useState<string | null>(null);
  const [posteDraft, setPosteDraft] = useState('');
  const [savingPoste, setSavingPoste] = useState(false);
  const [detailMembre, setDetailMembre] = useState<OrganisationMembre | null>(null);

  async function load() {
    const [membresData, invitationsData] = await Promise.all([
      listOrganisationMembres(),
      listOrganisationInvitations(),
    ]);
    setMembres(membresData);
    setInvitations(invitationsData);
    setCached(MEMBERS_CACHE_KEY, { membres: membresData, invitations: invitationsData });
  }

  // Lien profond depuis ailleurs dans l'app (ex. l'assigné d'une tâche) : ouvre
  // directement le profil visé une fois la liste chargée.
  useEffect(() => {
    if (!highlightUserId || !membres) return;
    const target = membres.find((m) => m.id === highlightUserId);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (target) setDetailMembre(target);
  }, [highlightUserId, membres]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Un membre ajouté ou une invitation acceptée ailleurs ne déclenche rien ici — on
    // repasse périodiquement pour refléter les changements sans recharger la page.
    const interval = setInterval(load, 20_000);
    return () => clearInterval(interval);
  }, []);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const result = await addOrganisationMembre({ email, nom, poste: poste || undefined });
      const message =
        result.status === 'added'
          ? `${nom} was added to the organisation.`
          : `Invitation sent to ${email}.`;
      setNotice(message);
      toast(message);
      setEmail('');
      setNom('');
      setPoste('');
      setShowForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setCreating(false);
    }
  }

  const isAdmin = user?.roleGlobal === 'ADMIN';

  async function handleRoleChange(membre: OrganisationMembre, roleGlobal: 'ADMIN' | 'MANAGER' | 'MEMBRE') {
    setUpdatingRoleId(membre.id);
    setError(null);
    try {
      await updateOrganisationMembreRole(membre.id, roleGlobal);
      await load();
      toast(t('{nom} is now {v}', { nom: membre.nom, v: t(ROLE_LABEL[roleGlobal]) }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      setError(message);
      toast(message, 'error');
    } finally {
      setUpdatingRoleId(null);
    }
  }

  async function handleTransferOwnership(membre: OrganisationMembre) {
    const ok = await confirmDialog({
      title: t('Make {nom} the owner?', { nom: membre.nom }),
      description: t('They become the sole owner of this organisation. You keep your Authority access, but lose owner-only actions (deleting the organisation, transferring it again).'),
      confirmLabel: t('Transfer ownership'),
      danger: true,
    });
    if (!ok) return;
    setUpdatingRoleId(membre.id);
    setError(null);
    try {
      await transferOwnership(membre.id);
      await load();
      toast(t('{nom} is now the owner of this organisation', { nom: membre.nom }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      setError(message);
      toast(message, 'error');
    } finally {
      setUpdatingRoleId(null);
    }
  }

  async function handleRemove(membre: OrganisationMembre) {
    const ok = await confirmDialog({
      title: t('Remove {nom}?', { nom: membre.nom }),
      description: t('This cannot be undone.'),
      confirmLabel: t('Remove'),
      danger: true,
    });
    if (!ok) return;
    setRemovingId(membre.id);
    setError(null);
    try {
      await removeOrganisationMembre(membre.id);
      await load();
      toast(t('{nom} was removed', { nom: membre.nom }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      setError(message);
      toast(message, 'error');
    } finally {
      setRemovingId(null);
    }
  }

  async function handleCancelInvitation(invitation: Invitation) {
    setCancellingId(invitation.id);
    setError(null);
    try {
      await cancelOrganisationInvitation(invitation.id);
      await load();
      toast(t('Invitation cancelled'));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      setError(message);
      toast(message, 'error');
    } finally {
      setCancellingId(null);
    }
  }

  function startEditPoste(membre: OrganisationMembre) {
    setEditingPosteId(membre.id);
    setPosteDraft(membre.poste ?? '');
  }

  async function handleSavePoste(membre: OrganisationMembre) {
    setSavingPoste(true);
    try {
      await updateMembrePoste(membre.id, posteDraft || null);
      await load();
      setEditingPosteId(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    } finally {
      setSavingPoste(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Members') }]} />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t('Members')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('Everyone in your organisation.')}</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setShowForm((v) => !v)} aria-label={showForm ? t('Cancel') : t('Invite member')} title={showForm ? t('Cancel') : t('Invite member')}>
            {showForm ? '✕' : <ChairIcon className="h-5 w-5" />}
          </Button>
        )}
      </div>

      {showForm && (
        <Card>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <Label>
              {t('Full name')}
              <Input required value={nom} onChange={(e) => setNom(e.target.value)} />
            </Label>
            <Label>
              {t('Email')}
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Label>
            <Label>
              {t('Job title (optional)')}
              <Input
                value={poste}
                onChange={(e) => setPoste(e.target.value)}
                maxLength={100}
                placeholder={t('Chief Technical Officer')}
              />
            </Label>
            <Button type="submit" disabled={creating} className="w-fit">
              {creating ? t('Sending…') : t('Send invitation')}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">
            {t('If this email already has an OOffix account, they\'ll be added right away. Otherwise they\'ll get an email invitation to set their own password.')}
          </p>
          {error && <p className="mt-2 text-sm text-status-review">{error}</p>}
        </Card>
      )}

      {notice && <p className="text-sm text-status-validated">{notice}</p>}

      <Card>
        <CardTitle>{t('Members')}</CardTitle>
        {membres === null || invitations === null ? (
          <ListSkeleton />
        ) : (
          <div className="mt-3 flex flex-col divide-y divide-border">
            {invitations.map((inv) => (
              <div key={inv.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">{inv.nom}</p>
                  <p className="text-xs text-muted-foreground">
                    {inv.email}
                    {inv.poste && ` · ${inv.poste}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="declared">{t('Pending')}</Badge>
                  {isAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={cancellingId === inv.id}
                      onClick={() => handleCancelInvitation(inv)}
                    >
                      {t('Cancel')}
                    </Button>
                  )}
                </div>
              </div>
            ))}
            {membres.map((m) => (
              <div key={m.id} className="flex flex-col gap-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <button
                    onClick={() => setDetailMembre(m)}
                    className="flex min-w-0 items-center gap-3 text-left"
                    aria-label={`View ${m.nom}'s profile`}
                  >
                    <Avatar nom={m.nom} photoUrl={m.photoUrl} />
                    <p className="truncate text-sm font-medium text-foreground hover:underline">{m.nom}</p>
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    {m.id === user?.organisation.proprietaireId ? (
                      <Badge tone="brand">
                        <KeyIcon className="mr-1 inline h-3 w-3 -translate-y-px" />
                        {t('Owner')}
                      </Badge>
                    ) : isAdmin ? (
                      <>
                        <select
                          value={m.roleGlobal}
                          disabled={updatingRoleId === m.id}
                          onChange={(e) => handleRoleChange(m, e.target.value as 'ADMIN' | 'MANAGER' | 'MEMBRE')}
                          aria-label={`Role for ${m.nom}`}
                          className="h-8 rounded-lg border border-border bg-surface px-2 text-xs"
                        >
                          <option value="ADMIN">{t('Authority')}</option>
                          <option value="MANAGER">{t('Manager')}</option>
                          <option value="MEMBRE">{t('Collaborator')}</option>
                        </select>
                        {user?.id === user?.organisation.proprietaireId && (
                          <button
                            onClick={() => handleTransferOwnership(m)}
                            disabled={updatingRoleId === m.id}
                            className="text-xs font-medium text-brand-blue hover:underline disabled:opacity-50"
                          >
                            {t('Make owner')}
                          </button>
                        )}
                      </>
                    ) : (
                      <Badge tone={m.roleGlobal === 'ADMIN' ? 'brand' : 'neutral'}>{t(ROLE_LABEL[m.roleGlobal])}</Badge>
                    )}
                    {isAdmin && m.id !== user?.organisation.proprietaireId && m.id !== user?.id && (
                      <button
                        disabled={removingId === m.id}
                        onClick={() => handleRemove(m)}
                        aria-label={`Remove ${m.nom}`}
                        title={`Remove ${m.nom}`}
                        className="rounded p-1 text-muted-foreground hover:text-status-review disabled:opacity-50"
                      >
                        <ExitIcon className="h-[18px] w-[18px]" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="pl-12">
                  {editingPosteId === m.id ? (
                    <div className="flex items-center gap-2">
                      <Input
                        autoFocus
                        value={posteDraft}
                        onChange={(e) => setPosteDraft(e.target.value)}
                        maxLength={100}
                        placeholder={t('Job title')}
                        className="h-7 w-48 text-xs"
                      />
                      <Button size="sm" disabled={savingPoste} onClick={() => handleSavePoste(m)}>
                        {t('Save')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={savingPoste}
                        onClick={() => setEditingPosteId(null)}
                      >
                        {t('Cancel')}
                      </Button>
                    </div>
                  ) : (
                    isAdmin && (
                      <button
                        onClick={() => startEditPoste(m)}
                        className="text-xs text-brand-blue hover:underline"
                      >
                        {m.poste ?? t('Add job title')}
                      </button>
                    )
                  )}
                  {!isAdmin && m.poste && <p className="text-xs text-muted-foreground">{m.poste}</p>}
                  {/* Email, date d'entrée et la liste complète des bureaux vivent dans le
                      détail (au clic) — la ligne de liste ne montre que l'essentiel. */}
                  <button onClick={() => setDetailMembre(m)} className="mt-1 block text-xs text-muted-foreground hover:underline">
                    {t('{length} space', { length: m.bureaux.length })}{m.bureaux.length === 1 ? '' : 's'}
                  </button>
                </div>
              </div>
            ))}
            {membres.length === 0 && invitations.length === 0 && (
              <EmptyState>{t('No member yet.')}</EmptyState>
            )}
          </div>
        )}
      </Card>

      {detailMembre && <MemberDetailPanel membre={detailMembre} onClose={() => setDetailMembre(null)} />}
    </div>
  );
}

export default function MembersPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MembersPageContent />
    </Suspense>
  );
}
