import {
  type CreateItemFromTemplateInput,
  type ItemDefinitionInput,
  type ItemMenuCategory,
  type ProjectSettings,
  type Recipe,
  type ValidationResult,
  type VfsSnapshot,
  VirtualFileSystem,
  addItemToVfs,
  bindItemTexture,
  createEmptyAddonProject,
  createItemFromTemplate,
  deleteItemFile,
  isRecipeFilePath,
  readProjectSettings,
  removeItemComponent,
  setItemComponent,
  setProjectIcon,
  updateItemMeta,
  updateProjectSettings,
  type ProjectReferences,
  writeRecipe,
  writeTexture,
} from "@mc-studio/bedrock";
import { analyze, exportArchive as compressArchive } from "./background.js";
import { scriptArchive, type ScriptBuild } from "../components/scripts/scriptBuild.js";
import { create } from "zustand";
import { deleteProjectHistory, saveVersion } from "./history.js";
import { hasUnsavedDrafts } from "./draftGuard.js";
import { rememberLocation, savedPath } from "./editorLocation.js";
import {
  type CloudUser,
  CloudError,
  currentUser,
  listCloudProjects,
  readCloudProject,
  saveCloudProject,
} from "./cloudApi.js";

import {
  type ProjectData,
  type RecentProject,
  listRecentProjects,
  deleteProject,
  readProject,
  saveProject,
} from "./projectDatabase.js";

interface ProjectState extends ProjectData {
  projectId: string;
  recent: (RecentProject & { revision?: string })[];
  saveStatus: "pending" | "saved" | "error";
  user: CloudUser | null;
  revision: string | null;
  saveError: string;
  conflict: boolean;
  past: ProjectData[];
  future: ProjectData[];
  undo: () => void;
  redo: () => void;
  openProject: (id: string) => Promise<void>;
  uploadLocal: (id: string) => Promise<void>;
  updateSettings: (settings: ProjectSettings, migrate: boolean) => void;
  changeTexture: (input: {
    itemPath?: string;
    path: string;
    png?: string;
    replace?: boolean;
  }) => void;
  paths: string[];
  analysisStatus: "pending" | "ready" | "error";
  validation: ValidationResult;
  references: ProjectReferences;
  initProject: (settings: ProjectSettings, imported?: VfsSnapshot, signal?: AbortSignal) => Promise<void>;
  focusRange?: { start: number; end: number };
  selectFile: (path: string, focusRange?: ProjectState["focusRange"]) => void;
  updateTextFile: (path: string, content: string) => void;
  addItem: (input: Omit<ItemDefinitionInput, "namespace">) => void;
  addItemFromTemplate: (input: Omit<CreateItemFromTemplateInput, "namespace">) => string;
  removeItem: (path: string) => void;
  saveRecipe: (recipe: Recipe, path?: string, keepSelection?: boolean, template?: string) => void;
  removeRecipe: (path: string) => void;
  setItemComponentValue: (path: string, componentId: string, value: unknown) => void;
  deleteItemComponent: (path: string, componentId: string) => void;
  patchItemMeta: (
    path: string,
    patch: { menuCategory?: ItemMenuCategory; displayNameZh?: string; displayNameEn?: string },
  ) => void;
  applySnapshot: (snapshot: VfsSnapshot, selectedPath?: string | null) => void;
  restoreVersion: (project: ProjectData) => void;
  historyError: boolean;

  exportArchive: (scripts?: ScriptBuild) => Promise<Uint8Array<ArrayBuffer>>;
}

function emptyAnalysis(): Pick<ProjectState, "validation" | "references" | "analysisStatus"> {
  return {
    analysisStatus: "pending",
    validation: { valid: false, issues: [] },
    references: { nodes: new Map(), byPath: new Map(), issues: [], skipped: [] },
  };
}

