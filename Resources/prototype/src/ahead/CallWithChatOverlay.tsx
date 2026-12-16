import { ChevronLeft, ExternalLinkIcon, MessageCircle, XIcon } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmationDialog } from '@/crd/components/dialogs/ConfirmationDialog';
import { useMediaQuery } from '@/crd/hooks/useMediaQuery';
import { cn } from '@/crd/lib/utils';
import { Dialog, DialogContentRaw, DialogOverlay, DialogPortal, DialogTitle } from '@/crd/primitives/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/crd/primitives/tooltip';

/**
 * CallWithChatOverlay — the call window with the conversation's chat beside it (client-web#10878).
 *
 * WHAT PRODUCTION WOULD GAIN
 * People in a call can read and send messages without leaving it. A chat button
 * (production's MessageCircle) sits in the call window's top bar, just before
 * close. The chat is hidden when the call starts; while hidden, a red dot on the
 * button says new messages came in (and the button's name says so too).
 *
 * - Desktop (md and up): the chat opens as a column on the right of the window.
 *   The call narrows in place: it is never moved in the page, because moving the
 *   embedded call UI reloads it and drops the call.
 * - Phone: there is no room for both, so the chat covers the call. A green strip
 *   at the top ("Back to call" and the call's running time) returns to it. The
 *   call stays mounted underneath, so you keep hearing it.
 *
 * The chat is the real conversation (production's `ChatThreadView`): earlier
 * messages, replies, reactions, mentions and files, and whatever is sent during
 * the call stays in the conversation afterwards.
 *
 * Everything else matches production's `CallOverlay`: a 90% window over a
 * dimmed page on desktop, full screen on a phone, a click outside does nothing,
 * close (or Escape) asks before leaving.
 *
 * WHAT PRODUCTION NEEDS TO ADD
 * Two slots on `CallOverlay`: `headerActions` (the chat button, before the
 * license link) and `sidePanel` (rendered as a sibling of the call, never around
 * it, so toggling it cannot remount the iframe). `CallOverlayHost` then renders
 * `ChatThreadView` for `session.matrixRoomId`'s conversation, and keeps a
 * "seen up to" mark to drive the dot. The strings below go to `crd-chat`
 * (`call.chat.*`); they live here until then.
 */

const STRINGS = {
  en: {
    showChat: 'Show chat',
    hideChat: 'Hide chat',
    newMessages: 'new messages',
    backToCall: 'Back to call',
    chatRegion: 'Chat',
  },
  nl: {
    showChat: 'Chat tonen',
    hideChat: 'Chat verbergen',
    newMessages: 'nieuwe berichten',
    backToCall: 'Terug naar gesprek',
    chatRegion: 'Chat',
  },
};

type CallWithChatOverlayConfirm = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

type CallWithChatOverlayProps = {
  open: boolean;
  /** Accessible name and visible title of the window ("Call"). */
  label: string;
  closeLabel: string;
  onRequestClose: () => void;
  licenseHref?: string;
  licenseLabel?: string;
  licenseNewTabLabel?: string;
  confirm?: CallWithChatOverlayConfirm;
  /** When the call started (epoch ms), for the running time on the phone's way back. */
  startedAt: number;
  chatOpen: boolean;
  onChatOpenChange: (open: boolean) => void;
  /** Messages came in since the chat was last open. */
  hasUnread: boolean;
  /** The conversation's identity above the chat: avatar and name. */
  chatHeader: ReactNode;
  /** The conversation itself (production's ChatThreadView). */
  chat: ReactNode;
  /** The call UI. Always rendered in the same place, whatever the chat does. */
  children: ReactNode;
};

