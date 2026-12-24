'use client';

import { Loading } from '@/components/ui/loading';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/modal';
import { getMembreStats, type MembreStats } from '@/lib/api';
import { useT } from '@/lib/i18n';

export function MembreStatsModal({
  userId,
  nom,
  onClose,
}: {
  userId: string;
  nom: string;
  onClose: () => void;
}) {
  const t = useT();
  const [stats, setStats] = useState<MembreStats | null>(null);

  useEffect(() => {
    getMembreStats(userId).then(setStats);
  }, [userId]);

  return (
    <Modal onClose={onClose}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">{nom}</h2>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label={t('Close')}>
          ✕
        </button>
      </div>

      {!stats ? (
        <Loading className="mt-4 text-sm" />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <span className="text-muted-foreground">{t('Tasks assigned')}</span>
          <span className="font-semibold text-foreground">{stats.tachesAssignees}</span>
          <span className="text-muted-foreground">{t('Validated')}</span>
          <span className="font-semibold text-foreground">{stats.tachesValidees}</span>
          <span className="text-muted-foreground">{t('Needs rework')}</span>
          <span className="font-semibold text-foreground">{stats.tachesARevoir}</span>
          <span className="text-muted-foreground">{t('Hours worked')}</span>
          <span className="font-semibold text-foreground">{stats.heuresTravaillees}h</span>
          <span className="text-muted-foreground">{t('Blockers encountered')}</span>
          <span className="font-semibold text-foreground">{stats.blocagesRencontres}</span>
          <span className="text-muted-foreground">{t('Deadlines met')}</span>
          <span className="font-semibold text-foreground">
            {stats.respectDeadlines === null ? '-' : `${stats.respectDeadlines}%`}
          </span>
        </div>
      )}
    </Modal>
  );
}
