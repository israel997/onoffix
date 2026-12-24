'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { acceptInvitation, getInvitationPreview, storeTokens, type InvitationPreview } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useT } from '@/lib/i18n';

function AcceptInviteContent() {
  const t = useT();
  const router = useRouter();
  const { refresh } = useAuth();
  const token = useSearchParams().get('token');

  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreviewError('Missing invitation token.');
      return;
    }
    getInvitationPreview(token)
      .then(setPreview)
      .catch((err) => setPreviewError(err instanceof Error ? err.message : 'Invalid invitation.'));
  }, [token]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    setError(null);
    if (password !== confirmPassword) {
      setError(t('Passwords do not match'));
      return;
    }
    setLoading(true);
    try {
      const tokens = await acceptInvitation(token, password);
      storeTokens(tokens);
      await refresh();
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
      setLoading(false);
    }
  }

  if (previewError) {
    return (
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle>{t('Invitation invalid')}</CardTitle>
          <CardDescription>{previewError}</CardDescription>
        </CardHeader>
        <Link href="/login">
          <Button className="w-full">{t('Go to login')}</Button>
        </Link>
      </Card>
    );
  }

  if (!preview) {
    return (
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle>{t('Loading invitation…')}</CardTitle>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('Join {organisationNom}', { organisationNom: preview.organisationNom })}</CardTitle>
        <CardDescription>
          {t('Hi {nom}, set a password for {email} to get started.', { nom: preview.nom, email: preview.email })}
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Label>
          {t('Password')}
          <PasswordInput
            required
            minLength={8}
            pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).+"
            title={t('At least 8 characters, with an uppercase, a lowercase, a number and a special character')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Label>
        <Label>
          {t('Confirm password')}
          <PasswordInput required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
        </Label>
        {error && <p className="text-sm text-status-review">{error}</p>}
        <Button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? t('Joining…') : t('Join organisation')}
        </Button>
      </form>
    </Card>
  );
}

export default function AcceptInvitePage() {
  const t = useT();
  return (
    <Suspense fallback={<Card className="w-full max-w-sm text-center"><CardHeader><CardTitle>{t('Loading…')}</CardTitle></CardHeader></Card>}>
      <AcceptInviteContent />
    </Suspense>
  );
}
