import { VirtualFileSystem, isItemFilePath, parseItemDocument } from "@mc-studio/bedrock";
import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { WorkspaceProps } from "../workspace.js";
import { CreateItemView } from "./CreateItemView.js";
import { FileContent } from "./FileContent.js";
import { ItemGuiEditor } from "./ItemGuiEditor.js";
import { ItemsOverview } from "./ItemsOverview.js";
import { ResourceEditorHeader } from "./ResourceLibrary.js";

export function ItemsWorkspace({ section, navigate }: WorkspaceProps) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const selectFile = useProjectStore((s) => s.selectFile);
  const showGui = section === "edit";
  const parsed = useMemo(
    () =>
      (section === "edit" || section === "code") && isItemFilePath(selectedPath)
        ? parseItemDocument(VirtualFileSystem.fromSnapshot(snapshot), selectedPath)
        : null,
    [snapshot, selectedPath, section],
  );
  const doc = parsed?.ok ? parsed.doc : null;
  function openItem(path: string, mode: "gui" | "code") {
    selectFile(path);
    navigate("items", mode === "gui" ? "edit" : "code");
  }
  if (section === "list" || section === "create" || !isItemFilePath(selectedPath))
    return (
      <div className="min-w-0 flex-1 overflow-y-auto">
        <ItemsOverview onOpenItem={openItem} navigate={navigate} />
        {section === "create" && (
          <CreateItemView
            onBack={() => navigate("items")}
            onCreated={(path) => openItem(path, "gui")}
          />
        )}
      </div>
    );
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <ResourceEditorHeader
        kind="items"
        path={selectedPath}
        gui={showGui}
        navigate={navigate}
        title={
          doc?.displayNameZh ||
          doc?.displayNameEn ||
          doc?.identifier ||
          selectedPath.split("/").pop()!
        }
        subtitle={doc?.identifier}
      />
      <div className="min-h-0 flex-1">
        {showGui && parsed ? (
          <ItemGuiEditor
            key={selectedPath}
            parsed={parsed}
            filePath={selectedPath}
            onSwitchToCode={() => navigate("items", "code")}
            onReferences={() => navigate("references", "edit")}
          />
        ) : (
          <FileContent key={selectedPath} />
        )}
      </div>
    </div>
  );
}
