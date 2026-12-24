import type { VfsSnapshot } from "@mc-studio/bedrock";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";
import { changedPaths, SnapshotDiff } from "./SnapshotDiff.js";

export interface ProposedChange {
  before: VfsSnapshot;
  after: VfsSnapshot;
}

export function ChangePreview({ change, action, onClose, onApplied }: {
  change: ProposedChange;
  action: string;
  onClose: () => void;
  onApplied: () => void;
}) {
  const { before, after } = change;
  const paths = useMemo(() => changedPaths(before, after), [before, after]);
  const stale = useProjectStore((s) => s.snapshot !== before);
  const [error, setError] = useState("");
  function confirm() {
    const state = useProjectStore.getState();
    if (state.snapshot !== before) return;
    try {
      state.applySnapshot(after);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    onApplied();
  }
  return (
    <Panel title={action + "预览"} layout="picker" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <SnapshotDiff before={before} after={after} paths={paths} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/10 p-3">
        {(stale || error) && (
          <p role="alert" className="mr-auto break-all text-red-300">
            {stale ? "项目已变化，请返回重新预览。" : error}
          </p>
        )}
        <button className="action" type="button" onClick={onClose}>返回修改</button>
        <button className="action primary" type="button" disabled={stale || !paths.length} onClick={confirm}>
          确认{action}
        </button>
      </div>
    </Panel>
  );
}
