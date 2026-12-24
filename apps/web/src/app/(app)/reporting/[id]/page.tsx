'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LockIcon, LockOpenIcon } from '@/components/icons/office-icons';
import { BlockEditor } from '@/components/reporting/block-editor';
import { BulletListEditor } from '@/components/reporting/bullet-list-editor';
import {
  parseBlocks,
  parseList,
  stringifyBlocks,
  stringifyList,
  type ContentBlock,
} from '@/components/reporting/report-content';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageSkeleton } from '@/components/ui/skeleton';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  archiveRapport,
  deleteRapport,
  deleteRapportImage,
  downloadRapportPdf,
  getRapport,
  listOrganisationMembres,
  setRapportVisibilite,
  updateRapport,
  uploadRapportImage,
  type OrganisationMembre,
  type RapportDetail,
  type RapportImageItem,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

const JOURS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface JourDraft {
  contenu: ContentBlock[];
  bonsPoints: string[];
  pointsNegatifs: string[];
  objectifs: string[];
}

function ImageGallery({
  images,
  editing,
  onUpload,
  onRemove,
  progress,
}: {
  images: RapportImageItem[];
  editing: boolean;
  onUpload: (file: File) => void;
  onRemove: (imageId: string) => void;
  /** null = pas d'upload en cours ; 0-100 = progression. */
  progress: number | null;
}) {
  const t = useT();
  if (images.length === 0 && !editing) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {images.map((img) => (
        <div key={img.id} className="group relative">
          <img src={img.url} alt={img.nom} className="h-20 w-20 rounded-lg object-cover" />
          {editing && (
            <button
              type="button"
              onClick={() => onRemove(img.id)}
              aria-label={t('Remove image')}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-status-review text-xs text-white shadow"
            >
              ✕
            </button>
          )}
        </div>
      ))}
      {editing && (
        <label className="relative flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:border-brand-blue/50">
          {progress === null ? (
            '+ Image'
          ) : (
            <>
              <span className="text-[11px] font-semibold text-brand-blue">{progress}%</span>
              <div className="h-1 w-12 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-brand-blue transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </>
          )}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={progress !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUpload(file);
              e.target.value = '';
            }}
          />
        </label>
      )}
    </div>
  );
}

