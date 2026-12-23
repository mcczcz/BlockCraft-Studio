import { TARGET_BEDROCK_VERSION, VirtualFileSystem, listRegisteredItems } from "@mc-studio/bedrock";
import { ArrowRight, ChevronRight, FolderPlus, Plus } from "lucide-react";
import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { type Navigate, modules } from "../workspace.js";
import { ItemArt } from "./ItemArt.js";
import { EditorAI } from "./assistant/EditorAI.js";

// Decorative isometric blocks for the project cover.
function ProjectCover() {
  const colors = {
    grass: ["#86e2a2", "#309774", "#1b675b"],
    rock: ["#58827b", "#254b4e", "#1a393f"],
    trunk: ["#bf9563", "#926643", "#674935"],
    leaf: ["#63dcb0", "#29ae80", "#187560"],
    crown: ["#a0f1ac", "#58c989", "#268567"],
    crystal: ["#abf6ff", "#46d4cd", "#27a9b7"],
  };
  function block(x: number, y: number, material: keyof typeof colors) {
    const [top, left, right] = colors[material];
    return (
      <g key={x + "," + y + material} transform={`translate(${x} ${y})`}>
        <path d="M0 0 20 10 0 20 -20 10Z" fill={top} />
        <path d="M-20 10 0 20V43L-20 33Z" fill={left} />
        <path d="M20 10 0 20V43L20 33Z" fill={right} />
      </g>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 240"
      className="pointer-events-none absolute top-1/2 right-[-3.5rem] w-52 -translate-y-1/2 opacity-50 @lg:right-0 @lg:w-64 @lg:opacity-100 @3xl:right-8 @3xl:w-80"
    >
      <g fill="#adffe2">
        <path d="M40 62h3v12h-3zM35 67h13v3H35zM287 27h3v12h-3zM282 32h13v3h-13z" />
        <path d="M111 32h4v4h-4zM315 77h5v5h-5zM78 101h4v4h-4zM271 173h4v4h-4z" />
      </g>
      {block(48, 140, "grass")}
      {block(305, 112, "crystal")}
      {[-2, -1, 0, 1, 2].flatMap((i) =>
        [-2, -1, 0, 1, 2].map((j) => {
          if (Math.abs(i) + Math.abs(j) > 3) return null;
          const x = 170 + (i - j) * 20,
            y = 130 + (i + j) * 10;
          return (
            <g key={i + "," + j}>
              {block(x, y + 23, "rock")}
              {block(x, y, "grass")}
            </g>
          );
        }),
      )}
      {block(140, 103, "trunk")}
      {block(140, 80, "trunk")}
      {block(140, 42, "leaf")}
      {block(120, 52, "leaf")}
      {block(160, 52, "leaf")}
      {block(140, 62, "leaf")}
      {block(140, 29, "crown")}
      {block(230, 104, "rock")}
      {block(210, 114, "crystal")}
      {block(230, 81, "crystal")}
    </svg>
  );
}

const libraries = modules.filter((m) => m.group === "content" || m.id === "textures");
const accents = {
  items: "bg-emerald-400/12 text-emerald-300",
  blocks: "bg-sky-400/12 text-sky-300",
  entities: "bg-emerald-400/12 text-emerald-300",
  spawn_rules: "bg-rose-400/12 text-[var(--studio-rose)]",
  features: "bg-emerald-400/12 text-emerald-300",
  feature_rules: "bg-sky-400/12 text-sky-300",
  loot_tables: "bg-amber-400/12 text-amber-300",
  recipes: "bg-violet-400/12 text-[var(--studio-violet)]",
  textures: "bg-rose-400/12 text-[var(--studio-rose)]",
};

interface OverviewProps {
  paths: string[];
  navigate: Navigate;
  onNew: () => void;
  onResume: () => void;
}

export function ProjectOverview({ paths, navigate, onNew, onResume }: OverviewProps) {
  const projectName = useProjectStore((s) => s.projectName);
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const icon = snapshot.files["RP/pack_icon.png"] ?? snapshot.files["BP/pack_icon.png"];
  const allItems = useMemo(
    () => listRegisteredItems(VirtualFileSystem.fromSnapshot(snapshot)),
    [snapshot],
  );
  const items = allItems.slice(0, 4);
  const selected = selectedPath && snapshot.files[selectedPath] ? selectedPath : null;
  const lastItem = allItems.find((item) => item.path === selected);
  const resumeName = lastItem?.displayNameZh || lastItem?.displayNameEn || selected?.split("/").pop();
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="page @container space-y-7">
        <section className="project-cover relative isolate overflow-hidden rounded-2xl px-5 py-6 text-white @lg:p-8">
          <ProjectCover />
          <div className="relative flex items-center gap-3 pr-10 @sm:pr-24 @lg:pr-52 @3xl:pr-80">
            {icon?.kind === "binary" && (
              <img className="size-12 shrink-0 rounded-lg object-contain [image-rendering:pixelated]"
                src={"data:image/png;base64," + icon.base64} alt="" />
            )}
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight @lg:text-3xl" title={projectName}>
                {projectName}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#c2ded6]">
                <code className="max-w-full truncate" title={namespace}>{namespace}</code>
                <span>Bedrock {TARGET_BEDROCK_VERSION}</span>
              </div>
            </div>
          </div>
          <div className="relative mt-6 flex flex-wrap items-center gap-2 @lg:pr-48 @3xl:pr-72">
            <button
              type="button"
              className="action max-w-full gap-2 bg-[#a0f3d2] px-4 font-semibold text-[#0e382d] hover:bg-[#c2ffe6] hover:text-[#0e382d]"
              title={selected ?? undefined}
              onClick={selected ? onResume : () => navigate("items", "create")}
            >
              {selected ? <ArrowRight size={17} /> : <Plus size={17} />}
              {selected ? "继续编辑" : "新建物品"}
              {selected && <span className="min-w-0 max-w-32 truncate border-l border-black/20 pl-2 text-xs font-normal">{resumeName}</span>}
            </button>
            <button type="button" onClick={onNew} className="action bg-white/10 text-white hover:bg-white/20 hover:text-white">
              <FolderPlus size={16} />新建项目
            </button>
          </div>
        </section>
        <div className={items.length ? "grid items-start gap-7 @3xl:grid-cols-[1.1fr_1fr]" : ""}>
          <section className="min-w-0">
            <div className="mb-2 flex min-h-10 items-center justify-between">
              <h2 className="text-base font-semibold">项目内容</h2>
              <EditorAI kind="project" />
            </div>
            <div className="divide-y divide-ink/7 overflow-hidden rounded-xl border border-ink/9 bg-zinc-900">
              {libraries.map(({ id, label, icon: Icon, matches }) => {
                const name = id === "textures" ? "贴图" : label;
                const count = paths.filter(matches).length;
                return (
                  <div key={id} className="flex items-center gap-2 px-2 py-1.5 @lg:px-3">
                    <button type="button" onClick={() => navigate(id)}
                      className="action min-w-0 flex-1 justify-start gap-2 px-1 py-2 @sm:gap-3 @sm:px-2">
                      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${accents[id]}`}>
                        <Icon size={19} />
                      </span>
                      <span className="font-medium text-zinc-100">{name}</span>
                      {count > 0 && <span className="min-w-0 truncate text-xs tabular-nums text-zinc-400">{count}</span>}
                      <ChevronRight className="ml-auto hidden text-zinc-400 @sm:block" size={16} />
                    </button>
                    <button type="button" className="action gap-1 px-3 text-emerald-300"
                      aria-label={"新建" + name} onClick={() => navigate(id, "create")}>
                      <Plus size={16} />新建
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
          {items.length > 0 && (
            <section className="min-w-0">
              <div className="mb-2 flex min-h-10 items-center justify-between gap-2">
                <h2 className="text-base font-semibold">物品预览</h2>
                {allItems.length > items.length && (
                  <button type="button" className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline" onClick={() => navigate("items")}>
                    全部物品 <ArrowRight size={14} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4 @3xl:grid-cols-2">
                {items.map((item) => (
                  <button key={item.path} type="button" title={item.identifier}
                    className="surface-interactive min-w-0 overflow-hidden rounded-xl border border-ink/9 bg-zinc-900 text-left [&_.item-art]:h-28"
                    onClick={() => {
                      selectFile(item.path);
                      navigate("items", item.parseError ? "code" : "edit");
                    }}>
                    <ItemArt item={item} />
                    <span className="block truncate px-3 py-2.5 font-medium">
                      {item.displayNameZh || item.displayNameEn || item.identifier}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
