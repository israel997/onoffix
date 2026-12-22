'use client';

import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon } from '@/components/icons/office-icons';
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

function formatDate(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Profil > Claude : comment se connecter, connexions actives, dernières actions. */
export function ClaudeConnectionCard() {
  const confirm = useConfirm();
  const toast = useToast();
  const [connections, setConnections] = useState<ClaudeConnection[] | null>(null);
  const [actions, setActions] = useState<ClaudeAction[]>([]);
  const [copied, setCopied] = useState(false);

  async function load() {
    const data = await getClaudeConnections();
    setConnections(data.connections);
    setActions(data.recentActions);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => setConnections([]));
  }, []);

  async function copyUrl() {
    await navigator.clipboard.writeText(CLAUDE_MCP_URL);
    setCopied(true);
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
    <Card className="max-w-lg">
      <CardTitle>Claude</CardTitle>
      <CardDescription>
        Manage your tasks from a conversation with Claude. Claude acts with your role, never more.
      </CardDescription>

      {connections === null ? (
        <div className="mt-4 flex flex-col gap-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : connections.length === 0 ? (
        <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm text-muted-foreground">
          <li>In Claude, open Settings, then Connectors.</li>
          <li>Choose &quot;Add custom connector&quot;, name it OOffix and paste this address:</li>
          <li className="list-none -ml-5">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2">
              <code className="min-w-0 flex-1 truncate text-xs text-foreground">{CLAUDE_MCP_URL}</code>
              <Button variant="ghost" size="sm" onClick={copyUrl} aria-label="Copy address">
                {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
              </Button>
            </div>
          </li>
          <li>Click Connect, sign in to OOffix and allow access.</li>
        </ol>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {connections.map((c) => (
            <li
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
            >
              <div className="min-w-0 text-sm">
                <p className="font-medium text-foreground">Connected to {c.clientName}</p>
                <p className="text-xs text-muted-foreground">
                  Since {formatDate(c.createdAt)}
                  {c.lastUsedAt ? `, last used ${formatDate(c.lastUsedAt)}` : ''}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => disconnect(c)}>
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}

      {actions.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-sm font-medium text-foreground">Recent actions by Claude</p>
          <ul className="flex flex-col gap-1.5">
            {actions.slice(0, 8).map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3 text-xs">
                <span className={a.success ? 'text-foreground' : 'text-status-review'}>
                  {a.summary ?? a.tool.replace(/_/g, ' ')}
                  {!a.success && ' (failed)'}
                </span>
                <span className="shrink-0 text-muted-foreground">{formatDate(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
