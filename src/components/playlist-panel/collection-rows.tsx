import { Fragment, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Checkbox } from "@heroui/react";
import { RiArrowDownSLine, RiArrowRightSLine } from "@remixicon/react";
import type { PlayData } from "@/store/play-list";

// Only fold adjacent parts. Moving a later part up would misrepresent the next track.
export function collectParts(items: PlayData[]) {
  const blocks: PlayData[][] = [];
  for (const item of items) {
    const last = blocks.at(-1);
    if (item.type === "mv" && item.source !== "local" && item.bvid && item.cid &&
        last?.[0].type === "mv" && last[0].source !== "local" && last[0].cid && last[0].bvid === item.bvid) {
      last.push(item);
    } else blocks.push([item]);
  }
  return blocks;
}

type SetKeys = Dispatch<SetStateAction<Set<string>>>;
interface Props {
  blocks: PlayData[][];
  playId?: string;
  selected: Set<string>;
  setSelected: SetKeys;
  folded: Set<string>;
  setFolded: SetKeys;
  children: (item: PlayData) => ReactNode;
}

export function CollectionRows({ blocks, playId, selected, setSelected, folded, setFolded, children }: Props) {
  return blocks.map(items => {
    const { id, title } = items[0];
    if (items.length === 1) return <Fragment key={id}>{children(items[0])}</Fragment>;
    const closed = folded.has(id);
    const count = items.filter(row => selected.has(row.id)).length;
    const active = items.find(row => row.id === playId);
    const Arrow = closed ? RiArrowRightSLine : RiArrowDownSLine;
    return (
      <div key={id} className="my-1">
        <div className="bg-default-100 flex items-center gap-2 rounded-lg px-1.5">
          <Checkbox size="sm" aria-label={`选择合集 ${title} 中的 ${items.length} 集`}
            isSelected={count === items.length} isIndeterminate={count > 0 && count < items.length}
            onValueChange={checked => setSelected(previous => {
              const next = new Set(previous);
              for (const item of items) {
                if (checked) next.add(item.id);
                else next.delete(item.id);
              }
              return next;
            })} />
          <button type="button" aria-expanded={!closed} title={title}
            className="flex min-w-0 flex-1 items-center gap-1 py-2 text-left text-xs"
            onClick={() => setFolded(previous => {
              const next = new Set(previous);
              if (next.has(id)) next.delete(id);
              else next.add(id);
              return next;
            })}>
            <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
            {closed && active && <span className="text-primary">{active.pageIndex ? "P" + active.pageIndex : "当前"}</span>}
            <span className="text-default-500 tabular-nums">{count ? `已选 ${count}/${items.length}` : `${items.length} 集`}</span>
            <Arrow size={15} />
          </button>
        </div>
        {!closed && <div className="border-divider ml-2 border-l pl-1">{items.map(children)}</div>}
      </div>
    );
  });
}