function createInitialState() {
  const vfs = createEmptyAddonProject({
    name: "团队示例包",
    description: "由 MC Addon Studio 创建",
    namespace: "myteam",
  });
  const demo = addItemToVfs(vfs, {
    namespace: "myteam",
    id: "ruby_sword",
    displayNameZh: "红宝石剑",
    displayNameEn: "Ruby Sword",
    category: "equipment",
    maxStackSize: 1,
    damage: 10,
    durability: 1200,
    handEquipped: true,
  });
  return {
    projectName: "团队示例包",
    namespace: "myteam",
    snapshot: vfs.toSnapshot(),
    selectedPath: demo.itemPath,
    paths: vfs.listFiles(),
    ...emptyAnalysis(),
  };
}

function capture({ projectName, namespace, selectedPath, snapshot }: ProjectData): ProjectData {
  return { projectName, namespace, selectedPath, snapshot };
}

function restore(project: ProjectData, switching = false) {
  return {
    ...project,
    paths: Object.keys(project.snapshot.files).sort(),
    ...(switching ? emptyAnalysis() : { analysisStatus: "pending" as const }),
  };
}

export const useProjectStore = create<ProjectState>((set, get) => {
  let lastEdit = { key: "", time: 0 };

  function commit(
    source: VirtualFileSystem | VfsSnapshot,
    changes: Partial<Omit<ProjectData, "snapshot">> = {},
    key = "",
  ) {
    const state = get();
    const now = Date.now();
    const merge = key && key === lastEdit.key && now - lastEdit.time < 650;
    lastEdit = { key, time: now };
    const snapshot = source instanceof VirtualFileSystem ? source.toSnapshot() : source;
    const paths = source instanceof VirtualFileSystem ? Object.keys(snapshot.files).sort() : state.paths;
    set({
      ...changes,
      snapshot,
      paths: paths === state.paths || (paths.length === state.paths.length &&
        paths.every((path, i) => path === state.paths[i])) ? state.paths : paths,
      analysisStatus: "pending",
      past: merge ? state.past : [...state.past.slice(-49), capture(state)],
      future: [],
    });
  }

  function switchProject(projectId: string, project: ProjectData, revision: string | null = null) {
    lastEdit.key = "";
    cloudBase = revision ? project.snapshot : undefined;
    set({
      ...restore(capture(project), true),
      selectedPath: savedPath({ projectId, user: get().user }, project),
      focusRange: undefined,
      projectId,
      revision,
      past: [],
      future: [],
      saveStatus: revision ? "saved" : "pending",
      saveError: "",
      conflict: false,
    });
  }

  function current() {
    return VirtualFileSystem.fromSnapshot(get().snapshot);
  }

  return {
    ...createInitialState(),
    projectId: crypto.randomUUID(),
    historyError: false,
    recent: [],
    saveStatus: "pending",
    user: null,
    revision: null,
    saveError: "",
    conflict: false,
    past: [],
    future: [],
    undo() {
      const state = get();
      const previous = state.past.at(-1);
      if (!previous) return;
      lastEdit.key = "";
      set({
        ...restore(previous),
        past: state.past.slice(0, -1),
        future: [...state.future, capture(state)],
      });
    },
    redo() {
      const state = get();
      const next = state.future.at(-1);
      if (!next) return;
      lastEdit.key = "";
      set({
        ...restore(next),
        past: [...state.past, capture(state)],
        future: state.future.slice(0, -1),
      });
    },
    async openProject(id) {
      const { user } = get();
      if (user) {
        const project = await readCloudProject(user, id);
        await flushProject();
        switchProject(id, project, project.revision);
      } else {
        const project = await readProject(id);
        await flushProject();
        switchProject(id, project);
      }
    },
    async uploadLocal(id) {
      const { user } = get();
      if (!user) return;
      const project = await readProject(id);
      await flushProject();
      const summary = await saveCloudProject(user, crypto.randomUUID(), project, null);
      set({ recent: [summary, ...get().recent] });
      switchProject(summary.id, project, summary.revision);
    },
    async initProject(settings, imported, signal) {
      let snapshot = imported;
      if (!snapshot) {
        const vfs = createEmptyAddonProject(settings);
        setProjectIcon(vfs, settings.icon);
        snapshot = vfs.toSnapshot();
      }
      await flushProject();
      signal?.throwIfAborted();
      switchProject(crypto.randomUUID(), {
        projectName: settings.name,
        namespace: settings.namespace,
        selectedPath: null,
        snapshot,
      });
    },
    updateSettings(settings, migrate) {
      const vfs = current();
      updateProjectSettings(
        vfs,
        { ...readProjectSettings(vfs), namespace: get().namespace },
        settings,
        migrate,
      );
      commit(vfs, { projectName: settings.name, namespace: settings.namespace });
    },
    changeTexture({ itemPath, path, png, replace }) {
      if (!itemPath && !png) {
        get().selectFile(path);
        return;
      }
      const vfs = current();
      const target = png ? writeTexture(vfs, path, png, replace) : path;
      if (itemPath && !replace) bindItemTexture(vfs, get().namespace, itemPath, target);
      commit(vfs, { selectedPath: itemPath ?? target });
    },
    selectFile(path, focusRange) {
      lastEdit.key = "";
      set({ selectedPath: path, focusRange });
    },
    updateTextFile(path, content) {
      const { snapshot } = get();
      const entry = snapshot.files[path];
      if (entry?.kind === "text") {
        if (entry.content === content) return;
        // Editing an existing file preserves the path list and all other file identities.
        commit({ ...snapshot, files: { ...snapshot.files, [path]: { kind: "text", content } } }, {}, path);
      } else {
        const vfs = current();
        vfs.writeText(path, content);
        commit(vfs, {}, path);
      }
    },
    addItem(input) {
      const vfs = current();
      const created = addItemToVfs(vfs, { ...input, namespace: get().namespace });
      commit(vfs, { selectedPath: created.itemPath });
    },
    addItemFromTemplate(input) {
      const vfs = current();
      const created = createItemFromTemplate(vfs, { ...input, namespace: get().namespace });
      commit(vfs, { selectedPath: created.itemPath });
      return created.itemPath;
    },
    removeItem(path) {
      const vfs = current();
      deleteItemFile(vfs, path);
      commit(vfs, { selectedPath: get().selectedPath === path ? null : get().selectedPath });
    },
    saveRecipe(recipe, path, keepSelection, template) {
      const vfs = current();
      const target = writeRecipe(vfs, recipe, path, template);
      commit(vfs, keepSelection ? {} : { selectedPath: target });
    },
    removeRecipe(path) {
      if (!isRecipeFilePath(path)) return;
      const vfs = current();
      vfs.delete(path);
      commit(vfs, { selectedPath: get().selectedPath === path ? null : get().selectedPath });
    },
    setItemComponentValue(path, id, value) {
      const vfs = current();
      setItemComponent(vfs, path, id, value);
      commit(vfs, {}, path + ":" + id);
    },
    deleteItemComponent(path, id) {
      const vfs = current();
      removeItemComponent(vfs, path, id);
      commit(vfs);
    },
    patchItemMeta(path, patch) {
      const vfs = current();
      updateItemMeta(vfs, path, patch);
      commit(vfs, {}, path + ":" + Object.keys(patch).join());
    },
    applySnapshot(snapshot, selectedPath) {
      const vfs = VirtualFileSystem.fromSnapshot(snapshot);
      const selected = get().selectedPath;
      commit(vfs, {
        selectedPath:
          selectedPath !== undefined
            ? selectedPath
            : selected && vfs.has(selected)
              ? selected
              : (vfs.listFiles()[0] ?? null),
      });
    },
    restoreVersion(project) {
      const { projectName, namespace, snapshot } = project;
      const path = get().selectedPath;
      const selectedPath = path && Object.hasOwn(snapshot.files, path) ? path : null;
      commit(VirtualFileSystem.fromSnapshot(snapshot), { projectName, namespace, selectedPath });
    },
    exportArchive(scripts) {
      const { snapshot } = get();
      return compressArchive(scripts ? scriptArchive(snapshot, scripts) : snapshot);
    },
  };
});

