import { type Recipe, isRecipeFilePath, readRecipe } from "@mc-studio/bedrock";
import { ArrowRight, Code2, FileJson, Grid3X3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { WorkspaceProps } from "../workspace.js";
import { FileContent } from "./FileContent.js";
import { LibraryHeader, ResourceCard, ResourceEditorHeader } from "./ResourceLibrary.js";
import { RecipeEditor, types } from "./RecipeEditor.js";
import { VanillaButton } from "./VanillaPicker.js";

export function RecipesWorkspace({ paths, section, navigate }: WorkspaceProps) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const selectFile = useProjectStore((s) => s.selectFile);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const entries = useMemo(
    () =>
      paths.map((path) => {
        const file = snapshot.files[path];
        let recipe: Recipe | undefined;
        let error = "";
        try {
          recipe = readRecipe(file?.kind === "text" ? file.content : "");
        } catch (err) {
          error =
            err instanceof SyntaxError
              ? "JSON 格式错误，请在代码中修复。"
              : err instanceof Error
                ? err.message
                : "请使用 JSON 编辑。";
        }
        return { path, recipe, error };
      }),
    [snapshot, paths],
  );
  const editing =
    section === "edit" && isRecipeFilePath(selectedPath)
      ? entries.find((e) => e.path === selectedPath)
      : undefined;
  const visible = entries.filter(
    ({ path, recipe }) =>
      (!filter || recipe?.kind === filter) &&
      [
        path,
        recipe?.identifier,
        recipe?.output,
        ...(recipe?.extraResults ?? []).map((v) => v.item),
        ...(recipe?.slots ?? []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function close() {
    navigate("recipes");
  }
  function code(path: string) {
    selectFile(path);
    navigate("recipes", "code");
  }
  if (section === "code" && isRecipeFilePath(selectedPath)) {
    const name = entries.find((e) => e.path === selectedPath)?.recipe?.identifier;
    return (
      <div className="flex min-w-0 flex-1 flex-col">
        <ResourceEditorHeader
          kind="recipes"
          path={selectedPath}
          title={name || selectedPath.split("/").pop()!}
          gui={false}
          navigate={navigate}
        />
        <div className="min-h-0 flex-1">
          <FileContent key={selectedPath} />
        </div>
      </div>
    );
  }
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="page space-y-5">
        {editing && !editing.recipe && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-amber-400/10 p-3 text-amber-200">
            <span className="flex-1">{editing.error}</span>
            <button type="button" className="action" onClick={() => code(editing.path)}>
              <Code2 size={16} />
              返回 JSON
            </button>
          </div>
        )}
        <LibraryHeader
          kind="recipes"
          count={paths.length}
          query={query}
          setQuery={setQuery}
          navigate={navigate}
          placeholder="搜索配方、材料或产物 ID"
          filter={
            <select
              className="control bg-zinc-900"
              aria-label="配方类型"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">全部类型</option>
              {Object.entries(types).map(([id, type]) => (
                <option key={id} value={id}>
                  {type.label}
                </option>
              ))}
            </select>
          }
        >
          <VanillaButton
            kind="recipes"
            onOpen={(path, mode) => (mode === "code" ? code(path) : navigate("recipes", "edit"))}
          />
        </LibraryHeader>
        {!visible.length && (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-dashed border-ink/10 px-4 py-16 text-center text-zinc-400">
            <Grid3X3 size={36} />
            {paths.length ? "没有匹配的配方。" : "新建第一份配方，让物品可以通过工作台或熔炉获得。"}
          </div>
        )}
        <div className="grid gap-3 xl:grid-cols-2">
          {visible.map(({ path, recipe, error }) => {
            const Icon = recipe ? types[recipe.kind].icon : FileJson;
            return (
              <ResourceCard
                key={path}
                kind="recipes"
                path={path}
                title={recipe?.identifier || path}
                valid={!!recipe}
                navigate={navigate}
              >
                <span className="block w-full space-y-3 p-4">
                  <span className="flex items-center gap-2 text-xs text-emerald-300">
                    <Icon size={16} />
                    {recipe ? types[recipe.kind].label : "JSON 编辑"}
                  </span>
                  <strong className="block truncate font-medium">
                    {recipe?.identifier ?? path}
                  </strong>
                  {recipe ? (
                    <span className="flex items-center gap-3 text-xs">
                      <span className="grid size-14 shrink-0 grid-cols-3 grid-rows-3 gap-1 rounded-lg bg-zinc-950 p-1.5">
                        {recipe.slots.map((id, i) => (
                          <span
                            key={i}
                            title={id}
                            className={`rounded-[2px] ${id ? "bg-emerald-400/80" : "bg-zinc-800"}`}
                          />
                        ))}
                      </span>
                      <ArrowRight size={16} className="shrink-0 text-zinc-500" />
                      <span className="truncate">
                        {recipe.kind === "smithing_trim"
                          ? "添加装备纹饰"
                          : recipe.output + " × " + recipe.count}
                        {recipe.extraResults
                          ?.map((v) => "、" + v.item + " × " + (v.count ?? 1))
                          .join("")}
                      </span>
                    </span>
                  ) : (
                    <span className="block text-xs text-amber-300">{error}</span>
                  )}
                  <code className="block truncate text-xs text-zinc-400" title={path}>
                    {path}
                  </code>
                </span>
              </ResourceCard>
            );
          })}
        </div>
      </div>
      {(section === "create" || editing?.recipe) && (
        <RecipeEditor
          key={editing?.path ?? "new"}
          path={editing?.path}
          initial={editing?.recipe}
          onClose={close}
          onSaved={() => {
            setQuery("");
            setFilter("");
            close();
          }}
        />
      )}
    </div>
  );
}
