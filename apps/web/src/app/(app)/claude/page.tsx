'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircleIcon, CheckIcon, CopyIcon, PlugIcon } from '@/components/icons/office-icons';
import { Badge } from '@/components/ui/badge';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CLAUDE_MCP_URL,
  getClaudeConnections,
  revokeClaudeConnection,
  type ClaudeAction,
  type ClaudeConnection,
} from '@/lib/api';
import { useConfirm } from '@/lib/confirm-context';
import { useToast } from '@/lib/toast-context';

const CLAUDE_URL = 'https://claude.ai';
// Tant que la connexion n'est pas faite, on revérifie : la page passe toute seule à
// « Connected » quand l'utilisateur revient de Claude.
const POLL_MS = 5000;

const EXAMPLES = [
  'What are my tasks for today on OOffix?',
  'Create an urgent task "Send the quote" in my Sales space, due Friday',
  'Start my task "Send the quote"',
  'Which tasks are blocked or late in my spaces?',
];

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function Step({
  n,
  title,
  done = false,
  children,
}: {
  n: number;
  title: string;
  done?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span
        className={
          done
            ? 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-status-validated text-white'
            : 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-blue-light text-sm font-bold text-brand-blue'
        }
      >
        {done ? <CheckIcon className="h-4 w-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {children && <div className="mt-2">{children}</div>}
      </div>
    </li>
  );
}

export default function ConnectClaudePage() {
  const confirm = useConfirm();
  const toast = useToast();
  const [connections, setConnections] = useState<ClaudeConnection[] | null>(null);
  const [actions, setActions] = useState<ClaudeAction[]>([]);
  const [copied, setCopied] = useState(false);
  const [copiedOnce, setCopiedOnce] = useState(false);
  const [openedClaude, setOpenedClaude] = useState(false);

  const load = useCallback(async () => {
    const data = await getClaudeConnections();
    setConnections(data.connections);
    setActions(data.recentActions);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => setConnections([]));
  }, [load]);

  const connected = !!connections && connections.length > 0;

  useEffect(() => {
    if (connections === null || connected) return;
    const id = setInterval(() => {
      load().catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [connections, connected, load]);

  async function copyUrl() {
    await navigator.clipboard.writeText(CLAUDE_MCP_URL);
    setCopied(true);
    setCopiedOnce(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function disconnect(connection: ClaudeConnection) {
    const ok = await confirm({
      title: 'Disconnect Claude?',
      description: 'Claude will lose access to OOffix right away. You can connect again later.',
      confirmLabel: 'Disconnect',
      danger: true,
    });
    if (!ok) return;
    try {
      await revokeClaudeConnection(connection.id);
      toast('Claude disconnected');
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Something went wrong', 'error');
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Breadcrumbs
        items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Connect to Claude' }]}
      />
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-foreground">
          <PlugIcon className="h-6 w-6 text-brand-blue" />
          Connect to Claude
          {connected && <Badge tone="validated">Connected</Badge>}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ask Claude to create, assign and move your tasks forward, right from a conversation.
          Claude acts with your role, never more.
        </p>
      </div>

      {connections === null ? (
        <Card>
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </Card>
      ) : !connected ? (
        <Card>
          <CardTitle>Connect in 3 steps</CardTitle>
          <CardDescription className="mt-1">
            Takes one minute. You need a paid Claude plan (Pro, Max, Team or Enterprise).
          </CardDescription>
          <ol className="mt-5 flex flex-col gap-5">
            <Step n={1} title="Copy your OOffix address" done={copiedOnce}>
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2">
                <code className="min-w-0 flex-1 truncate text-xs text-foreground">
                  {CLAUDE_MCP_URL}
                </code>
                <Button size="sm" onClick={copyUrl}>
                  {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </Step>
            <Step n={2} title="Add OOffix in Claude" done={openedClaude && copiedOnce}>
              <ol className="mb-3 flex list-[lower-alpha] flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
                <li>
                  In the left menu of Claude, click{' '}
                  <span className="font-medium text-foreground">Plug-ins</span>
                </li>
                <li>
                  Click <span className="font-medium text-foreground">Add</span> (top right), then{' '}
                  <span className="font-medium text-foreground">Custom connector</span>
                </li>
                <li>
                  Paste the address, name it{' '}
                  <span className="font-medium text-foreground">OOffix</span>, leave the rest as is
                  and click <span className="font-medium text-foreground">Add</span>
                </li>
              </ol>
              <a
                href={CLAUDE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpenedClaude(true)}
              >
                <Button variant="secondary" size="sm">
                  Open Claude in a new tab
                </Button>
              </a>
            </Step>
            <Step n={3} title='Click "Connect" in Claude, then "Allow" on OOffix'>
              <p className="text-sm text-muted-foreground">
                Sign in to OOffix if asked. After Allow you go straight back to Claude, already
                connected.
              </p>
              <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-brand-blue">
                <span className="relative flex h-2 w-2">
                  <span className="animate-halo-pulse absolute inline-flex h-full w-full rounded-full bg-brand-blue" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-blue" />
                </span>
                Waiting for Claude. This page updates by itself.
              </p>
            </Step>
          </ol>
        </Card>
      ) : (
        <>
          <Card>
            <div className="flex items-start gap-3">
              <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-status-validated" />
              <div>
                <CardTitle>Claude is connected</CardTitle>
                <CardDescription className="mt-1">
                  Open a conversation in Claude and try one of these:
                </CardDescription>
              </div>
            </div>
            <ul className="mt-4 flex flex-col gap-2">
              {EXAMPLES.map((example) => (
                <li
                  key={example}
                  className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground"
                >
                  {example}
                </li>
              ))}
            </ul>
          </Card>

          {actions.length > 0 && (
            <Card>
              <CardTitle>Recent actions by Claude</CardTitle>
              <ul className="mt-3 flex flex-col gap-2">
                {actions.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={a.success ? 'text-foreground' : 'text-status-review'}>
                      {a.summary ?? a.tool.replace(/_/g, ' ')}
                      {!a.success && ' (failed)'}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDate(a.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardTitle>Connection</CardTitle>
            <ul className="mt-3 flex flex-col gap-2">
              {connections.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-foreground">Connected to {c.clientName}</p>
                    <p className="text-xs text-muted-foreground">
                      Since {formatDate(c.createdAt)}
                      {c.lastUsedAt ? `, last used ${formatDate(c.lastUsedAt)}` : ''}
                    </p>
                  </div>
                  <Button variant="danger" size="sm" onClick={() => disconnect(c)}>
                    Disconnect
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