// Coalesce typing and keep only the latest snapshot waiting behind an active analysis.
let analyzing = false;
let analysisTimer: number | undefined;
function scheduleAnalysis(delay = 0) {
  window.clearTimeout(analysisTimer);
  analysisTimer = window.setTimeout(async () => {
    analysisTimer = undefined;
    if (analyzing) return;
    analyzing = true;
    const { snapshot, namespace } = useProjectStore.getState();
    const isCurrent = () => {
      const state = useProjectStore.getState();
      return state.snapshot === snapshot && state.namespace === namespace;
    };
    try {
      const result = await analyze(snapshot, namespace);
      if (isCurrent()) useProjectStore.setState({ ...result, analysisStatus: "ready" });
    } catch {
      if (isCurrent()) useProjectStore.setState({ analysisStatus: "error" });
    } finally {
      analyzing = false;
      if (!isCurrent() && analysisTimer === undefined) scheduleAnalysis();
    }
  }, delay);
}

export function retryAnalysis() {
  useProjectStore.setState({ analysisStatus: "pending" });
  scheduleAnalysis();
}

// Serialize writes so each edit uses the revision returned by the preceding save.
let pending: Promise<void> | undefined;
let timer: number | undefined;
let cloudBase: VfsSnapshot | undefined;
export function flushProject() {
  return writeProject();
}

