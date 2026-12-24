'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { CheckCircleIcon, CheckIcon } from '@/components/icons/office-icons';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loading } from '@/components/ui/loading';
import {
  decideOAuth,
  describeOAuthClient,
  getMyOrganisations,
  getStoredTokens,
  type MyOrganisation,
} from '@/lib/api';
import { rememberAfterLogin } from '@/lib/after-login';
import { useT } from '@/lib/i18n';

const CAN_DO = [
  'See your spaces, their members and tasks',
  'Create tasks and change their title, priority or due date',
  'Assign tasks, if you are a manager',
  'Start, pause and declare your tasks done, and report blockers',
  'Review declared tasks, if you are a manager',
];

const CANNOT_DO =
  'It cannot delete anything, manage members, change settings or read your chats.';

function AuthorizeContent() {
  const params = useSearchParams();
  const t = useT();
  const clientId = params.get('client_id') ?? '';
  const redirectUri = params.get('redirect_uri') ?? '';

  const [clientName, setClientName] = useState<string | null>(null);
  const [organisations, setOrganisations] = useState<MyOrganisation[]>([]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!getStoredTokens()) {
      // Pas connecté : on revient ici après la connexion (OTP et Google compris).
      rememberAfterLogin(`${window.location.pathname}${window.location.search}`);
      window.location.replace('/login');
      return;
    }
    if (!clientId || !redirectUri || params.get('response_type') !== 'code') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError(t('This connection link is incomplete. Start again from your AI assistant.'));
      return;
    }
    Promise.all([describeOAuthClient(clientId, redirectUri), getMyOrganisations()])
      .then(([client, orgs]) => {
        setClientName(client.clientName);
        setOrganisations(orgs);
      })
      .catch((err) => setError(err instanceof Error ? err.message : t('Something went wrong')));
  }, [clientId, redirectUri, params, t]);

  async function decide(approve: boolean) {
    setSubmitting(true);
    setError(null);
    try {
      const { redirectUrl } = await decideOAuth({
        clientId,
        redirectUri,
        state: params.get('state') ?? undefined,
        codeChallenge: params.get('code_challenge') ?? undefined,
        codeChallengeMethod: params.get('code_challenge_method') ?? undefined,
        scope: params.get('scope') ?? undefined,
        resource: params.get('resource') ?? undefined,
        approve,
      });
      if (approve) {
        // Un temps d'arrêt visible : l'utilisateur sait que c'est fait avant de
        // revenir dans Claude, au lieu d'avoir l'impression d'une boucle.
        setDone(true);
        setTimeout(() => window.location.assign(redirectUrl), 1500);
      } else {
        window.location.assign(redirectUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Something went wrong'));
      setSubmitting(false);
    }
  }

  if (error) {
    return (
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle>{t('Connection not possible')}</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (done) {
    return (
      <Card className="w-full max-w-md text-center">
        <div className="flex flex-col items-center gap-3 py-2">
          <CheckCircleIcon className="h-12 w-12 text-status-validated" />
          <CardTitle>{t('OOffix is connected to {name}', { name: clientName ?? '' })}</CardTitle>
          <CardDescription>
            {t('Taking you back to {name}. You can start asking right away.', { name: clientName ?? '' })}
          </CardDescription>
        </div>
      </Card>
    );
  }

  if (!clientName) {
    return <Loading />;
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{t('Connect OOffix to {name}', { name: clientName })}</CardTitle>
        <CardDescription>
          {t('{name} is asking to work in OOffix on your behalf. It acts with your role, never more.', {
            name: clientName,
          })}
        </CardDescription>
      </CardHeader>

      {organisations.length > 0 && (
        <p className="mb-5 rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground">
          {organisations.length > 1 ? t('Access to all your organisations: ') : t('Organisation: ')}
          <span className="font-medium">{organisations.map((o) => o.nom).join(', ')}</span>
        </p>
      )}

      <p className="mb-2 text-sm font-medium">{t('{name} will be able to:', { name: clientName })}</p>
      <ul className="mb-4 flex flex-col gap-2">
        {CAN_DO.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-status-validated" />
            {t(item)}
          </li>
        ))}
      </ul>
      <p className="mb-6 text-sm text-muted-foreground">{t(CANNOT_DO)}</p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={submitting} onClick={() => decide(false)}>
          {t('Cancel')}
        </Button>
        <Button disabled={submitting} onClick={() => decide(true)}>
          {submitting ? t('Connecting...') : t('Allow')}
        </Button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        {t('You can disconnect {name} at any time from "Connect to AI" in the sidebar.', { name: clientName })}
      </p>
    </Card>
  );
}

export default function AuthorizePage() {
  return (
    <Suspense fallback={<Loading />}>
      <AuthorizeContent />
    </Suspense>
  );
}
