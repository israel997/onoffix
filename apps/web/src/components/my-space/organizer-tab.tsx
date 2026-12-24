'use client';

import { Skeleton } from '@/components/ui/skeleton';

import { useEffect, useState, type FormEvent } from 'react';
import { StickyNoteIcon } from '@/components/icons/office-icons';
import { SubjectsChat } from '@/components/organizer/subjects-chat';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createTache, getMyOrganizer, type OrganizerDetail, type PrioriteTache } from '@/lib/api';
import { useT } from '@/lib/i18n';

const PRIORITES: PrioriteTache[] = ['BASSE', 'NORMALE', 'HAUTE', 'URGENTE'];

export function OrganizerTab() {
  const t = useT();
  const [organizer, setOrganizer] = useState<OrganizerDetail | null>(null);
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [priorite, setPriorite] = useState<PrioriteTache>('NORMALE');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function load() {
    setOrganizer(await getMyOrganizer());
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function handleCreateTache(event: FormEvent) {
    event.preventDefault();
    if (!organizer) return;
    setError(null);
    setCreating(true);
    try {
      await createTache(organizer.id, { titre, description: description || undefined, priorite });
      setTitre('');
      setDescription('');
      setPriorite('NORMALE');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setCreating(false);
    }
  }

  if (!organizer) {
    return (
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <Skeleton className="h-4 w-32" />
          <Skeleton className="mt-3 h-40" />
        </Card>
        <Card>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="mt-3 h-24" />
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <SubjectsChat projetId={organizer.id} canManage tasksHref="/personal?tab=tasks" />

      <Card>
        <CardTitle className="flex items-center gap-2">
          <StickyNoteIcon className="h-5 w-5 text-brand-blue" />
          {t('Add a task manually')}
        </CardTitle>
        <CardDescription className="mt-1">{t('Skip the AI - add a task directly.')}</CardDescription>
        <form onSubmit={handleCreateTache} className="mt-4 flex flex-col gap-3">
          <Label>
            {t('Title')}
            <Input required value={titre} onChange={(e) => setTitre(e.target.value)} />
          </Label>
          <Label>
            {t('Description (optional)')}
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Label>
          <Label>
            {t('Priority')}
            <select
              value={priorite}
              onChange={(e) => setPriorite(e.target.value as PrioriteTache)}
              className="h-10 rounded-lg border border-border bg-surface px-3 text-sm"
            >
              {PRIORITES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Label>
          {error && <p className="text-xs text-status-review">{error}</p>}
          <Button type="submit" size="sm" disabled={creating} className="w-fit">
            {creating ? t('Adding…') : t('Add task')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
