'use client';

import { Loading } from '@/components/ui/loading';

import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CheckIcon, DoubleCheckIcon, DownloadIcon, PaperclipIcon, PaperPlaneIcon, SmileyIcon } from '@/components/icons/office-icons';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { downloadFileViaApi, resolveAssetUrl, type ChatMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import { getSocket } from '@/lib/socket';
import { useT } from '@/lib/i18n';

// Doit matcher la limite par défaut de chat.service.ts#listMessages côté API.
const PAGE_SIZE = 50;

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString([], {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Palette stable par utilisateur (comme WhatsApp en groupe) — dérivée de son id,
// donc toujours la même couleur pour une même personne, sans état à synchroniser.
const USER_COLORS = [
  '#e11d48', '#ea580c', '#ca8a04', '#16a34a', '#059669',
  '#0891b2', '#2563eb', '#7c3aed', '#c026d3', '#db2777',
];

function colorForUser(userId: string) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return USER_COLORS[hash % USER_COLORS.length];
}

// Sélection restreinte à des émojis modernes et sobres (pas de doublons datés) —
// pas de librairie externe, ce sont de simples glyphes Unicode rendus par l'OS.
const EMOJI_CATEGORIES: { label: string; tab: string; emojis: string[] }[] = [
  {
    label: 'Smileys & emotions',
    tab: '😀',
    emojis: [
      '😀', '😁', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😍', '🥰', '😘',
      '😗', '😙', '😋', '😛', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥳', '😏',
      '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖', '😫', '😩', '🥺', '😢',
      '😭', '😤', '😠', '😡', '🤬', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥',
      '😓', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯',
      '😴', '🤤', '😪', '😵', '🤯', '🥴', '😷', '🤒', '🤕', '🤢', '🤮', '🥱',
    ],
  },
  {
    label: 'Gestures & hearts',
    tab: '👍',
    emojis: [
      '👍', '👎', '👏', '🙌', '🙏', '🤝', '💪', '👋', '🤙', '👌', '✌️', '🤞',
      '🫡', '🤟', '🖤', '❤️', '🧡', '💛', '💚', '💙', '💜', '🤍', '🤎', '💔',
      '💯', '🔥', '✨', '🎉', '🎊', '👀', '💤', '💬', '✅', '❌', '⚠️', '❓',
    ],
  },
  {
    label: 'Animals & nature',
    tab: '🐶',
    emojis: ['🐶', '🐱', '🐼', '🦁', '🐸', '🐵', '🦄', '🐝', '🌸', '🌞', '🌙', '⭐'],
  },
  {
    label: 'Food & activities',
    tab: '🍕',
    emojis: ['🍕', '🍔', '🍟', '🍎', '🍩', '☕', '🍺', '🎂', '⚽', '🏆', '🎮', '🎵'],
  },
  {
    label: 'Objects & travel',
    tab: '🚀',
    emojis: ['🚀', '✈️', '🚗', '🏠', '💡', '📌', '📎', '🔔', '🔒', '💰', '🎁', '📅'],
  },
];

function quotePreview(message: { contenu: string | null; fichierNom: string | null }) {
  if (message.contenu) return message.contenu;
  if (message.fichierNom) return `📎 ${message.fichierNom}`;
  return '…';
}

async function downloadFile(url: string, filename: string) {
  try {
    await downloadFileViaApi(url, filename);
  } catch {
    window.open(url, '_blank');
  }
}

function ImageLightbox({ url, filename, onClose }: { url: string; filename: string; onClose: () => void }) {
  const t = useT();
  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div className="relative max-h-[90vh] max-w-[90vw]" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={filename} className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain" />
        <div className="absolute right-2 top-2 flex gap-2">
          <button
            onClick={() => downloadFile(url, filename)}
            aria-label={t('Download image')}
            title={t('Download image')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
          >
            <DownloadIcon className="h-4 w-4" />
          </button>
          <button
            onClick={onClose}
            aria-label={t('Close')}
            title={t('Close')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

function Attachment({ message }: { message: ChatMessage }) {
  const t = useT();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const url = resolveAssetUrl(message.fichierUrl);
  if (!url) return null;
  const isImage = message.fichierType?.startsWith('image/');
  const filename = message.fichierNom ?? 'file';

  if (isImage) {
    return (
      <>
        <button type="button" onClick={() => setLightboxOpen(true)} className="mt-1 block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={filename} className="max-h-48 rounded-lg object-cover" />
        </button>
        {lightboxOpen && (
          <ImageLightbox url={url} filename={filename} onClose={() => setLightboxOpen(false)} />
        )}
      </>
    );
  }

  return (
    <div className="mt-1 flex items-center gap-2 rounded-lg border border-current/15 bg-black/5 px-2.5 py-2 text-xs">
      <PaperclipIcon className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{filename}</span>
      {message.fichierTailleOctets != null && (
        <span className="shrink-0 opacity-70">{formatFileSize(message.fichierTailleOctets)}</span>
      )}
      <button
        type="button"
        onClick={() => downloadFile(url, filename)}
        aria-label={t('Download file')}
        title={t('Download file')}
        className="shrink-0 opacity-80 hover:opacity-100"
      >
        <DownloadIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

export interface ChatProps {
  roomId: string;
  roomKey: 'bureauId' | 'subjectId' | 'conversationId';
  joinEvent: string;
  leaveEvent: string;
  messageEvent: string;
  fetchHistory: (roomId: string, before?: string) => Promise<ChatMessage[]>;
  uploadFile: (
    roomId: string,
    file: File,
    contenu?: string,
    replyToId?: string,
    onProgress?: (percent: number) => void,
  ) => Promise<ChatMessage>;
  title: ReactNode;
  description: string;
  /** Personnes qu'on peut @mentionner ici — omis pour un chat sans notion d'équipe (DM, organizer perso). */
  mentionableUsers?: { id: string; nom: string }[];
  /** Couleur de l'office appliquée aux bulles "mine" — omis pour un bleu générique (DM, organizer perso). */
  accentColor?: { bubble: string; bubbleDark: string };
  /** Dernière lecture connue de l'autre personne — active l'indicateur "Seen" (DM uniquement). */
  otherLastReadAt?: string | null;
}

export function Chat({
  roomId,
  roomKey,
  joinEvent,
  leaveEvent,
  messageEvent,
  fetchHistory,
  uploadFile,
  title,
  description,
  mentionableUsers = [],
  accentColor,
  otherLastReadAt = null,
}: ChatProps) {
  const t = useT();
  const isDirect = messageEvent === 'dm:message';
  const bubbleClass = accentColor?.bubble ?? 'bg-brand-blue';
  const bubbleDarkClass = accentColor?.bubbleDark ?? 'bg-brand-blue-dark';
  const { user } = useAuth();
  const confirmDialog = useConfirm();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  // Ids choisis explicitement dans le menu d'autocomplétion — plus fiable qu'un re-scan
  // du texte, qui ratait la notif si le nom tapé n'était pas EXACTEMENT le nom complet.
  const [pickedMentionIds, setPickedMentionIds] = useState<Map<string, string>>(new Map());
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiCategory, setEmojiCategory] = useState(0);
  const [otherReadAt, setOtherReadAt] = useState<Date | null>(
    otherLastReadAt ? new Date(otherLastReadAt) : null,
  );
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Zone de texte extensible façon WhatsApp : grandit avec le contenu jusqu'à un plafond,
  // au-delà duquel elle défile en interne (voir max-h sur le textarea plus bas).
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  // Prévisualisation locale du fichier en attente d'envoi (image uniquement).
  const pendingPreviewUrl = useMemo(
    () => (pendingFile?.type.startsWith('image/') ? URL.createObjectURL(pendingFile) : null),
    [pendingFile],
  );
  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    };
  }, [pendingPreviewUrl]);

  const mentionMatches =
    mentionQuery === null
      ? []
      : mentionableUsers.filter((u) => u.nom.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 6);

  function mentionedUserIdsIn(text: string) {
    const lower = text.toLowerCase();
    const scanned = mentionableUsers.filter((u) => lower.includes(`@${u.nom}`.toLowerCase())).map((u) => u.id);
    // On ajoute les mentions choisies via le menu tant que leur nom est toujours dans
    // le texte (pour ne pas notifier quelqu'un dont le @nom a été effacé après coup).
    const picked = [...pickedMentionIds.entries()]
      .filter(([, nom]) => lower.includes(`@${nom}`.toLowerCase()))
      .map(([id]) => id);
    return [...new Set([...scanned, ...picked])];
  }

  const URL_PATTERN = /((?:https?:\/\/|www\.)[^\s]+)/g;

  /** Découpe un morceau de texte "normal" (sans mention) pour rendre ses liens cliquables. */
  function linkify(text: string, keyPrefix: string, mine: boolean) {
    const nodes: ReactNode[] = [];
    text.split(URL_PATTERN).forEach((seg, i) => {
      if (i % 2 === 0) {
        if (seg) nodes.push(seg);
        return;
      }
      // La ponctuation de fin de phrase ("...voir ça.", "(voir ici)") ne fait pas partie du lien.
      const trailingMatch = seg.match(/[.,!?;:)\]}]+$/);
      const trailing = trailingMatch ? trailingMatch[0] : '';
      const url = trailing ? seg.slice(0, -trailing.length) : seg;
      const href = url.startsWith('http') ? url : `https://${url}`;
      nodes.push(
        <a
          key={`${keyPrefix}-url-${i}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className={mine ? 'underline decoration-white/70 hover:decoration-white' : 'text-brand-blue underline hover:no-underline'}
        >
          {url}
        </a>,
      );
      if (trailing) nodes.push(trailing);
    });
    return nodes;
  }

  function renderWithMentions(text: string, mine: boolean) {
    const names = mentionableUsers.map((u) => u.nom).filter(Boolean);
    const pattern = names.length
      ? new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))`, 'g')
      : null;
    const parts = pattern ? text.split(pattern) : [text];
    return parts.map((part, i) => {
      const nom = part.startsWith('@') ? part.slice(1) : null;
      const match = nom ? mentionableUsers.find((u) => u.nom === nom) : null;
      if (!match) return <span key={i}>{linkify(part, `m${i}`, mine)}</span>;
      return (
        <span
          key={i}
          className="rounded px-1 font-semibold"
          style={{
            backgroundColor: mine ? 'rgba(255,255,255,0.25)' : `${colorForUser(match.id)}26`,
            color: mine ? '#fff' : colorForUser(match.id),
          }}
        >
          {part}
        </span>
      );
    });
  }

  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMessages(null);
    fetchHistory(roomId).then((history) => {
      if (active) {
        setMessages(history);
        setHasMore(history.length >= PAGE_SIZE);
      }
    });

    const socket = getSocket();

    // Réémis à chaque connexion, y compris une reconnexion après coupure — sinon
    // le client reste hors de la room côté serveur et ne reçoit plus rien (pas
    // même l'écho de ses propres messages) jusqu'à un rechargement de page.
    function join() {
      socket.emit(joinEvent, { [roomKey]: roomId });
      // On a pu manquer des messages pendant la coupure : on resynchronise l'historique.
      fetchHistory(roomId).then((history) => {
        if (active) {
          setMessages(history);
          setHasMore(history.length >= PAGE_SIZE);
        }
      });
    }
    socket.emit(joinEvent, { [roomKey]: roomId });
    socket.on('connect', join);

    function onMessage(message: ChatMessage) {
      if (message.conversationId && active) {
        setMessages((prev) => (prev ? [...prev, message] : [message]));
        // La fenêtre est ouverte sur cette conversation : le nouveau message est vu
        // immédiatement, pas seulement à la prochaine ouverture de l'onglet.
        if (isDirect && message.auteurId !== user?.id) {
          socket.emit('dm:mark-read', { conversationId: roomId });
        }
      }
    }
    socket.on(messageEvent, onMessage);

    function onRead(data: { conversationId: string; userId: string; at: string }) {
      if (active && isDirect && data.conversationId === roomId && data.userId !== user?.id) {
        setOtherReadAt(new Date(data.at));
      }
    }
    if (isDirect) socket.on('dm:read', onRead);

    function onMessageUpdated(message: ChatMessage) {
      if (active) {
        setMessages((prev) => prev?.map((m) => (m.id === message.id ? message : m)) ?? prev);
      }
    }
    socket.on('message:updated', onMessageUpdated);

    function onMessageDeleted(data: { id: string }) {
      if (active) {
        setMessages((prev) => prev?.filter((m) => m.id !== data.id) ?? prev);
      }
    }
    socket.on('message:deleted', onMessageDeleted);

    return () => {
      active = false;
      socket.emit(leaveEvent, { [roomKey]: roomId });
      socket.off('connect', join);
      socket.off(messageEvent, onMessage);
      socket.off('message:updated', onMessageUpdated);
      socket.off('message:deleted', onMessageDeleted);
      if (isDirect) socket.off('dm:read', onRead);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  async function handleLoadMore() {
    if (!messages || messages.length === 0 || loadingMore) return;
    setLoadingMore(true);
    try {
      const older = await fetchHistory(roomId, messages[0].id);
      setMessages((prev) => [...older, ...(prev ?? [])]);
      setHasMore(older.length >= PAGE_SIZE);
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function sendMessage() {
    const contenu = draft.trim();
    if (pendingFile) {
      const file = pendingFile;
      setError(null);
      setUploading(true);
      setUploadProgress(0);
      try {
        await uploadFile(roomId, file, contenu || undefined, replyingTo?.id, setUploadProgress);
        setPendingFile(null);
        setDraft('');
        setReplyingTo(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t('Upload failed'));
      } finally {
        setUploading(false);
        setUploadProgress(null);
      }
      return;
    }
    if (!contenu) return;
    getSocket().emit(messageEvent, {
      [roomKey]: roomId,
      contenu,
      replyToId: replyingTo?.id,
      mentionedUserIds: mentionedUserIdsIn(contenu),
    });
    setDraft('');
    setReplyingTo(null);
    setPickedMentionIds(new Map());
  }

  function handleSend(event: FormEvent) {
    event.preventDefault();
    sendMessage();
  }

  function handleDraftChange(value: string) {
    setDraft(value);
    // Suggestions déclenchées par un "@" suivi d'un mot en cours de frappe, en fin de texte.
    const match = /(?:^|\s)@(\w*)$/.exec(value);
    setMentionQuery(match && mentionableUsers.length > 0 ? match[1] : null);
  }

  function selectMention(user: { id: string; nom: string }) {
    setDraft((prev) =>
      prev.replace(/(?:^|\s)@(\w*)$/, (whole) => `${whole[0] === '@' ? '' : whole[0]}@${user.nom} `),
    );
    setPickedMentionIds((prev) => new Map(prev).set(user.id, user.nom));
    setMentionQuery(null);
    textareaRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionQuery !== null && mentionMatches.length > 0 && (event.key === 'Enter' || event.key === 'Tab')) {
      event.preventDefault();
      selectMention(mentionMatches[0]);
      return;
    }
    // Sur un écran tactile, il n'y a pas de touche Shift commode : Entrée doit rester
    // un simple retour à la ligne, l'envoi se fait via le bouton dédié.
    const isTouchDevice =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    if (event.key === 'Enter' && !event.shiftKey && !isTouchDevice) {
      event.preventDefault();
      sendMessage();
    }
    if (event.key === 'Escape') {
      if (mentionQuery !== null) setMentionQuery(null);
      else if (showEmojiPicker) setShowEmojiPicker(false);
      else if (replyingTo) setReplyingTo(null);
    }
  }

  function startReply(message: ChatMessage) {
    setReplyingTo(message);
    textareaRef.current?.focus();
  }

  function jumpToMessage(messageId: string) {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(messageId);
    setTimeout(() => setHighlightedId((current) => (current === messageId ? null : current)), 1500);
  }

  function startEdit(message: ChatMessage) {
    setEditingId(message.id);
    setEditDraft(message.contenu ?? '');
  }

  function saveEdit(messageId: string) {
    const contenu = editDraft.trim();
    if (!contenu) return;
    getSocket().emit('message:edit', { messageId, contenu });
    setEditingId(null);
  }

  async function handleDelete(messageId: string) {
    const ok = await confirmDialog({
      title: t('Delete this message?'),
      description: t('This cannot be undone.'),
      confirmLabel: t('Delete'),
      danger: true,
    });
    if (ok) getSocket().emit('message:delete', { messageId });
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setPendingFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function cancelPendingFile() {
    setPendingFile(null);
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    setDraft(draft.slice(0, start) + emoji + draft.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + emoji.length;
    });
  }

  const lastMineIndex = messages?.reduce((acc, m, i) => (m.auteurId === user?.id ? i : acc), -1) ?? -1;

  return (
    <Card className="flex h-[520px] flex-col">
      <div className="mb-4">
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </div>

      <div className="flex-1 overflow-y-auto pr-1">
        {messages === null ? (
          <Loading className="text-sm" />
        ) : messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('No messages yet - say hello.')}</p>
        ) : (
          <div className="flex flex-col">
            {hasMore && (
              <button
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="mx-auto mb-2 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                {loadingMore ? t('Loading…') : t('Load more')}
              </button>
            )}
            {messages.map((m, index) => {
              const mine = m.auteurId === user?.id;
              const isEditing = editingId === m.id;
              const prev = messages[index - 1];
              // Regroupe les messages consécutifs d'une même personne (< 3 min d'écart) :
              // moins de répétition visuelle d'avatar/nom, comme WhatsApp/iMessage.
              const grouped =
                !!prev &&
                prev.auteurId === m.auteurId &&
                new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 3 * 60 * 1000;
              const color = colorForUser(m.auteurId);
              const highlighted = highlightedId === m.id;

              return (
                <Fragment key={m.id}>
                <div
                  id={`msg-${m.id}`}
                  className={`group flex items-start gap-2 rounded-lg text-left transition-colors ${mine ? 'flex-row-reverse' : ''} ${grouped ? 'mt-0.5' : 'mt-3'} ${highlighted ? 'bg-brand-blue/10' : ''}`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: grouped ? 'transparent' : color }}
                  >
                    {!grouped && initials(m.auteur.nom)}
                  </span>
                  <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${mine ? `${bubbleClass} text-white` : 'bg-surface-muted text-foreground'}`}>
                    {!mine && !grouped && (
                      <p className="mb-0.5 text-xs font-semibold" style={{ color }}>
                        {m.auteur.nom}
                      </p>
                    )}
                    {isEditing ? (
                      <div className="flex flex-col gap-1.5">
                        <textarea
                          autoFocus
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              saveEdit(m.id);
                            }
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          rows={2}
                          className="min-w-56 resize-none rounded-lg border border-white/30 bg-white/10 px-2 py-1 text-sm text-inherit outline-none"
                        />
                        <div className="flex gap-1.5 text-right">
                          <button
                            onClick={() => saveEdit(m.id)}
                            className="rounded px-2 py-0.5 text-xs font-medium underline"
                          >
                            {t('Save')}
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="rounded px-2 py-0.5 text-xs underline"
                          >
                            {t('Cancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {m.replyTo && (
                          <button
                            onClick={() => jumpToMessage(m.replyTo!.id)}
                            style={{ borderLeftColor: colorForUser(m.replyTo.auteur.id) }}
                            className={`mb-1.5 block w-full rounded-lg border-l-4 px-2 py-1.5 text-left text-xs ${mine ? `${bubbleDarkClass} text-white` : 'bg-black/10 text-muted-foreground'}`}
                          >
                            <span className="block font-semibold" style={{ color: mine ? '#fff' : colorForUser(m.replyTo.auteur.id) }}>
                              {m.replyTo.auteur.nom}
                            </span>
                            <span className={`line-clamp-1 ${mine ? 'text-white/85' : ''}`}>{quotePreview(m.replyTo)}</span>
                          </button>
                        )}
                        {m.contenu && (
                          <p className="whitespace-pre-wrap break-words">{renderWithMentions(m.contenu, mine)}</p>
                        )}
                        <Attachment message={m} />
                        <p
                          className={`mt-1 flex items-center gap-1 text-[10px] ${mine ? 'justify-end text-white/70' : 'text-muted-foreground'}`}
                        >
                          <span>
                            {formatTime(m.createdAt)}
                            {m.edited && t(' · edited')}
                          </span>
                          {isDirect && mine && (
                            (otherReadAt && otherReadAt >= new Date(m.createdAt)) ? (
                              <span title={`Seen ${formatTime(otherReadAt.toISOString())}`}>
                                <DoubleCheckIcon className="h-3 w-3 shrink-0 text-white" />
                              </span>
                            ) : (
                              <span title={t('Sent')}>
                                <CheckIcon className="h-3 w-3 shrink-0 text-white/60" />
                              </span>
                            )
                          )}
                        </p>
                      </>
                    )}
                  </div>
                  {!isEditing && (
                    <div className="flex shrink-0 items-center gap-1 self-center opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        onClick={() => startReply(m)}
                        aria-label={t('Reply')}
                        className="rounded px-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        ↩
                      </button>
                      {mine && m.contenu && (
                        <button
                          onClick={() => startEdit(m)}
                          aria-label={t('Edit message')}
                          className="rounded px-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          ✎
                        </button>
                      )}
                      {mine && (
                        <button
                          onClick={() => handleDelete(m.id)}
                          aria-label={t('Delete message')}
                          className="rounded px-1 text-xs text-muted-foreground hover:text-status-review"
                        >
                          🗑
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {isDirect &&
                  mine &&
                  index === lastMineIndex &&
                  otherReadAt &&
                  otherReadAt >= new Date(m.createdAt) && (
                    <p className="mr-1 text-right text-[10px] text-muted-foreground">
                      {t('Seen {time}', { time: formatTime(otherReadAt.toISOString()) })}
                    </p>
                  )}
                </Fragment>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-status-review">{error}</p>}

      {replyingTo && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border-l-2 border-brand-blue bg-surface-muted px-3 py-1.5 text-xs">
          <div className="min-w-0">
            <span className="font-semibold" style={{ color: colorForUser(replyingTo.auteurId) }}>
              {t('Replying to {nom}', { nom: replyingTo.auteur.nom })}
            </span>
            <p className="truncate text-muted-foreground">{quotePreview(replyingTo)}</p>
          </div>
          <button
            onClick={() => setReplyingTo(null)}
            aria-label={t('Cancel reply')}
            className="shrink-0 text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>
      )}

      {pendingFile && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border-l-2 border-brand-blue bg-surface-muted px-3 py-1.5 text-xs">
          {pendingPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pendingPreviewUrl} alt={pendingFile.name} className="h-10 w-10 shrink-0 rounded object-cover" />
          ) : (
            <PaperclipIcon className="h-4 w-4 shrink-0" aria-hidden />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-foreground">{pendingFile.name}</p>
            {uploadProgress === null ? (
              <p className="text-muted-foreground">{formatFileSize(pendingFile.size)}</p>
            ) : (
              <div className="mt-1 flex items-center gap-1.5">
                <div className="h-1.5 w-full max-w-32 overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-status-validated transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <span className="shrink-0 font-medium text-status-validated">{uploadProgress}%</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={cancelPendingFile}
            disabled={uploading}
            aria-label={t('Remove attachment')}
            className="shrink-0 text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            ✕
          </button>
        </div>
      )}

      <form onSubmit={handleSend} className={`relative ${replyingTo || pendingFile ? 'mt-2' : 'mt-4'} flex gap-2`}>
        {mentionQuery !== null && mentionMatches.length > 0 && (
          <div className="animate-fade-in-up absolute bottom-full left-11 z-10 mb-1 flex w-48 flex-col overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg">
            {mentionMatches.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => selectMention(u)}
                className="px-3 py-1.5 text-left text-sm hover:bg-surface-muted"
              >
                <span className="font-medium" style={{ color: colorForUser(u.id) }}>
                  @{u.nom}
                </span>
              </button>
            ))}
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt,.zip"
          className="hidden"
          onChange={handleFileChange}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          aria-label={t('Attach a file')}
          title={t('Attach a file')}
          className="shrink-0 !px-2.5"
        >
          <PaperclipIcon className="h-4 w-4" />
        </Button>
        <div className="relative shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowEmojiPicker((v) => !v)}
            aria-label={t('Insert an emoji')}
            title={t('Insert an emoji')}
            className="!px-2.5"
          >
            <SmileyIcon className="h-4 w-4" />
          </Button>
          {showEmojiPicker && (
            <div className="animate-fade-in-up absolute bottom-full left-0 z-10 mb-1 w-64 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
              <div className="flex border-b border-border">
                {EMOJI_CATEGORIES.map((cat, i) => (
                  <button
                    key={cat.label}
                    type="button"
                    title={t(cat.label)}
                    onClick={() => setEmojiCategory(i)}
                    className={`flex-1 py-1.5 text-center text-base hover:bg-surface-muted ${i === emojiCategory ? 'bg-surface-muted' : ''}`}
                  >
                    {cat.tab}
                  </button>
                ))}
              </div>
              <div className="grid max-h-48 grid-cols-8 gap-1 overflow-y-auto p-2">
                {EMOJI_CATEGORIES[emojiCategory].emojis.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => insertEmoji(emoji)}
                    className="rounded p-1 text-lg hover:bg-surface-muted"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => handleDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setShowEmojiPicker(false)}
          placeholder={mentionableUsers.length > 0 ? t('Write a message… (@ to mention)') : t('Write a message…')}
          rows={1}
          className="max-h-56 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
        />
        <Button
          type="submit"
          size="sm"
          disabled={uploading || (!draft.trim() && !pendingFile)}
          aria-label={t('Send message')}
          title={t('Send message')}
          className="shrink-0 !px-2.5"
        >
          {uploading ? '…' : <PaperPlaneIcon className="h-4 w-4" />}
        </Button>
      </form>
    </Card>
  );
}
