'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { GoogleButton } from '@/components/auth/google-button';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import {
  isNeedsOrganisationSelection,
  isNeedsVerification,
  login,
  storeTokens,
  type OrganisationOption,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { consumeAfterLogin, isConnectingClaude } from '@/lib/after-login';
import { useT } from '@/lib/i18n';

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  const { refresh } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organisations, setOrganisations] = useState<OrganisationOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [forClaude, setForClaude] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForClaude(isConnectingClaude());
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await login({ email, password });
      if (isNeedsVerification(result)) {
        router.push(`/verify-otp?email=${encodeURIComponent(result.email)}&resend=1`);
        return;
      }
      if (isNeedsOrganisationSelection(result)) {
        setOrganisations(result.organisations);
        return;
      }
      storeTokens(result);
      await refresh();
      router.push(consumeAfterLogin());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Invalid credentials'));
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectOrganisation(organisationId: string) {
    setError(null);
    setLoading(true);
    try {
      const result = await login({ email, password, organisationId });
      if (isNeedsVerification(result)) {
        router.push(`/verify-otp?email=${encodeURIComponent(result.email)}&resend=1`);
        return;
      }
      if (isNeedsOrganisationSelection(result)) return;
      storeTokens(result);
      await refresh();
      router.push(consumeAfterLogin());
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setLoading(false);
    }
  }

  if (organisations) {
    return (
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{t('Choose an organisation')}</CardTitle>
          <CardDescription>{t('Your account belongs to more than one.')}</CardDescription>
        </CardHeader>
        <div className="flex flex-col gap-2">
          {organisations.map((org) => (
            <button
              key={org.id}
              disabled={loading}
              onClick={() => handleSelectOrganisation(org.id)}
              className="flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-surface-muted disabled:opacity-50"
            >
              {org.nom}
            </button>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-status-review">{error}</p>}
        <Button
          variant="ghost"
          size="sm"
          className="mt-4 w-fit"
          onClick={() => {
            setOrganisations(null);
            setError(null);
          }}
        >
          {t('Back')}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{forClaude ? t('Log in to connect your AI') : t('Log in')}</CardTitle>
        <CardDescription>
          {forClaude
            ? t('Sign in to OOffix, then allow your assistant. You will go straight back to it.')
            : t('Welcome back to your office.')}
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Label>
          {t('Email')}
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Label>
        <Label>
          {t('Password')}
          <PasswordInput required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Label>
        <Link href="/forgot-password" className="-mt-2 text-sm text-brand-blue hover:underline">
          {t('Forgot password?')}
        </Link>
        {error && <p className="text-sm text-status-review">{error}</p>}
        <Button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? t('Logging in…') : t('Log in')}
        </Button>
      </form>
      <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        {t('or')}
        <div className="h-px flex-1 bg-border" />
      </div>
      <div className="mt-4">
        <GoogleButton />
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t('No organisation yet?')}{' '}
        <Link href="/register" className="font-medium text-brand-blue hover:underline">
          {t('Create one')}
        </Link>
      </p>
    </Card>
  );
}
