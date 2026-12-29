import {
  NAMESPACE_REGEX,
  TARGET_FORMAT_VERSION,
  isEngineVersion,
  type ProjectSettings,
  VirtualFileSystem,
  readProjectSettings,
} from "@mc-studio/bedrock";
import { ArrowLeft, Check, FolderPlus, History, Package, Settings2, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteCloudProject } from "../store/cloudApi.js";
import { listRecentProjects, type RecentProject } from "../store/projectDatabase.js";
import { deleteLocalProject, useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";
import { PngInput } from "./PngInput.js";
import {
  Dependencies,
  type DependencyDraft,
  readDraft,
  parseDependencies,
} from "./Dependencies.js";

type Mode = "projects" | "new" | "settings";
interface Props {
  initial: Mode;
  onClose: () => void;
  onOpen: (resume: boolean) => void;
  onHistory: () => void;
}

export function ProjectPanel({ initial, onClose, onOpen, onHistory }: Props) {
  const recent = useProjectStore((s) => s.recent);
  const projectId = useProjectStore((s) => s.projectId);
  const projectName = useProjectStore((s) => s.projectName);
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const openProject = useProjectStore((s) => s.openProject);
  const initProject = useProjectStore((s) => s.initProject);
  const updateSettings = useProjectStore((s) => s.updateSettings);
  const user = useProjectStore((s) => s.user);
  const uploadLocal = useProjectStore((s) => s.uploadLocal);
  const historyError = useProjectStore((s) => s.historyError);
  const [mode, setMode] = useState<Mode>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<(typeof recent)[number]>();
  const [migrate, setMigrate] = useState(false);
  const [name, setName] = useState("");
  const [ns, setNs] = useState("");
  const [description, setDescription] = useState("");
  const [version, setVersion] = useState("1.0.0");
  const [engine, setEngine] = useState<string>(TARGET_FORMAT_VERSION);
  const [dependencies, setDependencies] = useState<DependencyDraft>();
  const [icon, setIcon] = useState<string | null>();
  const [local, setLocal] = useState<RecentProject[] | null>(null);
  const existing = snapshot.files["RP/pack_icon.png"] ?? snapshot.files["BP/pack_icon.png"];
  const preview =
    icon === undefined && mode === "settings" && existing?.kind === "binary"
      ? existing.base64
      : icon;
  function changeMode(next: Mode) {
    setError("");
    try {
      const vfs = next === "settings" ? VirtualFileSystem.fromSnapshot(snapshot) : null;
      const settings = vfs ? readProjectSettings(vfs) : null;
      setDependencies(vfs ? readDraft(vfs) : undefined);
      setName(settings?.name ?? "");
      setNs(settings ? namespace : "");
      setDescription(settings?.description ?? "");
      setVersion(settings?.version.join(".") ?? "1.0.0");
      setEngine(settings?.minEngineVersion?.join(".") ?? TARGET_FORMAT_VERSION);
      setIcon(undefined);
      setMigrate(false);
      setMode(next);
    } catch {
      setError("请先在项目文件中修复 manifest.json，再修改项目设置。");
    }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  if (deleting && user) {
    function cancelDelete() {
      if (busy) return;
      setDeleting(undefined);
      setError("");
    }
    return (
      <Panel key="delete" layout="confirm" title="永久删除云端项目" onClose={cancelDelete}>
        <div className="space-y-4 p-4">
          <p className="break-all">确定删除「{deleting.projectName}」及其全部云端历史版本？</p>
          <p className="text-sm text-amber-300">此操作无法撤销。请先确认已经导出需要的备份。</p>
          {error && <p role="alert" className="text-red-300">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="action" disabled={busy} onClick={cancelDelete}>取消</button>
            <button
              type="button"
              className="action danger"
              disabled={busy || deleting.id === projectId}
              onClick={() => void run(async () => {
                const active = useProjectStore.getState().projectId;
                if (active === deleting.id) throw new Error("请先切换到其他项目。");
                if (!deleting.revision) throw new Error("请刷新后再删除云端项目。");
                await deleteCloudProject(user, deleting.id, deleting.revision, active);
                useProjectStore.setState((state) => ({
                  recent: state.recent.filter((item) => item.id !== deleting.id),
                }));
                setDeleting(undefined);
              })}
            >
              {busy ? "删除中…" : "永久删除"}
            </button>
          </div>
        </div>
      </Panel>
    );
  }
  const edit = mode === "settings";
  const title = mode === "projects" ? "项目管理" : edit ? "项目设置" : "新建项目";
  return (
    <Panel
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {mode === "projects" ? (
        <div className="space-y-5 p-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              className="action primary"
              onClick={() => changeMode("new")}
            >
              <FolderPlus size={16} />
              新建项目
            </button>
            <button
              type="button"
              className="action border border-ink/12"
              disabled={busy}
              onClick={() => changeMode("settings")}
            >
              <Settings2 size={16} />
              项目设置
            </button>
            <button
              type="button"
              className="action col-span-2 border border-ink/12"
              disabled={busy}
              onClick={onHistory}
            >
              <History size={16} />
              历史版本
              {historyError && <span className="text-xs text-amber-300">记录失败</span>}
            </button>
          </div>
          <section>
            <h3 className="font-semibold">{user ? "个人云端" : "最近项目"}</h3>
            <p className="mt-1 mb-3 text-xs leading-relaxed text-zinc-400">
              {user
                ? "修改会自动保存到云端。需要保留可恢复的版本时，请在「历史版本」中创建版本。"
                : "项目自动保存在此浏览器中。清除网站数据会移除本地项目，请定期导出备份。"}
            </p>
            {user && (
              <div className="mb-4">
                <button
                  type="button"
                  className="action w-full border border-ink/12 text-emerald-300"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => setLocal(local ? null : await listRecentProjects()))
                  }
                >
                  {local ? "收起本机项目" : "选择本机项目上传"}
                </button>
                {local && (
                  <div className="mt-2 space-y-2 rounded-xl bg-zinc-950/60 p-3">
                    <p className="text-xs leading-relaxed text-zinc-400">
                      {local.length
                        ? "上传后会打开新的云端副本，本机原件保持不变。"
                        : "此浏览器中没有本机项目。"}
                    </p>
                    {local.map((item) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate font-medium">{item.projectName}</strong>
                          <span className="block truncate text-xs text-zinc-400">
                            {item.namespace} · {new Date(item.updatedAt).toLocaleString("zh-CN")}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          className="action text-emerald-300"
                          onClick={() =>
                            void run(async () => {
                              await uploadLocal(item.id);
                              onOpen(false);
                            })
                          }
                        >
                          上传
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {recent.map((item) => (
              <div key={item.id} className="mb-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  aria-current={item.id === projectId}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-ink/8 bg-zinc-950/40 p-3 text-left hover:border-ink/20 aria-current:border-emerald-500/50"
                  onClick={() =>
                    void run(async () => {
                      if (item.id !== projectId) await openProject(item.id);
                      onOpen(true);
                    })
                  }
                >
                  <Package size={18} className="shrink-0 text-emerald-300" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate font-medium">
                      {item.id === projectId ? projectName : item.projectName}
                    </strong>
                    <span className="block truncate text-xs text-zinc-400">
                      {item.namespace} · {new Date(item.updatedAt).toLocaleString("zh-CN")}
                    </span>
                  </span>
                  {item.id === projectId && (
                    <Check aria-label="当前项目" size={16} className="text-emerald-300" />
                  )}
                </button>
                {user && item.id !== projectId && (
                  <button
                    type="button"
                    className="action danger shrink-0"
                    title="删除云端项目"
                    aria-label={"删除云端项目「" + item.projectName + "」"}
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      setDeleting(item);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                {!user && (
                  <button
                    type="button"
                    className="action danger shrink-0"
                    title="删除本机项目"
                    aria-label={"删除本机项目「" + item.projectName + "」"}
                    disabled={busy}
                    onClick={() => {
                      if (!window.confirm(`永久删除本机项目「${item.projectName}」及其历史版本？`)) return;
                      void run(async () => {
                        await deleteLocalProject(item.id);
                      });
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      ) : (
        <form
          className="space-y-4 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              if (!name.trim()) throw new Error("请输入项目名称。");
              if (!NAMESPACE_REGEX.test(ns) || ns === "minecraft")
                throw new Error(
                  "请使用 2–32 位小写字母、数字和下划线，以字母开头，不能使用 minecraft。",
                );
              const parts = version.split(".").map(Number);
              if (!/^\d+\.\d+\.\d+$/.test(version) || parts.some((n) => n > 65535))
                throw new Error("版本格式如 1.0.0，每段应介于 0 和 65535 之间。");
              const engineParts = engine.trim().split(".").map(Number);
              if (!/^\d+\.\d+\.\d+$/.test(engine.trim()) || !isEngineVersion(engineParts) ||
                  engineParts[0] < 1 || engineParts.some((n) => n > 65535))
                throw new Error("最低引擎版本请填写三段数字，例如 1.21.100 或 1.26.30。");
              const settings: ProjectSettings = {
                name: name.trim(),
                namespace: ns,
                description,
                version: parts as ProjectSettings["version"],
                minEngineVersion: engineParts,
                icon,
              };
              if (edit) {
                if (dependencies) settings.dependencies = parseDependencies(dependencies);
                updateSettings(settings, migrate);
                onClose();
              } else {
                await initProject(settings);
                onOpen(false);
              }
            });
          }}
        >
          <button className="action px-0" type="button" onClick={() => changeMode("projects")}>
            <ArrowLeft size={16} />
            最近项目
          </button>
          <div className="flex items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-zinc-800">
              {preview ? (
                <img
                  className="size-full object-contain [image-rendering:pixelated]"
                  src={"data:image/png;base64," + preview}
                  alt="包图标"
                />
              ) : (
                <Package size={28} className="text-zinc-500" />
              )}
            </div>
            <div className="flex-1">
              <PngInput
                label={preview ? "更换包图标" : "上传包图标"}
                onLoad={(data) => setIcon(data)}
              />
              {preview && (
                <button type="button" className="action danger" onClick={() => setIcon(null)}>
                  移除图标
                </button>
              )}
            </div>
          </div>
          <label className="grid gap-1.5">
            项目名称
            <input
              required
              className="control"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如，红宝石装备"
            />
          </label>
          <label className="grid gap-1.5">
            命名空间
            <input
              required
              autoCapitalize="off"
              className="control font-mono"
              value={ns}
              onChange={(e) => setNs(e.target.value)}
              placeholder="ruby_gear"
            />
          </label>
          {edit && ns !== namespace && (
            <label className="flex items-start gap-2 rounded-lg bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-200">
              <input
                type="checkbox"
                className="mt-1 shrink-0 accent-emerald-500"
                checked={migrate}
                onChange={(e) => setMigrate(e.target.checked)}
              />
              同步修改 JSON、语言键和函数里的 {namespace}:
              引用。默认只用于新内容，脚本需要手动调整。
            </label>
          )}
          <label className="grid gap-1.5">
            包版本号
            <input
              className="control font-mono"
              required
              value={version}
              onChange={(e) => setVersion(e.target.value)}
            />
          </label>
          <label className="grid gap-1.5">
            最低引擎版本
            <input className="control font-mono" required value={engine}
              placeholder="例如 1.21.100" onChange={(e) => setEngine(e.target.value)} />
            <span className="text-xs leading-5 text-zinc-400">
              修改后同步 BP 和 RP 清单，作为新建物品、方块等的默认格式。已有文件和原版模板保留各自格式，不自动转换组件。
            </span>
          </label>
          <label className="grid gap-1.5">
            项目描述
            <input
              className="control"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="选填"
            />
          </label>
          {edit && dependencies && (
            <Dependencies draft={dependencies} version={version} onChange={setDependencies} />
          )}
          <button type="submit" disabled={busy} className="action primary w-full">
            {edit ? "保存设置" : "创建项目"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="px-4 pb-4 text-red-300">
          {error}
        </p>
      )}
    </Panel>
  );
}
