/**
 * Chat panel — production's `@/crd/components/chat/*`.
 *
 * The prototype calls this area **messaging**; client-web calls it **chat**,
 * and models it as a slide-over panel rather than a full-screen overlay:
 * `ChatPanel` holds the frame, and its body is either the unified conversation
 * list or one thread. That is what this now renders.
 *
 * CRD owns the list (with its own search), the thread (message bubbles grouped
 * into runs, the composer, reactions), the group avatars and the empty/loading
 * states. What stays here is the mock data wiring and the draft/reaction state.
 *
 * The overlay's own small `CONTACTS` fixture is gone — it duplicated a subset
 * of `messagingData`, which the rest of the messaging surfaces already use, so
 * the panel now reads the same conversations they do.
 *
 * The calmer thread (client-web#10377), the "more" menu with group settings
 * and leaving, the clickable group picture and name, and group avatars that
 * fill the circle (client-web#10378) all started in `src/ahead/` and are now
 * production's own.
 *
 * NOT converted, deliberately: the prototype's space channels
 * (`SpaceChannelView`, `SpaceChatTab`, `SpaceChannelComposer`). Production has
 * no channel concept — those are prototype-ahead. See PHASE-2.md §12.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ChatConversationList } from '@/crd/components/chat/ChatConversationList';
import { ConversationAvatar } from '@/crd/components/chat/ConversationAvatar';
import { GroupSettingsDialog } from '@/crd/components/chat/GroupSettingsDialog';
import { ConfirmationDialog } from '@/crd/components/dialogs/ConfirmationDialog';
import { FloatingChatLauncher } from '@/crd/components/chat/FloatingChatLauncher';
import { ChatPanel } from '@/crd/components/chat/ChatPanel';
import { ChatSettingsMenu } from '@/crd/components/chat/ChatSettingsMenu';
import { PresenceIndicator } from '@/crd/components/chat/PresenceIndicator';
import { SetStatusDialog } from '@/crd/components/chat/SetStatusDialog';
import type { ChatMessage } from '@/crd/components/chat/types';
import { CONVERSATIONS, MESSAGES, USERS } from '@/app/components/messaging/messagingData';
import { toChatListItem, toChatMessage, toChatThreadHeader } from '@/app/mappers/chat';
import { useScreenSize } from '@/crd/hooks/useMediaQuery';
import { useMessages } from '@/app/contexts/MessagesContext';
import { ChatThreadView } from '@/crd/components/chat/ChatThreadView';
import { ChatOptionsMenu } from '@/crd/components/chat/ChatOptionsMenu';
import { GroupAvatar } from '@/crd/components/chat/GroupAvatar';
import { CallControls } from '@/crd/components/chat/CallControls';
import { CallWithChatOverlay } from '@/ahead/CallWithChatOverlay';
import { MockCallScreen } from '@/app/components/call/MockCallScreen';

const CURRENT_USER = { id: 'me', name: 'You' };

/**
 * The fixtures are written as if "today" were 12 February 2026. Move them by
 * whole days so that day lands on the real today, keeping each message's time
 * of day — otherwise every separator would read "Thursday 12 February".
 */
const FIXTURE_TODAY = new Date(2026, 1, 12);
const startOfToday = new Date();
startOfToday.setHours(0, 0, 0, 0);
const FIXTURE_DAY_SHIFT = startOfToday.getTime() - FIXTURE_TODAY.getTime();

const NOTIFICATION_SETTINGS_URL = '/user/alex-rivera/settings/notifications';

/** A call the prototype is in: which conversation, how it started, since when. */
type ActiveCall = { conversationId: string; media: 'video' | 'voice'; startedAt: number };

/** Messages that "arrive" while you are in a call, so the chat button's dot can be seen. */
const IN_CALL_MESSAGES = [
  { afterMs: 7000, content: 'Shared the slides in the space, link in a sec' },
  { afterMs: 16000, content: 'https://alkem.io/green-energy/slides' },
];

