'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { forgotPassword } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      await forgotPassword(email);
    } finally {
      setSent(true);
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle>{t('Check your email')}</CardTitle>
          <CardDescription>
            {t('If an account exists for {email}, a reset link is on its way.', { email })}
          </CardDescription>
        </CardHeader>
        <Link href="/login">
          <Button variant="secondary" className="w-full">{t('Back to login')}</Button>
        </Link>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{t('Forgot password')}</CardTitle>
        <CardDescription>{t("We'll email you a link to reset it.")}</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Label>
          {t('Email')}
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Label>
        <Button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? t('Sending…') : t('Send reset link')}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-brand-blue hover:underline">{t('Back to login')}</Link>
      </p>
    </Card>
  );
}