export default function ReportDetailPage() {
  const t = useT();
  const params = useParams<{ id: string }>();
  const rapportId = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const confirmDialog = useConfirm();

  interface ReportCache {
    rapport: RapportDetail | null;
    members: OrganisationMembre[] | null;
  }

  const reportCacheKey = `reporting:${rapportId}`;
  const reportCached = getCached<ReportCache>(reportCacheKey);
  const [rapport, setRapport] = useState<RapportDetail | null>(reportCached?.rapport ?? null);
  const [members, setMembers] = useState<OrganisationMembre[] | null>(reportCached?.members ?? null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});

  function patchReportCache(patch: Partial<ReportCache>) {
    const prev = getCached<ReportCache>(reportCacheKey);
    setCached(reportCacheKey, { rapport: prev?.rapport ?? null, members: prev?.members ?? null, ...patch });
  }

  function joursFromData(data: RapportDetail): Record<number, JourDraft> {
    return Object.fromEntries(
      data.jours.map((j) => [
        j.jour,
        {
          contenu: parseBlocks(j.contenu),
          bonsPoints: parseList(j.bonsPoints),
          pointsNegatifs: parseList(j.pointsNegatifs),
          objectifs: parseList(j.objectifs),
        },
      ]),
    );
  }

  const [nom, setNom] = useState(reportCached?.rapport?.nom ?? '');
  const [blocks, setBlocks] = useState<ContentBlock[]>(
    reportCached?.rapport ? parseBlocks(reportCached.rapport.contenu) : [],
  );
  const [jours, setJours] = useState<Record<number, JourDraft>>(
    reportCached?.rapport ? joursFromData(reportCached.rapport) : {},
  );
  const [mentionedIds, setMentionedIds] = useState<Set<string>>(
    new Set(reportCached?.rapport?.mentions.map((m) => m.user.id) ?? []),
  );

  async function load() {
    const data = await getRapport(rapportId);
    setRapport(data);
    setNom(data.nom);
    setBlocks(parseBlocks(data.contenu));
    setJours(joursFromData(data));
    setMentionedIds(new Set(data.mentions.map((m) => m.user.id)));
    patchReportCache({ rapport: data });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    listOrganisationMembres().then((data) => {
      setMembers(data);
      patchReportCache({ members: data });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rapportId]);

  if (!rapport || !user) return <PageSkeleton />;

  const isAdmin = user.roleGlobal === 'ADMIN';
  const canEdit = isAdmin || rapport.createur.id === user.id;

  const EMPTY_JOUR: JourDraft = { contenu: [], bonsPoints: [], pointsNegatifs: [], objectifs: [] };

  function updateJour(jour: number, patch: Partial<JourDraft>) {
    setJours((prev) => {
      const current = prev[jour] ?? EMPTY_JOUR;
      return { ...prev, [jour]: { ...current, ...patch } };
    });
  }

  async function handleSave() {
    setBusy(true);
    try {
      await updateRapport(rapportId, {
        nom,
        contenu: rapport!.type === 'GENERAL' ? stringifyBlocks(blocks) : undefined,
        jours:
          rapport!.type === 'WEEKLY'
            ? Array.from({ length: 7 }, (_, jour) => {
                const d = jours[jour];
                return {
                  jour,
                  contenu: stringifyBlocks(d?.contenu ?? []),
                  bonsPoints: stringifyList(d?.bonsPoints ?? []),
                  pointsNegatifs: stringifyList(d?.pointsNegatifs ?? []),
                  objectifs: stringifyList(d?.objectifs ?? []),
                };
              })
            : undefined,
        mentionedUserIds: [...mentionedIds],
      });
      await load();
      setEditing(false);
      toast(t('Report saved'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    const ok = await confirmDialog({
      title: t('Delete "{nom}"?', { nom: rapport!.nom }),
      description: t('This cannot be undone.'),
      confirmLabel: t('Delete'),
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteRapport(rapportId);
      toast(t('Report deleted'));
      router.push('/reporting');
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleArchive() {
    try {
      await archiveRapport(rapportId, !rapport!.estArchive);
      await load();
      toast(rapport!.estArchive ? t('Report unarchived') : t('Report archived'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleToggleVisibilite() {
    try {
      await setRapportVisibilite(rapportId, !rapport!.estPrive);
      await load();
      toast(rapport!.estPrive ? t('Report made public') : t('Report made private'));
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  async function handleExportPdf() {
    try {
      await downloadRapportPdf(rapportId, `${rapport!.nom}.pdf`);
    } catch (err) {
      toast(err instanceof Error ? err.message : t('PDF export failed'), 'error');
    }
  }

  async function handleUpload(key: string, file: File, jourId?: string) {
    setUploadProgress((prev) => ({ ...prev, [key]: 0 }));
    try {
      await uploadRapportImage(rapportId, file, jourId, (percent) =>
        setUploadProgress((prev) => ({ ...prev, [key]: percent })),
      );
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Image upload failed'), 'error');
    } finally {
      setUploadProgress((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  async function handleRemoveImage(imageId: string) {
    try {
      await deleteRapportImage(rapportId, imageId);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  const mentionedUsers = members?.filter((m) => mentionedIds.has(m.id)) ?? [];
  const mentionOptions = (members ?? []).filter((m) => !mentionedIds.has(m.id));
  const lastModified = new Date(rapport.updatedAt);

  return (
    <div className="relative flex flex-col gap-6 overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 -z-10 h-[420px] w-[420px] rounded-full bg-brand-blue/15 blur-3xl"
      />
      <Breadcrumbs
        items={[
          { label: t('Dashboard'), href: '/dashboard' },
          { label: t('Reporting'), href: '/reporting' },
          { label: rapport.nom },
        ]}
      />

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {editing ? (
              <Input value={nom} onChange={(e) => setNom(e.target.value)} className="max-w-md" />
            ) : (
              <h1 className="text-2xl font-bold text-foreground">{rapport.nom}</h1>
            )}
            <p className="mt-1 text-sm text-muted-foreground">
              {t('{nom} · Last edited {v} at', { nom: rapport.createur.nom, v: lastModified.toLocaleDateString() })}{' '}
              {lastModified.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge tone={rapport.type === 'WEEKLY' ? 'brand' : 'neutral'}>
              {rapport.type === 'WEEKLY' ? t('Weekly') : t('General')}
            </Badge>
            {isAdmin && (
              <button
                type="button"
                onClick={handleToggleVisibilite}
                aria-label={rapport.estPrive ? t('Make public') : t('Make private')}
                title={rapport.estPrive ? t('Private — click to make public') : t('Public — click to make private')}
                className={`rounded p-1.5 ${rapport.estPrive ? 'text-status-review' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {rapport.estPrive ? <LockIcon className="h-4 w-4" /> : <LockOpenIcon className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
          {canEdit && !editing && (
            <Button size="sm" variant="primary" onClick={() => setEditing(true)}>
              {t('Edit')}
            </Button>
          )}
          {editing && (
            <>
              <Button size="sm" variant="primary" disabled={busy} onClick={handleSave}>
                {busy ? t('Saving…') : t('Save')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  load();
                }}
              >
                {t('Cancel')}
              </Button>
            </>
          )}
          <Button size="sm" variant="secondary" onClick={handleExportPdf}>
            {t('Export PDF')}
          </Button>
          {canEdit && (
            <Button size="sm" variant="warning" onClick={handleArchive}>
              {rapport.estArchive ? t('Unarchive') : t('Archive')}
            </Button>
          )}
          {canEdit && (
            <Button size="sm" variant="danger" onClick={handleDelete}>
              {t('Delete')}
            </Button>
          )}
        </div>
      </Card>

      {rapport.type === 'GENERAL' ? (
        <Card>
          <CardTitle>{t('Content')}</CardTitle>
          <div className="mt-3">
            <BlockEditor blocks={blocks} onChange={setBlocks} editing={editing} />
          </div>
          <ImageGallery
            images={rapport.images}
            editing={editing}
            progress={uploadProgress.general ?? null}
            onUpload={(file) => handleUpload('general', file)}
            onRemove={handleRemoveImage}
          />
        </Card>
      ) : (
        rapport.jours.map((j) => {
          const draft = jours[j.jour];
          const isEmpty =
            !j.contenu &&
            !j.bonsPoints &&
            !j.pointsNegatifs &&
            !j.objectifs &&
            j.images.length === 0;
          if (!editing && isEmpty) return null;
          return (
            <Card key={j.jour}>
              <CardTitle>{JOURS[j.jour]}</CardTitle>
              <div className="mt-3 flex flex-col gap-3">
                <Label>
                  {t('Notes')}
                  <div className="mt-1">
                    <BlockEditor
                      blocks={draft?.contenu ?? parseBlocks(j.contenu)}
                      onChange={(b) => updateJour(j.jour, { contenu: b })}
                      editing={editing}
                    />
                  </div>
                </Label>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Label>
                    {t('Objectives')}
                    <BulletListEditor
                      items={draft?.objectifs ?? parseList(j.objectifs)}
                      onChange={(items) => updateJour(j.jour, { objectifs: items })}
                      editing={editing}
                      tone="neutral"
                      placeholder={t('An objective…')}
                    />
                  </Label>
                  <Label>
                    {t('Good points')}
                    <BulletListEditor
                      items={draft?.bonsPoints ?? parseList(j.bonsPoints)}
                      onChange={(items) => updateJour(j.jour, { bonsPoints: items })}
                      editing={editing}
                      tone="positive"
                      placeholder={t('A good point…')}
                    />
                  </Label>
                  <Label>
                    {t('Negative points')}
                    <BulletListEditor
                      items={draft?.pointsNegatifs ?? parseList(j.pointsNegatifs)}
                      onChange={(items) => updateJour(j.jour, { pointsNegatifs: items })}
                      editing={editing}
                      tone="negative"
                      placeholder={t('A negative point…')}
                    />
                  </Label>
                </div>
                <ImageGallery
                  images={j.images}
                  editing={editing}
                  progress={uploadProgress[j.id] ?? null}
                  onUpload={(file) => handleUpload(j.id, file, j.id)}
                  onRemove={handleRemoveImage}
                />
              </div>
            </Card>
          );
        })
      )}

      <Card>
        <CardTitle>{t('Mentioned')}</CardTitle>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {mentionedUsers.length === 0 && !editing && (
            <p className="text-sm text-muted-foreground">{t('No one mentioned.')}</p>
          )}
          {mentionedUsers.map((m) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-foreground"
            >
              {m.nom}
              {editing && (
                <button
                  type="button"
                  onClick={() =>
                    setMentionedIds((prev) => {
                      const next = new Set(prev);
                      next.delete(m.id);
                      return next;
                    })
                  }
                  aria-label={`Remove ${m.nom}`}
                  className="text-muted-foreground hover:text-foreground"
                >
                  ✕
                </button>
              )}
            </span>
          ))}
        </div>
        {editing && (
          <div className="mt-2">
            <SearchableSelect
              placeholder={t('Mention someone…')}
              options={mentionOptions.map((m) => ({ value: m.id, label: m.nom }))}
              onSelect={(id) => setMentionedIds((prev) => new Set(prev).add(id))}
            />
          </div>
        )}
      </Card>
    </div>
  );
}
