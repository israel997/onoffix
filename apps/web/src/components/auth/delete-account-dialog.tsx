'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangleIcon } from '@/components/icons/office-icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loading } from '@/components/ui/loading';
import { Modal } from '@/components/ui/modal';
import { PasswordInput } from '@/components/ui/password-input';
import { clearTokens, deleteMyAccount, getAccountDeletionPreview, type AccountDeletionPreview } from '@/lib/api';

/**
 * Permanent account deletion. The account's owned organisations go with it (there is no
 * ownership transfer), so the dialog lists them before asking for the password and the
 * current organisation's name.
 */
export function DeleteAccountDialog({ organisationName, onClose }: { organisationName: string; onClose: () => void }) {
  const [preview, setPreview] = useState<AccountDeletionPreview | null>(null);
  const [password, setPassword] = useState('');
  const [typedName, setTypedName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    getAccountDeletionPreview()
      .then(setPreview)
      .catch(() => setPreview({ ownedOrganisations: [] }));
  }, []);

  const nameMatches = typedName.trim() === organisationName.trim();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nameMatches || !password) return;
    setError(null);
    setDeleting(true);
    try {
      await deleteMyAccount(password, typedName);
      clearTokens();
      window.location.assign('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setDeleting(false);
    }
  }

  const owned = preview?.ownedOrganisations ?? [];

  return (
    <Modal onClose={deleting ? () => {} : onClose}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
        <AlertTriangleIcon className="h-5 w-5 text-status-review" />
        Delete your account?
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        This permanently deletes your account, your profile and your memberships in every organisation. This cannot be
        undone.
      </p>

      {!preview ? (
        <div className="mt-4 flex justify-center">
          <Loading />
        </div>
      ) : (
        owned.length > 0 && (
          <div className="mt-4 rounded-lg border border-status-review/30 bg-status-review/5 p-3 text-sm text-foreground">
            <p className="font-semibold">You own {owned.length === 1 ? 'this organisation' : 'these organisations'}. It will be deleted too:</p>
            <ul className="mt-2 flex flex-col gap-1">
              {owned.map((o) => (
                <li key={o.id}>
                  <span className="font-medium">{o.nom}</span>
                  <span className="text-muted-foreground">
                    {' '}
                    with every office, task and message in it
                    {o.otherMembers > 0 &&
                      `, and ${o.otherMembers} other member${o.otherMembers > 1 ? 's' : ''} will lose access`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )
      )}

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
        <Label>
          Your password
          <PasswordInput
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="text-xs font-normal text-muted-foreground">
            Signed up with Google?{' '}
            <Link href="/forgot-password" className="text-brand-blue hover:underline">
              Set a password first
            </Link>
          </span>
        </Label>
        <Label>
          <span>
            Type <span className="font-semibold">{organisationName}</span> to confirm
          </span>
          <Input value={typedName} onChange={(e) => setTypedName(e.target.value)} autoComplete="off" />
        </Label>

        {error && <p className="text-sm text-status-review">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={deleting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" size="sm" disabled={!nameMatches || !password || deleting || !preview}>
            {deleting ? 'Deleting…' : 'Delete my account'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
