'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BellIcon, BookIcon, PlugIcon } from '@/components/icons/office-icons';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { getClaudeConnections } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useI18n } from '@/lib/i18n';
import { enablePushNotifications, getPushSubscriptionState } from '@/lib/push-notifications';
import { useToast } from '@/lib/toast-context';

type Step = 'claude' | 'push' | 'docs' | null;

// « Later » sur l'annonce Claude : on la repropose une semaine plus tard, jamais une
// fois Claude connecté.
const CLAUDE_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

function claudeSnoozeKey(userId: string) {
  return `ooffix_claude_popup_snoozed_${userId}`;
}

async function shouldAnnounceClaude(userId: string): Promise<boolean> {
  const snoozedAt = Number(localStorage.getItem(claudeSnoozeKey(userId)) ?? 0);
  if (Date.now() - snoozedAt < CLAUDE_SNOOZE_MS) return false;
  try {
    const { connections } = await getClaudeConnections();
    return connections.length === 0;
  } catch {
    return false;
  }
}

function docsSeenKey(userId: string) {
  return `ooffix_docs_popup_seen_${userId}`;
}

/** Deux pop-up de bienvenue, l'un après l'autre : activer les notifs push (reproposé à
 * chaque connexion tant que ce n'est pas activé — pas de drapeau persisté, on relit
 * juste l'état réel à chaque montage), puis un pointeur vers la doc (montré une seule
 * fois, mémorisé par utilisateur dans le localStorage de l'appareil). */
export function OnboardingPopups() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { t, lang } = useI18n();
  const [step, setStep] = useState<Step>(null);
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      // Un seul pop-up par visite : l'annonce Claude passe avant les autres.
      if (pathname !== '/ai' && (await shouldAnnounceClaude(user.id))) {
        if (active) setStep('claude');
        return;
      }
      const pushState = await getPushSubscriptionState();
      if (!active) return;
      if (pushState === 'not-subscribed') {
        setStep('push');
        return;
      }
      if (!localStorage.getItem(docsSeenKey(user.id))) setStep('docs');
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user || !step) return null;

  function goToDocsOrClose() {
    if (!localStorage.getItem(docsSeenKey(user!.id))) setStep('docs');
    else setStep(null);
  }

  function dismissDocs() {
    localStorage.setItem(docsSeenKey(user!.id), '1');
    setStep(null);
  }

  async function handleEnable() {
    setEnabling(true);
    try {
      await enablePushNotifications();
      toast(t('Push notifications enabled'));
      goToDocsOrClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : t('Could not enable push notifications'), 'error');
    } finally {
      setEnabling(false);
    }
  }

  function openDocs() {
    window.open(lang === 'fr' ? '/fr/docs/getting-started' : '/docs/getting-started', '_blank', 'noopener,noreferrer');
    dismissDocs();
  }

  function snoozeClaude() {
    localStorage.setItem(claudeSnoozeKey(user!.id), String(Date.now()));
    setStep(null);
  }

  function connectClaude() {
    setStep(null);
    router.push('/ai');
  }

  if (step === 'claude') {
    return (
      <Modal onClose={snoozeClaude}>
        <div className="flex flex-col items-center gap-5 text-center">
          <div className="relative mt-2 flex h-20 w-20 items-center justify-center">
            <span className="animate-halo-pulse absolute inset-0 rounded-full bg-brand-blue/25" />
            <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-brand-blue-light">
              <BellIcon className="animate-bell-ring h-10 w-10 text-brand-blue" />
            </span>
            <span className="animate-badge-breathe absolute -right-3 -top-1 rounded-full bg-status-review px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm">
              {t('New')}
            </span>
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">{t('Connect OOffix to your AI')}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t('Just ask Claude, ChatGPT or Codex, and it creates, assigns and moves your tasks forward in OOffix. Set up in one minute.')}
            </p>
          </div>
          <div className="w-full rounded-lg border border-border bg-surface-muted px-4 py-3 text-left text-sm text-foreground">
            <span className="text-muted-foreground">{t('Try: ')} </span>
            &ldquo;{t('Create an urgent task for Marc in the Sales space, due Friday')}&rdquo;
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <Button className="flex-1" onClick={connectClaude}>
              <PlugIcon className="h-4 w-4" />
              {t('Connect now')}
            </Button>
            <Button variant="secondary" className="flex-1" onClick={snoozeClaude}>
              {t('Later')}
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  if (step === 'push') {
    return (
      <Modal onClose={goToDocsOrClose}>
        <div className="flex flex-col items-center gap-4 text-center">
          <BellIcon className="h-9 w-9 text-brand-blue" />
          <div>
            <h2 className="text-lg font-bold text-foreground">{t('Turn on push notifications')}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {t('Get notified the moment a task is assigned to you, mentioned, or waiting for your validation, even when OOffix is closed.')}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <Button className="flex-1" disabled={enabling} onClick={handleEnable}>
              {enabling ? t('Enabling…') : t('Enable notifications')}
            </Button>
            <Button variant="secondary" className="flex-1" disabled={enabling} onClick={goToDocsOrClose}>
              {t('Not now')}
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={dismissDocs}>
      <div className="flex flex-col items-center gap-4 text-center">
        <BookIcon className="h-9 w-9 text-brand-blue" />
        <div>
          <h2 className="text-lg font-bold text-foreground">{t('New here?')}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {t('Take two minutes to read the guide. It walks you through spaces, tasks and Check-In so you find your way around fast.')}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={openDocs}>
            {t('Read the guide')}
          </Button>
          <Button variant="secondary" className="flex-1" onClick={dismissDocs}>
            {t('Maybe later')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
