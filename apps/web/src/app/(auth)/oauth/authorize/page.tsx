'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { CheckIcon } from '@/components/icons/office-icons';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Loading } from '@/components/ui/loading';
import {
  decideOAuth,
  describeOAuthClient,
  getMyOrganisations,
  getStoredTokens,
  type MyOrganisation,
} from '@/lib/api';
import { rememberAfterLogin } from '@/lib/after-login';

const CAN_DO = [
  'See your spaces, their members and tasks',
  'Create tasks and change their title, priority or due date',
  'Assign tasks, if you are a manager',
  'Start, pause and declare your tasks done, and report blockers',
  'Review declared tasks, if you are a manager',
];

const CANNOT_DO = 'Claude cannot delete anything, manage members, change settings or read your chats.';

function AuthorizeContent() {
  const params = useSearchParams();
  const clientId = params.get('client_id') ?? '';
  const redirectUri = params.get('redirect_uri') ?? '';

  const [clientName, setClientName] = useState<string | null>(null);
  const [organisations, setOrganisations] = useState<MyOrganisation[]>([]);
  const [organisationId, setOrganisationId] = useState('');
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
      setError('This connection link is incomplete. Start again from Claude.');
      return;
    }
    Promise.all([describeOAuthClient(clientId, redirectUri), getMyOrganisations()])
      .then(([client, orgs]) => {
        setClientName(client.clientName);
        setOrganisations(orgs);
        setOrganisationId(orgs.find((o) => o.current)?.id ?? orgs[0]?.id ?? '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Something went wrong'));
  }, [clientId, redirectUri, params]);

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
        organisationId: organisationId || undefined,
        approve,
      });
      window.location.assign(redirectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setSubmitting(false);
    }
  }

  if (error) {
    return (
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle>Connection not possible</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!clientName) {
    return <Loading />;
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Connect OOffix to Claude</CardTitle>
        <CardDescription>
          {clientName} is asking to work in OOffix on your behalf. It acts with your role, never
          more.
        </CardDescription>
      </CardHeader>

      {organisations.length > 1 && (
        <div className="mb-5 flex flex-col gap-1.5">
          <Label htmlFor="organisation">Organisation</Label>
          <select
            id="organisation"
            value={organisationId}
            onChange={(e) => setOrganisationId(e.target.value)}
            className="h-10 rounded-lg border border-border bg-surface px-3 text-sm"
          >
            {organisations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nom}
              </option>
            ))}
          </select>
        </div>
      )}

      <p className="mb-2 text-sm font-medium">Claude will be able to:</p>
      <ul className="mb-4 flex flex-col gap-2">
        {CAN_DO.map((item) => (
          <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
            <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-status-validated" />
            {item}
          </li>
        ))}
      </ul>
      <p className="mb-6 text-sm text-muted-foreground">{CANNOT_DO}</p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={submitting} onClick={() => decide(false)}>
          Cancel
        </Button>
        <Button disabled={submitting} onClick={() => decide(true)}>
          {submitting ? 'Connecting...' : 'Allow'}
        </Button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        You can disconnect Claude at any time from &quot;Connect to Claude&quot; in the sidebar.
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