async function writeProject(commitMessage?: string): Promise<void> {
  window.clearTimeout(timer);
  while (pending) await pending;
  const state = useProjectStore.getState();
  if (commitMessage && !state.user) throw new Error("登录后才能创建云端版本。");
  if (!commitMessage && state.saveStatus === "saved") return;
  const write = state.user
    ? saveCloudProject(state.user, state.projectId, capture(state), state.revision, cloudBase, commitMessage)
    : saveProject(state.projectId, capture(state));
  pending = write
    .then((summary) => {
      const current = useProjectStore.getState();
      if (current.projectId !== state.projectId || current.user?.id !== state.user?.id) return;
      useProjectStore.setState((current) => ({
        recent: [summary, ...current.recent.filter((item) => item.id !== summary.id)],
        revision: "revision" in summary ? String(summary.revision) : null,
        saveError: "",
        conflict: false,
        saveStatus: current.snapshot === state.snapshot ? "saved" : "pending",
      }));
      if (state.user && useProjectStore.getState().projectId === state.projectId) {
        cloudBase = state.snapshot;
      }
    })
    .catch((err) => {
      const current = useProjectStore.getState();
      if (current.projectId !== state.projectId || current.user?.id !== state.user?.id) throw err;
      // A rejected version does not invalidate an already saved working copy.
      if (commitMessage && state.saveStatus === "saved" && err instanceof CloudError &&
        (err.status === 413 || err.status === 422)) throw err;
      const saveError = state.user
        ? err instanceof Error
          ? err.message
          : "云端保存失败，请检查网络连接。"
        : "本地保存失败，请检查浏览器存储空间或导出备份。";
      useProjectStore.setState({
        saveStatus: "error",
        saveError,
        conflict: err instanceof CloudError && err.status === 409,
      });
      throw new Error(saveError);
    })
    .finally(() => {
      pending = undefined;
    });
  await pending;
  if (useProjectStore.getState().saveStatus === "pending") await flushProject();
}

export async function saveConflictCopy() {
  const state = useProjectStore.getState();
  if (!state.conflict || pending) return;
  const id = crypto.randomUUID();
  const project = { ...capture(state), projectName: state.projectName + "（副本）" };
  if (state.user) {
    const summary = await saveCloudProject(state.user, id, project, null);
    const current = useProjectStore.getState();
    if (current.projectId !== state.projectId) return;
    cloudBase = project.snapshot;
    useProjectStore.setState({
      projectId: id,
      projectName: project.projectName,
      revision: summary.revision,
      recent: [summary, ...current.recent.filter((item) => item.id !== id)],
      conflict: false,
      saveStatus: "saved",
      saveError: "",
    });
  } else {
    const summary = await saveProject(id, project);
    const current = useProjectStore.getState();
    if (current.projectId !== state.projectId) return;
    useProjectStore.setState({
      projectId: id,
      projectName: project.projectName,
      revision: null,
      recent: [summary, ...current.recent.filter((item) => item.id !== id)],
      conflict: false,
      saveStatus: "saved",
      saveError: "",
    });
  }
}

