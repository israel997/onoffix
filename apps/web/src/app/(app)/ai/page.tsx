'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
import { cn } from '@/lib/cn';
import { useConfirm } from '@/lib/confirm-context';
import { useToast } from '@/lib/toast-context';
import { Rich, useT } from '@/lib/i18n';

type Assistant = 'claude' | 'chatgpt' | 'codex';

const TABS: { id: Assistant; label: string }[] = [
  { id: 'claude', label: 'Claude' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'codex', label: 'Codex' },
];

// La page revérifie régulièrement : elle passe seule à « Connected » quand
// l'utilisateur revient de son assistant.
const POLL_MS = 5000;

const EXAMPLES = [
  'What are my tasks for today on OOffix?',
  'Create an urgent task "Send the quote" in my Sales space, due Friday',
  'Start my task "Send the quote"',
  'Which tasks are blocked or late in my spaces?',
];

const CODEX_ADD = `codex mcp add ooffix --url ${CLAUDE_MCP_URL}`;
const CODEX_LOGIN = 'codex mcp login ooffix';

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
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold',
          done ? 'bg-status-validated text-white' : 'bg-brand-blue-light text-brand-blue',
        )}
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

/** Ligne à copier (adresse ou commande), avec un bouton Copy qui confirme. */
function CopyLine({ value, onCopied }: { value: string; onCopied?: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    onCopied?.();
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2">
      <code className="min-w-0 flex-1 truncate text-xs text-foreground">{value}</code>
      <Button size="sm" onClick={copy}>
        {copied ? <CheckIcon className="h-4 w-4" /> : <CopyIcon className="h-4 w-4" />}
        {copied ? t('Copied') : t('Copy')}
      </Button>
    </div>
  );
}

function Waiting({ name }: { name: string }) {
  const t = useT();
  return (
    <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-brand-blue">
      <span className="relative flex h-2 w-2">
        <span className="animate-halo-pulse absolute inline-flex h-full w-full rounded-full bg-brand-blue" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-blue" />
      </span>
      {t('Waiting for {name}. This page updates by itself.', { name })}
    </p>
  );
}

function ClaudeSteps() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);
  return (
    <ol className="flex flex-col gap-5">
      <Step n={1} title={t('Copy your OOffix address')} done={copied}>
        <CopyLine value={CLAUDE_MCP_URL} onCopied={() => setCopied(true)} />
      </Step>
      <Step n={2} title={t('Add OOffix in Claude')} done={copied && opened}>
        <ol className="mb-3 flex list-[lower-alpha] flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            <Rich text={t('In the left menu of Claude, click **Plug-ins**')} />
          </li>
          <li>
            <Rich text={t('Click **Add** (top right), then **Custom connector**')} />
          </li>
          <li>
            <Rich text={t('Paste the address, name it **OOffix**, leave the rest as is and click **Add**')} />
          </li>
        </ol>
        <a href="https://claude.ai" target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)}>
          <Button variant="secondary" size="sm">
            {t('Open Claude in a new tab')}
          </Button>
        </a>
      </Step>
      <Step n={3} title={t('Click "Connect" in Claude, then "Allow" on OOffix')}>
        <p className="text-sm text-muted-foreground">
          {t('Sign in to OOffix if asked. After Allow you go straight back to Claude, already connected.')}
        </p>
        <Waiting name="Claude" />
      </Step>
    </ol>
  );
}

function ChatGptSteps() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);
  return (
    <ol className="flex flex-col gap-5">
      <Step n={1} title={t('Copy your OOffix address')} done={copied}>
        <CopyLine value={CLAUDE_MCP_URL} onCopied={() => setCopied(true)} />
      </Step>
      <Step n={2} title={t('Add OOffix in ChatGPT')} done={copied && opened}>
        <ol className="mb-3 flex list-[lower-alpha] flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            <Rich text={t('In ChatGPT, open **Settings**, then **Apps**')} />
          </li>
          <li>
            <Rich text={t('In **Advanced settings**, turn on **Developer mode**')} />
          </li>
          <li>
            <Rich
              text={t(
                'Click **Create app**, name it **OOffix**, paste the address as the MCP server URL, choose **OAuth** and click **Create**',
              )}
            />
          </li>
        </ol>
        <a href="https://chatgpt.com" target="_blank" rel="noopener noreferrer" onClick={() => setOpened(true)}>
          <Button variant="secondary" size="sm">
            {t('Open ChatGPT in a new tab')}
          </Button>
        </a>
      </Step>
      <Step n={3} title={t('Sign in to OOffix and click "Allow"')}>
        <p className="text-sm text-muted-foreground">
          <Rich text={t('Then, in a chat, pick OOffix from the **+** menu to use it.')} />
        </p>
        <Waiting name="ChatGPT" />
      </Step>
    </ol>
  );
}

