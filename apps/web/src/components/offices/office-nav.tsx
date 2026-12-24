'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { KeyIcon } from '@/components/icons/office-icons';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

export function OfficeNav({ bureauId, showSettings }: { bureauId: string; showSettings: boolean }) {
  const t = useT();
  const pathname = usePathname();

  const overviewHref = `/spaces/${bureauId}`;
  const items = [
    { label: t('Overview'), href: overviewHref },
    { label: t('Organizer'), href: `/spaces/${bureauId}/organizer` },
    { label: t('Tasks'), href: `/spaces/${bureauId}/tasks` },
    ...(showSettings ? [{ label: t('Check-In'), href: `/spaces/${bureauId}/check-in` }] : []),
    ...(showSettings ? [{ label: t('Settings'), href: `/spaces/${bureauId}/settings`, icon: KeyIcon }] : []),
  ];

  return (
    <div className="flex gap-1 overflow-x-auto border-b border-border">
      {items.map((item) => {
        const active =
          item.href === overviewHref ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'border-brand-blue text-brand-blue'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {item.icon && <item.icon className="h-3.5 w-3.5" />}
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
