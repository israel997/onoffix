'use client';

import { cn } from '@/lib/cn';
import { useI18n, type Lang } from '@/lib/i18n';

const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: 'en', label: 'EN', name: 'English' },
  { id: 'fr', label: 'FR', name: 'Français' },
];

/** Bascule EN | FR, à côté de la cloche (desktop et mobile). */
export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useI18n();
  return (
    <div
      role="group"
      aria-label="Language"
      className={cn('inline-flex rounded-lg border border-border bg-surface-muted p-0.5', className)}
    >
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          title={l.name}
          aria-pressed={lang === l.id}
          onClick={() => setLang(l.id)}
          className={cn(
            'rounded-md px-2 py-1 text-xs font-semibold transition-colors',
            lang === l.id ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
