import type { ImportProgress } from "@mc-studio/bedrock";
import { useEffect, useRef, useState } from "react";
import { importArchive } from "../store/background.js";
import { useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";

interface Props {
  file: File;
  onClose: () => void;
  onImported: () => void;
  onError: (message: string) => void;
}

export function ImportPanel({ file, onClose, onImported, onError }: Props) {
  const [progress, setProgress] = useState<ImportProgress>({
    percent: 0, files: 0, stage: "正在读取压缩包…",
  });
  const task = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    async function load() {
      const { settings, snapshot, missing } = await importArchive(file, signal, setProgress);
      if (missing && !window.confirm(
        "仅检测到一个包。是否在新项目中补齐" + missing + "并关联两个包？原文件不会修改。",
      )) return;
      setProgress((p) => ({ ...p, percent: 100, stage: "正在打开项目…" }));
      await useProjectStore.getState().initProject(settings, snapshot, signal);
      onImported();
    }
    void load().catch((error) => {
      if (!signal.aborted) onError("导入失败：" + (error instanceof Error ? error.message : String(error)));
    }).finally(() => {
      if (!signal.aborted) onClose();
    });
    return () => controller.abort();
  }, [file]);
  function cancel() {
    task.current?.abort();
    onClose();
  }
  return (
    <Panel layout="confirm" title="正在导入项目" onClose={cancel}>
      <div className="space-y-3 p-5 text-sm">
        <div className="flex justify-between gap-4">
          <span className="truncate">{file.name}</span>
          <span className="tabular-nums text-emerald-300">{progress.percent}%</span>
        </div>
        <progress className="h-2 w-full accent-emerald-400" aria-label="导入进度"
          value={progress.percent} max={100} />
        <p>已处理 {progress.files.toLocaleString()} 个文件</p>
        <p role="status" className="text-zinc-400">{progress.stage}</p>
        <div className="flex justify-end">
          <button type="button" className="action ghost-outline" onClick={cancel}>取消导入</button>
        </div>
      </div>
    </Panel>
  );
}
