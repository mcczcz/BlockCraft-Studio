import { GitCommit, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { type HistoryKey, historyLimit, listVersions, readVersion } from "../store/history.js";
import {
  type CloudCommit,
  cloudCommitLimit,
  deleteCloudCommit,
  listCloudCommits,
  readCloudCommit,
} from "../store/cloudApi.js";
import type { ProjectData } from "../store/projectDatabase.js";
import { commitCloudVersion, useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";
import { SnapshotDiff, changedPaths } from "./SnapshotDiff.js";

export function HistoryPanel({
  onClose,
  onRestore,
}: { onClose: () => void; onRestore: () => void }) {
  const user = useProjectStore((s) => s.user);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const restoreVersion = useProjectStore((s) => s.restoreVersion);
  const historyError = useProjectStore((s) => s.historyError);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const conflict = useProjectStore((s) => s.conflict);
  const [keys, setKeys] = useState<HistoryKey[]>();
  const [commits, setCommits] = useState<CloudCommit[]>();
  const [index, setIndex] = useState(0);
  const [version, setVersion] = useState<ProjectData>();
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [operation, setOperation] = useState<"create" | "delete" | null>(null);
  const commitBusy = operation !== null;
  const selectedCommit = commits?.[index];
  const full = (commits?.length ?? 0) >= cloudCommitLimit;
  const [commitError, setCommitError] = useState("");
  const paths = useMemo(
    () => (version ? changedPaths(snapshot, version.snapshot) : []),
    [snapshot, version],
  );
  const metadataChanged =
    version && (version.projectName !== projectName || version.namespace !== namespace);
  useEffect(() => {
    let active = true;
    (user ? listCloudCommits(user, projectId) : listVersions({ user, projectId })).then(
      (list) => {
        if (!active) return;
        if (user) setCommits(list as CloudCommit[]);
        else setKeys(list as HistoryKey[]);
      },
      () => { if (active) setFailed(true); },
    );
    return () => {
      active = false;
    };
  }, [user, projectId]);
  useEffect(() => {
    const commit = commits?.[index];
    const key = keys?.[index];
    if (!commit && !key) return;
    let active = true;
    (user ? readCloudCommit(user, projectId, commit!.id) : readVersion(key!)).then(
      (data) => {
        if (active) setVersion(data);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [keys, commits, index, user, projectId]);

  async function changeVersion(action: "create" | "delete") {
    if (!user || !commits) return;
    if (action === "delete") {
      if (!selectedCommit) return;
      const time = new Date(selectedCommit.createdAt).toLocaleString("zh-CN");
      if (!window.confirm(`永久删除版本「${selectedCommit.message}」（${time}）？当前项目内容不变，删除后无法恢复此版本。`)) return;
    }
    setOperation(action);
    setCommitError("");
    setConfirm(false);
    try {
      if (action === "create") {
        await commitCloudVersion(message.trim());
        setMessage("");
      } else if (selectedCommit) {
        await deleteCloudCommit(user, projectId, selectedCommit.id);
      }
      setCommits(undefined);
      setVersion(undefined);
      setFailed(false);
      setIndex(0);
      try {
        setCommits(await listCloudCommits(user, projectId));
      } catch {
        setCommitError("版本已更新，列表刷新失败。请重新打开历史版本。");
        setFailed(true);
      }
    } catch (err) {
      setCommitError(err instanceof Error ? err.message : "版本操作失败，请重试。");
    } finally {
      setOperation(null);
    }
  }

  return (
    <Panel title="历史版本" layout="picker" onClose={() => { if (!commitBusy) onClose(); }}>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
        <div>
          <h3 className="break-all font-semibold">{projectName}</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {user
              ? "自动保存只更新云端项目。填写说明并创建版本后，才能在这里对比和恢复。"
              : `当前浏览器为此项目自动保留最近 ${historyLimit} 个编辑前的版本。清除网站数据会删除历史记录。`}
          </p>
        </div>
        {user && (
          <div className="space-y-2">
            <p role="status" className="text-xs text-zinc-300">
              {saveStatus === "saved" ? "已保存到云端" : saveStatus === "pending" ? "正在保存…" : "云端保存失败"}
              {commits?.[0] && (
                <> · 最近版本：{new Date(commits[0].createdAt).toLocaleString("zh-CN")} · {commits[0].message}</>
              )}
            </p>
            {commits && (
              <p className={full ? "text-sm text-amber-300" : "text-xs text-zinc-400"}>
                云端版本 {commits.length} / {cloudCommitLimit} · {full
                  ? "已达上限，请手动删除旧版本后再创建。自动保存不受版本数限制。"
                  : "仅手动删除，不会自动清理。"}
              </p>
            )}
            {index === 0 && version && !failed && (
              <p className="text-xs text-zinc-400">
                {paths.length || metadataChanged
                  ? `与最近版本相比，${paths.length} 个文件有变化${metadataChanged ? "，项目设置也有变化" : ""}。`
                  : "当前项目与最近版本一致。"}
              </p>
            )}
            <div className="flex gap-2">
              <input
                className="control min-w-0 flex-1"
                aria-label="版本说明"
                value={message}
                disabled={commitBusy || full}
                maxLength={200}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="版本说明，例如：完成红宝石剑"
              />
              <button
                type="button"
                className="action primary"
                disabled={commitBusy || full || !message.trim() || conflict || !commits}
                onClick={() => void changeVersion("create")}
              >
                <GitCommit size={16} />{operation === "create" ? "创建中…" : "创建版本"}
              </button>
            </div>
            {conflict && <p role="alert">请先关闭此面板，解决云端保存冲突。</p>}
            {commitError && <p role="alert" className="text-sm text-red-300">{commitError}</p>}
          </div>
        )}
        {historyError && (
          <p role="alert" className="text-amber-300">
            最近的历史版本保存失败，请检查浏览器存储空间。
          </p>
        )}
        {!!(user ? commits?.length : keys?.length) && (
          <label className="grid gap-2">
            <span>对比当前项目与以下版本</span>
            <select
              className="control w-full"
              value={index}
              disabled={commitBusy}
              onChange={(event) => {
                setIndex(Number(event.target.value));
                setVersion(undefined);
                setConfirm(false);
                setFailed(false);
              }}
            >
              {(user ? commits : keys)?.map((item, i) => {
                const label = user ? (item as CloudCommit).message : i === 0 ? "最近一次编辑前" : `前 ${i + 1} 版`;
                const time = user ? (item as CloudCommit).createdAt : (item as HistoryKey)[2];
                return <option key={user ? (item as CloudCommit).id : (item as HistoryKey)[3]} value={i}>
                  {new Date(time).toLocaleString("zh-CN")} · {label}
                </option>
              })}
            </select>
          </label>
        )}
        {user && selectedCommit && (
          <div className="flex justify-end">
            <button
              type="button"
              className="action danger text-sm"
              disabled={commitBusy}
              onClick={() => void changeVersion("delete")}
            >
              <Trash2 size={15} />{operation === "delete" ? "删除中…" : "删除所选版本"}
            </button>
          </div>
        )}
        {failed ? (
          <p role="alert" className="text-red-300">
            读取历史失败，请重新打开历史版本。
          </p>
        ) : (user ? commits?.length === 0 : keys?.length === 0) ? (
          <p className="rounded-xl border border-dashed border-ink/12 p-8 text-center text-zinc-400">
            {user ? "还没有云端版本。填写版本说明，创建第一个可恢复的版本。" : "还没有本机历史版本。编辑项目后会自动记录。"}
          </p>
        ) : !version ? (
          <p className="text-zinc-400">正在读取历史版本…</p>
        ) : (
          <>
            {metadataChanged && (
              <p className="break-all rounded-xl bg-zinc-800 p-3 text-sm">
                {projectName} · {namespace} → {version.projectName} · {version.namespace}
              </p>
            )}
            <SnapshotDiff key={index} paths={paths} before={snapshot} after={version.snapshot} />
          </>
        )}
      </div>
      {!failed && !commitBusy && version && (metadataChanged || !!paths.length) && (
        <div className="shrink-0 border-t border-ink/8 p-4">
          {confirm && (
            <p role="alert" className="mb-3 text-amber-200">
              将用所选版本替换当前项目，并自动保存到{user ? "云端" : "本机"}。恢复后可撤销。
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="action"
              onClick={() => (confirm ? setConfirm(false) : onClose())}
            >
              取消
            </button>
            <button
              type="button"
              className="action primary"
              onClick={() => {
                if (!confirm) return setConfirm(true);
                restoreVersion(version);
                onRestore();
              }}
            >
              <RotateCcw size={16} />
              {confirm ? "确认恢复" : "恢复此版本"}
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}
