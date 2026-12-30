import { useMemo } from "react";
import { QueueUndo, removeFromQueue } from "@/components/playlist-panel/queue-undo";
import { LocalSourceList } from "@/components/local-source";
import { linkedFile, useLocalSources } from "@/store/local-source";
import LibraryCleanup from "@/components/library-cleanup";
import { playlistSignature } from "@/components/library-cleanup/model";
import ScrollContainer from "@/components/scroll-container";
import { usePlayList, type PlayData } from "@/store/play-list";
import { PlaylistTransfer } from "./playlist-transfer";
import LocalCollections from "./local-collection";
import { PendingParts } from "./pending-parts";

export default function SongManagement() {
  const list = usePlayList(state => state.list);
  const links = useLocalSources(state => state.links);
  const currentId = usePlayList(state => state.playId);
  const cleanupSongs = useMemo(() => list.map(song => ({ ...song, linked: Boolean(linkedFile(song, links)) })), [list, links]);

  async function remove(ids: string[], expectedSignature: string) {
    const state = usePlayList.getState();
    const live = state.list.map(song => ({ ...song, linked: Boolean(linkedFile(song)) }));
    if (playlistSignature(live) !== expectedSignature) return [];
    const wanted = new Set(ids);
    const removed = live.filter(song =>
      song.source !== "local" && !song.linked && song.id !== state.playId && wanted.has(song.id),
    ).map(song => song.id);
    if (removed.length) removeFromQueue(removed);
    return removed;
  }

  return (
    <ScrollContainer className="h-full">
      <main className="mx-auto max-w-3xl space-y-6 p-5">
        <h1 className="text-xl font-semibold">歌曲管理</h1>
        <LocalCollections queue={list} />
        <PlaylistTransfer list={list} />
        <PendingParts list={list} currentId={currentId} />
        <LocalSourceList />
        <QueueUndo />
        <LibraryCleanup songs={cleanupSongs} currentId={currentId} onRemove={remove} />
      </main>
    </ScrollContainer>
  );
}