function useElapsed(startedAt: number) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const total = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(total / 3600);
  const mmss = `${String(Math.floor((total % 3600) / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  return hours > 0 ? `${hours}:${mmss}` : mmss;
}

const iconButtonClass =
  'relative flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function CallWithChatOverlay({
  open,
  label,
  closeLabel,
  onRequestClose,
  licenseHref,
  licenseLabel,
  licenseNewTabLabel,
  confirm,
  startedAt,
  chatOpen,
  onChatOpenChange,
  hasUnread,
  chatHeader,
  chat,
  children,
}: CallWithChatOverlayProps) {
  const { i18n } = useTranslation();
  const s = STRINGS[(i18n.language?.slice(0, 2) as keyof typeof STRINGS) ?? 'en'] ?? STRINGS.en;
  const isWide = useMediaQuery('(min-width: 768px)');
  const elapsed = useElapsed(startedAt);

  const toggleLabel = chatOpen ? s.hideChat : hasUnread ? `${s.showChat}, ${s.newMessages}` : s.showChat;
  const tooltip = chatOpen ? s.hideChat : s.showChat;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={next => {
          if (!next) onRequestClose();
        }}
      >
        <DialogPortal>
          <DialogOverlay className="z-[80]" />
          <DialogContentRaw
            aria-describedby={undefined}
            data-testid="call-overlay"
            onInteractOutside={event => event.preventDefault()}
            className="fixed inset-0 z-[80] flex flex-col overflow-hidden bg-background md:inset-auto md:top-1/2 md:left-1/2 md:h-[90vh] md:w-[90vw] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:border md:border-border md:shadow-lg"
          >
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
              <DialogTitle className="text-body-emphasis">{label}</DialogTitle>
              <div className="flex items-center gap-2">
                {licenseHref && (
                  <a
                    href={licenseHref}
                    aria-label={`${licenseLabel} (${licenseNewTabLabel})`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md px-2 text-caption text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {licenseLabel}
                    <ExternalLinkIcon aria-hidden="true" className="size-3" />
                  </a>
                )}
                <Tooltip>
                  <TooltipTrigger asChild={true}>
                    <button
                      type="button"
                      aria-label={toggleLabel}
                      aria-pressed={chatOpen}
                      aria-controls="call-chat"
                      onClick={() => onChatOpenChange(!chatOpen)}
                      data-testid="call-chat-toggle"
                      className={cn(iconButtonClass, chatOpen && 'bg-accent text-accent-foreground')}
                    >
                      <MessageCircle aria-hidden="true" className="size-4" />
                      {hasUnread && !chatOpen && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 size-2 rounded-full bg-destructive ring-2 ring-background"
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{tooltip}</TooltipContent>
                </Tooltip>
                <button
                  type="button"
                  aria-label={closeLabel}
                  onClick={onRequestClose}
                  data-testid="call-overlay-close"
                  className={iconButtonClass}
                >
                  <XIcon aria-hidden="true" className="size-4" />
                </button>
              </div>
            </div>

            <div className="relative flex min-h-0 flex-1">
              {/* The call: the first child, always. The chat only changes its width. */}
              <div className="min-h-0 min-w-0 flex-1">{children}</div>

              {chatOpen && (
                <section
                  id="call-chat"
                  aria-label={s.chatRegion}
                  className={cn(
                    'flex min-h-0 flex-col bg-background',
                    isWide ? 'w-[360px] shrink-0 border-l border-border' : 'absolute inset-0 z-10'
                  )}
                >
                  {!isWide && (
                    <button
                      type="button"
                      onClick={() => onChatOpenChange(false)}
                      className="flex shrink-0 items-center gap-1.5 bg-success px-3 py-2.5 text-caption font-semibold text-success-foreground hover:bg-success/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <ChevronLeft aria-hidden="true" className="size-4" />
                      <span className="flex-1 text-left">{s.backToCall}</span>
                      <span aria-live="off" className="tabular-nums">
                        {elapsed}
                      </span>
                    </button>
                  )}
                  <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">{chatHeader}</div>
                  <div className="flex min-h-0 flex-1 flex-col">{chat}</div>
                </section>
              )}
            </div>
          </DialogContentRaw>
        </DialogPortal>
      </Dialog>
      {confirm && (
        <ConfirmationDialog
          open={confirm.open}
          onOpenChange={next => {
            if (!next) confirm.onCancel();
          }}
          title={confirm.title}
          description={confirm.description}
          confirmLabel={confirm.confirmLabel}
          cancelLabel={confirm.cancelLabel}
          variant="destructive"
          onConfirm={confirm.onConfirm}
        />
      )}
    </>
  );
}
