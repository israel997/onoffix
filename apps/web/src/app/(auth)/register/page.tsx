'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { GoogleButton } from '@/components/auth/google-button';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { registerOrganisation } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function RegisterPage() {
  const t = useT();
  const router = useRouter();
  const [organisationNom, setOrganisationNom] = useState('');
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError(t('Passwords do not match'));
      return;
    }
    setLoading(true);
    try {
      await registerOrganisation({ organisationNom, nom, email, password });
      router.push(`/verify-otp?email=${encodeURIComponent(email)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('Create your organisation')}</CardTitle>
        <CardDescription>{t('Set up OOffix for your team in a minute.')}</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Label>
          {t('Organisation name')}
          <Input required value={organisationNom} onChange={(e) => setOrganisationNom(e.target.value)} />
        </Label>
        <Label>
          {t('Your name')}
          <Input required value={nom} onChange={(e) => setNom(e.target.value)} />
        </Label>
        <Label>
          {t('Email')}
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Label>
        <Label>
          {t('Password')}
          <PasswordInput
            required
            minLength={8}
            pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).+"
            title={t('At least 8 characters, with an uppercase letter, a lowercase letter, a number and a special character')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            {t('At least 8 characters, with an uppercase, a lowercase, a number and a special character.')}
          </span>
        </Label>
        <Label>
          {t('Confirm password')}
          <PasswordInput
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </Label>
        {error && <p className="text-sm text-status-review">{error}</p>}
        <Button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? t('Creating…') : t('Create organisation')}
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
        {t('Already have an account?')}{' '}
        <Link href="/login" className="font-medium text-brand-blue hover:underline">
          {t('Log in')}
        </Link>
      </p>
    </Card>
  );
}
