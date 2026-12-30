import { CapsuleSeek } from "./seek";
import { getPlayModeList } from "@/common/constants/audio";
import Image from "@/components/image";
import { usePlayProgress } from "@/store/play-progress";
import { CapsuleVolume } from "@/components/capsule-volume";
import { SyncedLyric } from "@/components/current-lyric";
import { usePlayState } from "@/pages/mini-player/play-state";
import { seekCompanion, sendCompanionCommand } from "@/pages/mini-player/use-companion-sync";
import { TaskbarPanel } from "./panel";
import { TaskbarArtwork } from "./artwork";
import { TaskbarInline } from "./inline";
import { CapsuleView } from "./view";

const resizeDetails = (expanded: boolean) => { void window.electron.capsuleDetails(expanded).catch(() => {}); };

const playModes = getPlayModeList(14);

export default function TaskbarCapsule() {
  const title = usePlayState(s => s.title);
  const isPlaying = usePlayState(s => s.isPlaying);
  const isSingle = usePlayState(s => s.isSingle);
  const playId = usePlayState(s => s.playId);
  const track = usePlayState(s => s.lyricTrack);
  const volume = usePlayState(s => s.volume);
  const isMuted = usePlayState(s => s.isMuted);
  const cover = usePlayState(s => s.cover);
  const duration = usePlayState(s => s.duration);
  const playMode = usePlayState(s => s.playMode);
  const currentTime = usePlayProgress(s => s.currentTime);
  const params = new URLSearchParams(window.location.search);
  if (params.get("panel") === "1") return <TaskbarPanel />;
  const inline = params.get("inline") === "1";
  const fraction = duration > 0 ? currentTime / duration : 0;
  if (inline) return <TaskbarInline cover={title && <TaskbarArtwork source={cover} />} fraction={fraction} />;
  const artwork = cover && (
    <div className="taskbar-capsule-cover" data-playing={isPlaying}>
      <Image key={cover} src={cover} alt="" width={30} height={30} removeWrapper />
    </div>
  );
  const lyric = <SyncedLyric key={playId} {...track} variant="capsule" fallbackTitle={title} />;
  return (
    <CapsuleView
      onDetailsChange={resizeDetails}
      onDrag={(phase, dx, dy, resize) => window.electron.capsuleDrag(phase, dx, dy, resize)}
      title={title}
      isPlaying={isPlaying}
      isSingle={isSingle}
      lyric={lyric}
      cover={artwork}
      progress={duration > 0 && (
        <CapsuleSeek key={JSON.stringify([playId, track?.cid])} variant="floating" elapsed={currentTime} duration={duration}
          onSeek={currentTime => seekCompanion(currentTime, playId, track?.cid)} />
      )}
      volumeControl={(
        <>
        <button type="button" disabled={!title} aria-label="切换播放模式" title="切换播放模式"
          onClick={() => sendCompanionCommand("togglePlayMode")}>
          {playModes.find(mode => mode.value === playMode)?.icon ?? "↻"}
        </button>
        <CapsuleVolume
          volume={volume}
          isMuted={isMuted}
          disabled={!title}
          onVolumeChange={volume => sendCompanionCommand("volume", { volume })}
          onPrevious={isSingle ? undefined : () => sendCompanionCommand("prev")}
          onNext={isSingle ? undefined : () => sendCompanionCommand("next")}
        />
        </>
      )}
      onPrevious={() => sendCompanionCommand("prev")}
      onTogglePlay={() => sendCompanionCommand("togglePlay")}
      onNext={() => sendCompanionCommand("next")}
      onClose={() => window.electron.closeWindow()}
    />
  );
}
