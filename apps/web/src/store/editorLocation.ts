import type { Section, WorkspaceId } from "../workspace.js";
import type { ProjectData } from "./projectDatabase.js";

type Scope = { projectId: string; user: { id: string } | null };
type Page = { id: WorkspaceId; section: Section };

function key({ user, projectId }: Scope) {
  return "studio-editor:" + (user?.id ?? "guest") + ":" + projectId;
}

export function readLocation(scope: Scope): { path: string | null; page?: Page } | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key(scope)) ?? "null");
    if (value && (typeof value.path === "string" || value.path === null)) return value;
  } catch {
    // The workspace can still open when browser storage is unavailable.
  }
}

export function savedPath(scope: Scope, project: ProjectData) {
  const location = readLocation(scope);
  const path = location ? location.path : project.selectedPath;
  return path && Object.hasOwn(project.snapshot.files, path) ? path : null;
}

export function rememberLocation(scope: Scope, path: string | null, page?: Page) {
  // Returning to the overview or a library should not replace the last editor.
  if (!page && readLocation(scope)?.path === path) return;
  try {
    localStorage.setItem(key(scope), JSON.stringify({ path, page }));
  } catch {
    // Saving a project must not depend on persisting a navigation preference.
  }
}
