'use client';

import { PageSkeleton } from '@/components/ui/skeleton';

import { useParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { StickyNoteIcon } from '@/components/icons/office-icons';
import { SubjectsChat } from '@/components/organizer/subjects-chat';
import { OfficeNav } from '@/components/offices/office-nav';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  createTache,
  getBureau,
  getBureauOrganizer,
  type BureauDetail,
  type OrganizerDetail,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useT } from '@/lib/i18n';

export default function OrganizerPage() {
  const t = useT();
  const params = useParams<{ bureauId: string }>();
  const bureauId = params.bureauId;
  const { user } = useAuth();

  const cacheKey = `office-organizer:${bureauId}`;
  const cached = getCached<{ organizer: OrganizerDetail; bureau: BureauDetail }>(cacheKey);
  const [organizer, setOrganizer] = useState<OrganizerDetail | null>(cached?.organizer ?? null);
  const [bureau, setBureau] = useState<BureauDetail | null>(cached?.bureau ?? null);
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function load() {
    const [org, bur] = await Promise.all([getBureauOrganizer(bureauId), getBureau(bureauId)]);
    setOrganizer(org);
    setBureau(bur);
    setCached(cacheKey, { organizer: org, bureau: bur });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bureauId]);

  const isManager =
    user?.roleGlobal === 'ADMIN' ||
    (user?.roleGlobal === 'MANAGER' && bureau?.membres.some((m) => m.user.id === user?.id)) ||
    false;
  // Créer une tâche manuellement demande juste de faire partie du bureau, pas d'être
  // manager — contrairement à gérer les Subjects (canManage) ou voir Settings.
  const isMember = isManager || bureau?.membres.some((m) => m.user.id === user?.id) || false;

  async function handleCreateTache(event: FormEvent) {
    event.preventDefault();
    if (!organizer) return;
    setError(null);
    setCreating(true);
    try {
      await createTache(organizer.id, {
        titre,
        description: description || undefined,
        conversationId: subjectId || undefined,
      });
      setTitre('');
      setDescription('');
      setSubjectId('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setCreating(false);
    }
  }

  if (!organizer || !bureau) return <PageSkeleton />;

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs
        items={[
          { label: t('Dashboard'), href: '/dashboard' },
          { label: t('Spaces'), href: '/spaces' },
          { label: bureau.nom, href: `/spaces/${bureauId}` },
          { label: t('Organizer') },
        ]}
      />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t('Organizer')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('Organize the brain dump into Subjects; each one is classified into tasks independently.')}
        </p>
      </div>

      <OfficeNav bureauId={bureauId} showSettings={isManager} />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <SubjectsChat
          projetId={organizer.id}
          canManage={isManager}
          tasksHref={`/spaces/${bureauId}/tasks`}
          mentionableUsers={bureau.membres.map((m) => ({ id: m.user.id, nom: m.user.nom }))}
          couleur={bureau.couleur}
          onSubjectsChanged={load}
        />

        {isMember && (
          <Card id="manual-task-form">
            <CardTitle className="flex items-center gap-2">
              <StickyNoteIcon className="h-5 w-5 text-brand-blue" />
              {t('Add a task manually')}
            </CardTitle>
            <CardDescription className="mt-1">{t('Skip the AI - add a task directly.')}</CardDescription>
            <form onSubmit={handleCreateTache} className="mt-4 flex flex-col gap-3">
              <Label>
                {t('Title')}
                <Input id="manual-task-title" required value={titre} onChange={(e) => setTitre(e.target.value)} />
              </Label>
              <Label>
                {t('Description (optional)')}
                <Input value={description} onChange={(e) => setDescription(e.target.value)} />
              </Label>
              <Label>
                {t('Subject')}
                <SearchableSelect
                  size="md"
                  value={subjectId}
                  placeholder={t('No subject')}
                  onSelect={setSubjectId}
                  options={[
                    { value: '', label: t('No subject') },
                    ...organizer.conversations.map((s) => ({ value: s.id, label: s.nom })),
                  ]}
                />
              </Label>
              {error && <p className="text-xs text-status-review">{error}</p>}
              <Button type="submit" size="sm" disabled={creating} className="w-fit">
                {creating ? t('Adding…') : t('Add task')}
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