export function MessagesOverlay() {
  const { isOpen, openMessages, closeMessages } = useMessages();
  const { t } = useTranslation('crd-chat');
  const { isSmallScreen } = useScreenSize();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sent, setSent] = useState<Record<string, ChatMessage[]>>({});

  const navigate = useNavigate();
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leftIds, setLeftIds] = useState<string[]>([]);
  const [renamed, setRenamed] = useState<Record<string, string>>({});
  const [memberIds, setMemberIds] = useState<Record<string, string[]>>({});
  const [memberSearch, setMemberSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [ownStatus, setOwnStatus] = useState('');
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [showOnline, setShowOnline] = useState(true);

  // Calls (client-web#10878): the window, its chat, and whether messages came in while the chat was hidden.
  const [call, setCall] = useState<ActiveCall | null>(null);
  const [callChatOpen, setCallChatOpen] = useState(false);
  const [callUnread, setCallUnread] = useState(false);
  const [callDraft, setCallDraft] = useState('');
  const [leaveCallOpen, setLeaveCallOpen] = useState(false);
  const callChatOpenRef = useRef(false);
  callChatOpenRef.current = callChatOpen;

  // The prototype's own edits to the fixtures: renamed groups, added or removed
  // people, groups you left.
  const chats = useMemo(
    () =>
      CONVERSATIONS.filter(c => !leftIds.includes(c.id)).map(c => ({
        ...c,
        name: renamed[c.id] ?? c.name,
        members: memberIds[c.id]
          ? memberIds[c.id].map(id => Object.values(USERS).find(u => u.id === id)!).filter(Boolean)
          : c.members,
      })),
    [leftIds, renamed, memberIds]
  );

  // Pinned conversations first, as production orders them; otherwise the order stays.
  const conversations = useMemo(() => {
    const items = chats.map(c => ({ ...toChatListItem(c), userPinned: pinnedIds.includes(c.id) }));
    return [...items.filter(i => i.userPinned), ...items.filter(i => !i.userPinned)];
  }, [chats, pinnedIds]);
  const togglePin = (id: string) =>
    setPinnedIds(prev => (prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]));
  const unreadCount = useMemo(
    () => conversations.reduce((total, c) => total + c.unreadCount, 0),
    [conversations]
  );
  const selected = chats.find(c => c.id === selectedId) ?? null;
  const selectedItem = conversations.find(c => c.id === selectedId);
  const isGroup = selectedItem?.isGroup ?? false;
  const groupMembers = (selected?.members ?? []).map(m => ({
    id: m.id,
    name: m.name,
    avatarUrl: m.avatar,
    presence: m.status,
  }));

  const messagesFor = (id: string | null): ChatMessage[] => {
    if (!id) return [];
    const base = (MESSAGES[id] ?? [])
      .map(toChatMessage)
      .map(m => ({ ...m, timestampMs: m.timestampMs + FIXTURE_DAY_SHIFT }));
    return [...base, ...(sent[id] ?? [])].sort((a, b) => a.timestampMs - b.timestampMs);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: messagesFor reads only `sent`
  const messages = useMemo<ChatMessage[]>(() => messagesFor(selectedId), [selectedId, sent]);

  const addMessage = (conversationId: string, message: ChatMessage) =>
    setSent(prev => ({ ...prev, [conversationId]: [...(prev[conversationId] ?? []), message] }));

  const sendTo = (conversationId: string | null, content: string) => {
    if (!conversationId || !content.trim()) return;
    const now = Date.now();
    addMessage(conversationId, {
      id: `local-${now}`,
      author: CURRENT_USER,
      content,
      timestampMs: now,
      reactions: [],
      isOwn: true,
    });
  };

  const send = (content: string) => {
    sendTo(selectedId, content);
    setDraft('');
  };

  // ── Calls ──────────────────────────────────────────────────────────────
  const callConversation = call ? chats.find(c => c.id === call.conversationId) ?? null : null;
  const callItem = call ? conversations.find(c => c.id === call.conversationId) : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: messagesFor reads only `sent`
  const callMessages = useMemo<ChatMessage[]>(() => messagesFor(call?.conversationId ?? null), [call, sent]);

  const startCall = (media: 'video' | 'voice') => {
    if (!selectedId) return;
    setCall({ conversationId: selectedId, media, startedAt: Date.now() });
    // The chat is hidden when a call starts.
    setCallChatOpen(false);
    setCallUnread(false);
    setCallDraft('');
  };

  // Someone else writes during the call, so the dot on the chat button has something to say.
  useEffect(() => {
    if (!call || !callConversation) return;
    const others = (callConversation.members ?? []).filter(m => m.id !== 'me');
    if (others.length === 0) return;
    const timers = IN_CALL_MESSAGES.map(({ afterMs, content }) =>
      setTimeout(() => {
        const author = others[0];
        addMessage(call.conversationId, {
          id: `incall-${call.startedAt}-${afterMs}`,
          author: { id: author.id, name: author.name, avatarUrl: author.avatar },
          content,
          timestampMs: Date.now(),
          reactions: [],
          isOwn: false,
        });
        if (!callChatOpenRef.current) setCallUnread(true);
      }, afterMs)
    );
    return () => timers.forEach(clearTimeout);
    // Only when a call starts; the conversation's members are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call?.startedAt]);

  const setCallChat = (open: boolean) => {
    setCallChatOpen(open);
    if (open) setCallUnread(false);
  };

  const leaveCall = () => {
    if (!call) return;
    const minutes = Math.max(1, Math.round((Date.now() - call.startedAt) / 60000));
    // The call stays in the conversation as a row, as production records it.
    addMessage(call.conversationId, {
      id: `call-${call.startedAt}`,
      content: '',
      timestampMs: Date.now(),
      reactions: [],
      isOwn: true,
      call: { kind: 'call', minutes },
    });
    setLeaveCallOpen(false);
    setCall(null);
    setCallChatOpen(false);
  };

  const close = () => {
    closeMessages();
    setSelectedId(null);
  };

  const leaveGroup = () => {
    if (!selectedId) return;
    setLeftIds(prev => [...prev, selectedId]);
    setLeaveConfirmOpen(false);
    setGroupSettingsOpen(false);
    setSelectedId(null);
  };

  const titleAvatar = selectedItem ? (
    <span className="relative flex shrink-0">
      <ConversationAvatar
        size="sm"
        displayName={selectedItem.displayName}
        avatarUrl={selectedItem.avatarUrl}
        isGroup={selectedItem.isGroup}
        isGuidance={selectedItem.isGuidance}
        memberAvatars={selectedItem.memberAvatars}
      />
      <PresenceIndicator presence={selectedItem.presence} />
    </span>
  ) : undefined;

  const searchResults = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    if (!query) return [];
    return Object.values(USERS)
      .filter(u => u.id !== 'me' && !groupMembers.some(m => m.id === u.id) && u.name.toLowerCase().includes(query))
      .map(u => ({ id: u.id, displayName: u.name, avatarUrl: u.avatar }));
  }, [memberSearch, groupMembers]);

  const setMembers = (ids: string[]) => {
    if (selectedId) setMemberIds(prev => ({ ...prev, [selectedId]: ids }));
  };

  return (
    <>
      {/* Production's single floating entry point, bottom-right. It carries the
          unread badge and doubles as the close control while the panel is open. */}
      <FloatingChatLauncher
        isOpen={isOpen}
        unreadCount={unreadCount}
        // On a small screen the panel goes fullscreen, so the bubble would sit
        // on top of it — production hides it in exactly this case.
        hidden={isSmallScreen && isOpen}
        onClick={() => (isOpen ? close() : openMessages())}
        openLabel={t('launcher.open')}
        closeLabel={t('launcher.close')}
        unreadLabel={t('launcher.unreadLabel')}
      />

      <ChatPanel
        open={isOpen}
        title={selected ? selected.name : t('panel.title')}
        onClose={close}
        closeLabel={t('launcher.close')}
        // The back arrow only exists inside a thread — it returns to the list.
        onBack={selected ? () => setSelectedId(null) : undefined}
        backLabel={t('thread.back')}
        // The gear is about chat in general; a conversation's own options are in its header menu.
        // In a thread the panel hands the gear its expand and sound toggles.
        settingsMenu={toggles => (
          <ChatSettingsMenu
            {...toggles}
            label={t('panel.settings')}
            statusLabel={ownStatus ? t('status.change') : t('status.set')}
            onEditStatus={() => setStatusDialogOpen(true)}
            notificationSettingsLabel={t('panel.settings')}
            onOpenNotificationSettings={() => {
              close();
              navigate(NOTIFICATION_SETTINGS_URL);
            }}
          />
        )}
        // Your own status, under the title of the list.
        subtitle={
          !selected && ownStatus ? (
            <button
              type="button"
              onClick={() => setStatusDialogOpen(true)}
              aria-label={t('status.edit', { status: ownStatus })}
              className="min-w-0 truncate rounded-sm text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {ownStatus}
            </button>
          ) : undefined
        }
        expandLabel={t('panel.expand')}
        collapseLabel={t('panel.collapse')}
        muteSoundLabel={t('panel.muteSound')}
        unmuteSoundLabel={t('panel.unmuteSound')}
        titleAvatar={titleAvatar}
        // Tapping a group's picture or name opens its settings.
        onTitleClick={isGroup ? () => setGroupSettingsOpen(true) : undefined}
        titleActionLabel={isGroup ? t('group.settings') : undefined}
        headerActions={
          selected && selected.type !== 'space' ? (
            <div className="flex items-center gap-1">
              {/* Start-call buttons, as production shows them while no call runs here. */}
              {!call && (
                <CallControls
                  startAudioLabel={t('call.startAudio')}
                  startVideoLabel={t('call.startVideo')}
                  onStartAudio={() => startCall('voice')}
                  onStartVideo={() => startCall('video')}
                />
              )}
              {isGroup && (
                <ChatOptionsMenu
                  label={t('thread.options')}
                  settingsLabel={t('group.settings')}
                  onOpenSettings={() => setGroupSettingsOpen(true)}
                  leaveLabel={t('group.leave')}
                  onLeave={() => setLeaveConfirmOpen(true)}
                />
              )}
            </div>
          ) : isGroup ? (
            <ChatOptionsMenu
              label={t('thread.options')}
              settingsLabel={t('group.settings')}
              onOpenSettings={() => setGroupSettingsOpen(true)}
              leaveLabel={t('group.leave')}
              onLeave={() => setLeaveConfirmOpen(true)}
            />
          ) : undefined
        }
      >
        {selected ? (
          <ChatThreadView
            conversation={toChatThreadHeader(selected)}
            messages={messages}
            messagesLoading={false}
            currentUser={CURRENT_USER}
            canReact={true}
            draft={draft}
            onDraftChange={setDraft}
            onSendMessage={send}
          />
        ) : (
          <ChatConversationList
            conversations={conversations}
            isLoading={false}
            onSelectConversation={setSelectedId}
            onNewMessage={() => {}}
            onTogglePin={togglePin}
            onCopyLink={id => void navigator.clipboard?.writeText(`${window.location.origin}/messages/${id}`)}
          />
        )}
      </ChatPanel>

      {call && callConversation && callItem && (
        <CallWithChatOverlay
          open={true}
          label={t('call.overlayLabel')}
          closeLabel={t('call.close')}
          onRequestClose={() => setLeaveCallOpen(true)}
          licenseHref="#"
          licenseLabel={t('call.license')}
          licenseNewTabLabel={t('call.opensInNewTab')}
          confirm={{
            open: leaveCallOpen,
            title: t('call.leaveConfirm.title'),
            description: t(callItem.isGroup ? 'call.leaveConfirm.description' : 'call.leaveConfirm.descriptionDirect'),
            confirmLabel: t('call.leaveConfirm.confirm'),
            cancelLabel: t('call.leaveConfirm.cancel'),
            onConfirm: leaveCall,
            onCancel: () => setLeaveCallOpen(false),
          }}
          startedAt={call.startedAt}
          chatOpen={callChatOpen}
          onChatOpenChange={setCallChat}
          hasUnread={callUnread}
          chatHeader={
            <>
              <ConversationAvatar
                size="sm"
                displayName={callItem.displayName}
                avatarUrl={callItem.avatarUrl}
                isGroup={callItem.isGroup}
                isGuidance={callItem.isGuidance}
                memberAvatars={callItem.memberAvatars}
              />
              <span className="min-w-0 flex-1 truncate text-body-emphasis">{callConversation.name}</span>
            </>
          }
          chat={
            <ChatThreadView
              conversation={toChatThreadHeader(callConversation)}
              messages={callMessages}
              messagesLoading={false}
              currentUser={CURRENT_USER}
              canReact={true}
              draft={callDraft}
              onDraftChange={setCallDraft}
              onSendMessage={content => {
                sendTo(call.conversationId, content);
                setCallDraft('');
              }}
            />
          }
        >
          <MockCallScreen
            media={call.media}
            onLeave={leaveCall}
            participants={[
              { id: 'me', name: USERS.me.name, avatarUrl: USERS.me.avatar },
              ...(callConversation.members ?? [])
                .filter(m => m.id !== 'me')
                .map(m => ({ id: m.id, name: m.name, avatarUrl: m.avatar })),
            ]}
          />
        </CallWithChatOverlay>
      )}

      <SetStatusDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        statusMessage={ownStatus}
        onSave={setOwnStatus}
        showOnline={showOnline}
        onShowOnlineChange={setShowOnline}
      />

      {selected && isGroup && (
        <>
          <GroupSettingsDialog
            open={groupSettingsOpen}
            onOpenChange={open => {
              setGroupSettingsOpen(open);
              if (!open) setMemberSearch('');
            }}
            displayName={selected.name}
            members={[
              { id: 'me', name: USERS.me.name, avatarUrl: USERS.me.avatar, isCurrentUser: true },
              ...groupMembers,
            ]}
            avatarSlot={
              <span className="flex items-center gap-3 p-1">
                <GroupAvatar members={groupMembers} size="lg" />
                <span className="text-control text-muted-foreground">{t('group.avatar.edit')}</span>
              </span>
            }
            searchQuery={memberSearch}
            onSearchChange={setMemberSearch}
            searchResults={searchResults}
            onAddMember={id => setMembers([...groupMembers.map(m => m.id), id])}
            onRemoveMember={id => setMembers(groupMembers.map(m => m.id).filter(m => m !== id))}
            onLeaveGroup={leaveGroup}
            onSave={name => {
              setRenamed(prev => ({ ...prev, [selected.id]: name.trim() || selected.name }));
              setGroupSettingsOpen(false);
            }}
          />
          <ConfirmationDialog
            open={leaveConfirmOpen}
            onOpenChange={setLeaveConfirmOpen}
            title={t('group.leaveConfirm.title')}
            description={t('group.leaveConfirm.description')}
            confirmLabel={t('group.leaveConfirm.confirm')}
            variant="destructive"
            onConfirm={leaveGroup}
          />
        </>
      )}
    </>
  );
}
