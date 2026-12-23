import { retryAnalysis, useProjectStore } from "../store/projectStore.js";

export function AnalysisNotice() {
  const status = useProjectStore((s) => s.analysisStatus);
  if (status === "ready") return null;
  return (
    <div role="status" className="flex items-center gap-2 p-3 text-sm text-zinc-400">
      {status === "pending" ? "正在校验项目并分析引用…" : (
        <>
          后台分析失败
          <button type="button" className="action ghost-outline" onClick={retryAnalysis}>重试</button>
        </>
      )}
    </div>
  );
}
