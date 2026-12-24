'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { useT } from '@/lib/i18n';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useT();
  useEffect(() => {
     
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4">
      <Card className="max-w-sm text-center">
        <p className="text-5xl font-bold text-status-review">500</p>
        <CardTitle className="mt-3">{t('Something went wrong')}</CardTitle>
        <CardDescription className="mt-1">
          {t('An unexpected error occurred. You can try again, or head back to the dashboard.')}
        </CardDescription>
        <Button className="mt-6 w-full" onClick={() => reset()}>
          {t('Try again')}
        </Button>
      </Card>
    </div>
  );
}