function CodexSteps() {
  const t = useT();
  const [added, setAdded] = useState(false);
  const [logged, setLogged] = useState(false);
  return (
    <ol className="flex flex-col gap-5">
      <Step n={1} title={t('Add OOffix to Codex: run this in your terminal')} done={added}>
        <CopyLine value={CODEX_ADD} onCopied={() => setAdded(true)} />
      </Step>
      <Step n={2} title={t('Sign in: run this, then click Allow in the browser')} done={logged}>
        <CopyLine value={CODEX_LOGIN} onCopied={() => setLogged(true)} />
      </Step>
      <Step n={3} title={t('Ask Codex')}>
        <p className="text-sm text-muted-foreground">
          <Rich
            text={t(
              'For example: **"List my OOffix tasks"**. Works in the Codex CLI, the IDE extension and the Codex app, which share the same settings.',
            )}
          />
        </p>
        <Waiting name="Codex" />
      </Step>
    </ol>
  );
}

export default function ConnectAiPage() {
  const t = useT();
  const confirm = useConfirm();
  const toast = useToast();
  const [connections, setConnections] = useState<ClaudeConnection[] | null>(null);
  const [actions, setActions] = useState<ClaudeAction[]>([]);
  const [tab, setTab] = useState<Assistant>('claude');
  const previousCount = useRef<number | null>(null);

  const load = useCallback(async () => {
    const data = await getClaudeConnections();
    setConnections(data.connections);
    setActions(data.recentActions);
    if (previousCount.current !== null && data.connections.length > previousCount.current) {
      toast(t('{name} is connected', { name: data.connections[0]?.clientName ?? t('Your assistant') }));
    }
    previousCount.current = data.connections.length;
  }, [toast, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => setConnections([]));
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') load().catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  async function disconnect(connection: ClaudeConnection) {
    const ok = await confirm({
      title: t('Disconnect {name}?', { name: connection.clientName }),
      description: t('{name} will lose access to OOffix right away. You can connect again later.', {
        name: connection.clientName,
      }),
      confirmLabel: t('Disconnect'),
      danger: true,
    });
    if (!ok) return;
    try {
      await revokeClaudeConnection(connection.id);
      toast(t('{name} disconnected', { name: connection.clientName }));
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Something went wrong'), 'error');
    }
  }

  const connected = !!connections && connections.length > 0;

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Breadcrumbs items={[{ label: t('Dashboard'), href: '/dashboard' }, { label: t('Connect to AI') }]} />
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-foreground">
          <PlugIcon className="h-6 w-6 text-brand-blue" />
          {t('Connect to AI')}
          {connected && <Badge tone="validated">{t('Connected')}</Badge>}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('Ask Claude, ChatGPT or Codex to create, assign and move your tasks forward, right from a conversation. One connection covers all your organisations, and the assistant acts with your role, never more.')}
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
      ) : (
        <>
          {connected && (
            <Card>
              <div className="flex items-start gap-3">
                <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-status-validated" />
                <div className="min-w-0 flex-1">
                  <CardTitle>{t('Connected assistants')}</CardTitle>
                  <ul className="mt-3 flex flex-col gap-2">
                    {connections.map((c) => (
                      <li
                        key={c.id}
                        className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 text-sm">
                          <p className="font-medium text-foreground">{c.clientName}</p>
                          <p className="text-xs text-muted-foreground">
                            {t('Since {date}', { date: formatDate(c.createdAt) })}
                            {c.lastUsedAt ? t(', last used {date}', { date: formatDate(c.lastUsedAt) }) : ''}
                          </p>
                        </div>
                        <Button variant="danger" size="sm" onClick={() => disconnect(c)}>
                          {t('Disconnect')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm font-medium text-foreground">{t('Try asking:')}</p>
                  <ul className="mt-2 flex flex-col gap-2">
                    {EXAMPLES.map((example) => (
                      <li
                        key={example}
                        className="rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground"
                      >
                        {t(example)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <CardTitle>{connected ? t('Connect another assistant') : t('Connect in 3 steps')}</CardTitle>
            <CardDescription className="mt-1">
              {t('Takes one minute. Pick the assistant you use.')}
            </CardDescription>
            <div role="tablist" className="mt-4 inline-flex rounded-lg border border-border bg-surface-muted p-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
                    tab === t.id
                      ? 'bg-surface text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {tab === 'claude' && t('Needs a paid Claude plan (Pro, Max, Team or Enterprise).')}
              {tab === 'chatgpt' &&
                t('Needs a paid ChatGPT plan with Developer mode. Menu names can change slightly in ChatGPT.')}
              {tab === 'codex' && t('Needs the Codex CLI installed and signed in.')}
            </p>
            <div className="mt-5">
              {tab === 'claude' && <ClaudeSteps />}
              {tab === 'chatgpt' && <ChatGptSteps />}
              {tab === 'codex' && <CodexSteps />}
            </div>
          </Card>

          {actions.length > 0 && (
            <Card>
              <CardTitle>{t('Recent actions by your assistants')}</CardTitle>
              <ul className="mt-3 flex flex-col gap-2">
                {actions.map((a) => (
                  <li key={a.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={a.success ? 'text-foreground' : 'text-status-review'}>
                      {a.summary ?? a.tool.replace(/_/g, ' ')}
                      {!a.success && t(' (failed)')}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDate(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
