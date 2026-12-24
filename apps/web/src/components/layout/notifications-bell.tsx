'use client';

import { Loading } from '@/components/ui/loading';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MailIcon, MailOpenIcon } from '@/components/icons/office-icons';
import {
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  markNotificationAsUnread,
  type AppNotification,
} from '@/lib/api';
import { cn } from '@/lib/cn';
import { useToast } from '@/lib/toast-context';
import { useT } from '@/lib/i18n';

const POLL_INTERVAL_MS = 20_000;

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString([], {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationsBell() {
  const t = useT();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[] | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await listNotifications();
      setNotifications(data);

      if (seenIdsRef.current === null) {
        // Premier chargement : on mémorise l'existant sans notifier, pour ne pas
        // spammer un toast par notification déjà là au montage.
        seenIdsRef.current = new Set(data.map((n) => n.id));
      } else {
        const nouvelles = data.filter((n) => !n.lue && !seenIdsRef.current!.has(n.id));
        for (const n of nouvelles) {
          toast(n.message);
        }
        seenIdsRef.current = new Set(data.map((n) => n.id));
      }
    } catch {
      // silencieux — la cloche n'est pas critique
    }
  }, [toast]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleToggle() {
    setOpen((v) => !v);
  }

  async function handleMarkAllAsRead() {
    await markAllNotificationsAsRead();
    setNotifications((prev) => prev?.map((n) => ({ ...n, lue: true })) ?? null);
  }

  async function handleMarkAsRead(notification: AppNotification) {
    if (notification.lue) return;
    setNotifications(
      (prev) => prev?.map((n) => (n.id === notification.id ? { ...n, lue: true } : n)) ?? null,
    );
    await markNotificationAsRead(notification.id);
  }

  async function handleToggleRead(notification: AppNotification) {
    const lue = !notification.lue;
    setNotifications((prev) => prev?.map((n) => (n.id === notification.id ? { ...n, lue } : n)) ?? null);
    if (lue) await markNotificationAsRead(notification.id);
    else await markNotificationAsUnread(notification.id);
  }

  const unreadCount = notifications?.filter((n) => !n.lue).length ?? 0;
  const preview = notifications?.slice(0, 5) ?? null;

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={handleToggle}
        className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-muted"
        aria-label={t('Notifications')}
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-foreground">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.5c0 .7-.28 1.37-.78 1.87L4 15.6c-.9.9-.26 2.4 1 2.4h14c1.26 0 1.9-1.5 1-2.4l-1.22-1.23A2.65 2.65 0 0 1 18 12.5V9a6 6 0 0 0-6-6Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M9.5 20a2.5 2.5 0 0 0 5 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-review px-1 text-[10px] font-semibold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-10 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1 shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-sm font-medium text-foreground">{t('Notifications')}</p>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllAsRead}
                className="text-xs font-medium text-brand-blue hover:underline"
              >
                {t('Mark all as read')}
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {preview === null ? (
              <Loading className="px-3 py-4 text-sm" />
            ) : preview.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted-foreground">{t('No notifications yet.')}</p>
            ) : (
              preview.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleMarkAsRead(n)}
                  className={cn(
                    'flex items-center justify-between gap-2 border-l-4 py-1.5 pl-2 pr-2 text-sm hover:bg-surface-muted',
                    !n.lue ? 'border-brand-blue bg-brand-blue-light' : 'border-transparent',
                  )}
                >
                  <div className="min-w-0">
                    <p className={cn('line-clamp-1 text-foreground', !n.lue && 'font-semibold')}>{n.message}</p>
                    <p className="text-xs text-muted-foreground">{formatWhen(n.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {n.lien && (
                      <Link
                        href={n.lien}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleMarkAsRead(n);
                          setOpen(false);
                        }}
                        className="whitespace-nowrap text-xs font-medium text-brand-blue hover:underline"
                      >
                        {t('View →')}
                      </Link>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleRead(n);
                      }}
                      aria-label={n.lue ? t('Mark as unread') : t('Mark as read')}
                      title={n.lue ? t('Mark as unread') : t('Mark as read')}
                      className={cn(n.lue ? 'text-muted-foreground hover:text-foreground' : 'text-brand-blue')}
                    >
                      {n.lue ? <MailOpenIcon className="h-4 w-4" /> : <MailIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-border px-3 py-2 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-brand-blue hover:underline"
            >
              {t('View all')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
