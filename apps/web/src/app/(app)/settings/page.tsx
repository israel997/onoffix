'use client';

import { PageSkeleton } from '@/components/ui/skeleton';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MasterKeyIcon } from '@/components/icons/office-icons';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UploadProgress } from '@/components/ui/upload-progress';
import {
  clearTokens,
  deleteOrganisation,
  getOrganisation,
  removeOrganisationLogo,
  resolveAssetUrl,
  updateOrganisation,
  uploadOrganisationLogo,
  type Organisation,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCached, setCached } from '@/lib/page-cache';
import { useT } from '@/lib/i18n';

const ORG_SETTINGS_CACHE_KEY = 'org-settings';

export default function OrganisationSettingsPage() {
  const t = useT();
  const router = useRouter();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cached = getCached<Organisation>(ORG_SETTINGS_CACHE_KEY);
  const [organisation, setOrganisation] = useState<Organisation | null>(cached ?? null);
  const [nom, setNom] = useState(cached?.nom ?? '');

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    const data = await getOrganisation();
    setOrganisation(data);
    setNom(data.nom);
    setCached(ORG_SETTINGS_CACHE_KEY, data);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const isAdmin = user?.roleGlobal === 'ADMIN';
  const isOwner = !!user && !!organisation && user.id === organisation.proprietaireId;

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      const updated = await updateOrganisation({ nom });
      setOrganisation(updated);
      setCached(ORG_SETTINGS_CACHE_KEY, updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setError(null);
    try {
      const updated = await uploadOrganisationLogo(file);
      setOrganisation(updated);
      setCached(ORG_SETTINGS_CACHE_KEY, updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Upload failed'));
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleRemoveLogo() {
    setUploadingLogo(true);
    try {
      const updated = await removeOrganisationLogo();
      setOrganisation(updated);
      setCached(ORG_SETTINGS_CACHE_KEY, updated);
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleDelete() {
    if (!organisation) return;
    if (
      !confirm(
        `Delete "${organisation.nom}"? This permanently removes every space, project, task and account in it. This cannot be undone.`,
      )
    )
      return;
    setDeleting(true);
    try {
      await deleteOrganisation();
      clearTokens();
      router.push('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
      setDeleting(false);
    }
  }

  if (!organisation) return <PageSkeleton />;

  if (!isAdmin) {
    return <p className="text-sm text-muted-foreground">{t('You don\'t have access to this page.')}</p>;
  }

  const logoSrc = resolveAssetUrl(organisation.logoUrl);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Organisation settings') }]} />
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-foreground">
          <MasterKeyIcon className="h-6 w-6 text-brand-blue" />
          {t('Organisation settings')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{organisation.nom}</p>
      </div>

      <Card>
        <CardTitle>{t('Logo')}</CardTitle>
        <CardDescription className="mt-1">{t('Shown across the app and on the sidebar.')}</CardDescription>
        <div className="mt-4 flex items-center gap-4">
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt={organisation.nom} className="h-16 w-16 rounded-xl object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-surface-muted text-xs text-muted-foreground">
              {t('No logo')}
            </div>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={uploadingLogo}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingLogo ? t('Uploading…') : t('Upload logo')}
            </Button>
            {logoSrc && (
              <Button type="button" variant="ghost" size="sm" disabled={uploadingLogo} onClick={handleRemoveLogo}>
                {t('Remove')}
              </Button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleLogoChange}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t('PNG, JPEG or WebP, up to 2MB.')}</p>
        <UploadProgress active={uploadingLogo} />
      </Card>

      <Card>
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <Label>
            {t('Organisation name')}
            <Input required value={nom} onChange={(e) => setNom(e.target.value)} />
          </Label>

          {error && <p className="text-sm text-status-review">{error}</p>}
          {saved && <p className="text-sm text-status-validated">{t('Settings saved.')}</p>}
          <Button type="submit" disabled={saving} className="w-fit">
            {saving ? t('Saving…') : t('Save changes')}
          </Button>
        </form>
      </Card>

      {isOwner && (
        <Card className="border-status-review/30">
          <CardTitle className="text-status-review">{t('Danger zone')}</CardTitle>
          <CardDescription className="mt-1">
            {t('Deleting the organisation removes every space, project, task and account permanently.')}
          </CardDescription>
          <Button variant="danger" className="mt-4 w-fit" disabled={deleting} onClick={handleDelete}>
            {deleting ? t('Deleting…') : t('Delete this organisation')}
          </Button>
        </Card>
      )}
    </div>
  );
}