export async function deleteLocalProject(id: string) {
  const state = useProjectStore.getState();
  if (state.user) throw new Error("请退出账号后管理本机项目。");
  if (id === state.projectId) await flushProject();
  await deleteProject(id);
  await deleteProjectHistory({ user: null, projectId: id });
  const editorPrefix = `studio-editor:guest:${id}`;
  const tabsKey = `studio-tabs:guest:${id}`;
  const folderPrefix = `studio-folders:guest:${id}`;
  try {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key === editorPrefix || key?.startsWith(folderPrefix)) localStorage.removeItem(key);
    }
    localStorage.removeItem(`studio-recent-edits:guest:${id}`);
    sessionStorage.removeItem(tabsKey);
  } catch {
    // IndexedDB deletion remains complete when browser storage is unavailable.
  }
  useProjectStore.setState((current) => ({
    recent: current.recent.filter((item) => item.id !== id),
    ...(current.projectId === id
      ? { projectId: crypto.randomUUID(), revision: null, saveStatus: "saved" as const, saveError: "", conflict: false }
      : {}),
  }));
}

export async function commitCloudVersion(message: string) {
  await flushProject();
  return writeProject(message);
}

export async function initializeProjects(localOnly = false) {
  const user = localOnly ? null : await currentUser();
  useProjectStore.setState({ user });
  try {
    const recent = user ? await listCloudProjects(user) : await listRecentProjects();
    const latest = recent[0];
    useProjectStore.setState({ recent });
    if (latest) {
      const project = user ? await readCloudProject(user, latest.id) : await readProject(latest.id);
      cloudBase = user ? project.snapshot : undefined;
      useProjectStore.setState({
        ...restore(capture(project), true),
        projectId: latest.id,
        selectedPath: savedPath({ projectId: latest.id, user }, project),
        saveStatus: "saved",
        revision: "revision" in project ? String(project.revision) : null,
      });
    } else await flushProject();
  } catch (err) {
    if (user) throw err;
    useProjectStore.setState({
      saveStatus: "error",
      saveError: "本地项目加载失败，请检查浏览器存储空间。",
    });
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== "studio-account" || event.newValue === (user?.id ?? "")) return;
    if (useProjectStore.getState().saveStatus === "saved") window.location.reload();
  });
  scheduleAnalysis();
  useProjectStore.subscribe((current, previous) => {
    if (current.snapshot !== previous.snapshot || current.namespace !== previous.namespace) {
      scheduleAnalysis(current.projectId === previous.projectId ? 150 : 0);
    }
    if (current.projectId !== previous.projectId || current.selectedPath !== previous.selectedPath) {
      rememberLocation(current, current.selectedPath);
    }
    if (
      !user &&
      current.projectId === previous.projectId &&
      current.snapshot !== previous.snapshot &&
      current.past !== previous.past
    ) {
      void saveVersion(previous, capture(previous)).then(
        () => {
          if (useProjectStore.getState().historyError)
            useProjectStore.setState({ historyError: false });
        },
        () => useProjectStore.setState({ historyError: true }),
      );
    }
    if (current.snapshot === previous.snapshot) return;
    if (current.projectId !== previous.projectId && current.saveStatus === "saved") return;
    if (current.conflict) return;
    useProjectStore.setState({ saveStatus: "pending" });
    if (pending) return;
    if (user) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void flushProject().catch(() => {}), 600);
    } else void flushProject().catch(() => {});
  });
  window.addEventListener("beforeunload", (event) => {
    if (useProjectStore.getState().saveStatus !== "saved" || hasUnsavedDrafts()) event.preventDefault();
  });
  window.addEventListener("online", () => {
    if (user && useProjectStore.getState().saveStatus !== "saved") {
      void flushProject().catch(() => {});
    }
  });
}
