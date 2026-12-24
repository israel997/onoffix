'use client';

import Link from 'next/link';
import { StairsIcon } from '@/components/icons/office-icons';
import { useT } from '@/lib/i18n';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const t = useT();
  return (
    <nav aria-label={t('Breadcrumb')} className="mb-4 flex items-center gap-1.5 text-sm text-muted-foreground">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <span key={`${item.label}-${index}`} className="flex items-center gap-1.5">
            {index > 0 && <StairsIcon className="h-3 w-3 text-muted-foreground/60" aria-hidden />}
            {item.href && !isLast ? (
              <Link href={item.href} className="text-brand-blue hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? 'font-medium text-foreground' : ''}>{item.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
