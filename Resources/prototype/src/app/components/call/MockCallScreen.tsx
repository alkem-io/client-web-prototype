import { Hand, Mic, MicOff, PhoneOff, ScreenShare, Settings, Video, VideoOff } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/crd/lib/utils';

/**
 * A stand-in for the embedded call UI (Element Call), which only runs against a
 * real chat server. Drawn roughly: dark tiles, one per person, and a row of
 * controls with a red leave button. Not part of any ask to production — in
 * client-web this is `CallWidgetFrame`.
 */

export type MockCallParticipant = { id: string; name: string; avatarUrl?: string };

type MockCallScreenProps = {
  participants: MockCallParticipant[];
  /** A voice call starts with every camera off. */
  media: 'video' | 'voice';
  onLeave: () => void;
};

const controlClass =
  'flex size-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70';

export function MockCallScreen({ participants, media, onLeave }: MockCallScreenProps) {
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(media === 'video');
  const [handUp, setHandUp] = useState(false);
  const columns = participants.length <= 1 ? 1 : participants.length <= 4 ? 2 : 3;

  return (
    <div className="flex h-full flex-col gap-3 bg-[#14181d] p-3 text-white" data-testid="mock-call">
      <div
        className="grid min-h-0 flex-1 gap-2 [grid-auto-rows:minmax(0,1fr)]"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {participants.map((p, index) => {
          const isMe = p.id === 'me';
          const showVideo = isMe ? camOn : media === 'video' && index % 3 !== 2;
          return (
            <div
              key={p.id}
              className="relative flex min-h-0 items-center justify-center overflow-hidden rounded-lg bg-[#232a32]"
            >
              {showVideo && p.avatarUrl ? (
                <img src={p.avatarUrl} alt="" className="absolute inset-0 size-full object-cover opacity-90" />
              ) : p.avatarUrl ? (
                <img src={p.avatarUrl} alt="" className="size-16 rounded-full object-cover" />
              ) : (
                <span className="flex size-16 items-center justify-center rounded-full bg-[#3b6e8f] text-lg font-semibold">
                  {p.name.charAt(0)}
                </span>
              )}
              <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-caption">
                {isMe && !micOn && <MicOff aria-hidden="true" className="size-3" />}
                {isMe && handUp && <Hand aria-hidden="true" className="size-3" />}
                {isMe ? 'You' : p.name}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
        <button type="button" className={controlClass} aria-pressed={!micOn} aria-label={micOn ? 'Mute' : 'Unmute'} onClick={() => setMicOn(v => !v)}>
          {micOn ? <Mic aria-hidden="true" className="size-5" /> : <MicOff aria-hidden="true" className="size-5" />}
        </button>
        <button type="button" className={controlClass} aria-pressed={!camOn} aria-label={camOn ? 'Stop video' : 'Start video'} onClick={() => setCamOn(v => !v)}>
          {camOn ? <Video aria-hidden="true" className="size-5" /> : <VideoOff aria-hidden="true" className="size-5" />}
        </button>
        <button type="button" className={cn(controlClass, 'max-sm:hidden')} aria-label="Share screen">
          <ScreenShare aria-hidden="true" className="size-5" />
        </button>
        <button type="button" className={cn(controlClass, handUp && 'bg-white text-[#14181d] hover:bg-white/90')} aria-pressed={handUp} aria-label="Raise hand" onClick={() => setHandUp(v => !v)}>
          <Hand aria-hidden="true" className="size-5" />
        </button>
        <button type="button" className={controlClass} aria-label="Settings">
          <Settings aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          onClick={onLeave}
          aria-label="Leave"
          className="flex h-11 w-16 items-center justify-center rounded-full bg-[#e5484d] text-white hover:bg-[#d13d42] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <PhoneOff aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  );
}
