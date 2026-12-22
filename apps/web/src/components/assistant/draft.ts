import {
  type ValidationResult,
  type VfsEntry,
  type VfsSnapshot,
  VirtualFileSystem,
  validateProject,
} from "@mc-studio/bedrock";
import { changedPaths, sameEntry } from "../SnapshotDiff.js";

export interface DraftChange {
  path: string;
  before?: VfsEntry;
  after?: VfsEntry;
}

export interface Resolution {
  live?: VfsEntry;
  useDraft: boolean;
}

export function draftChanges(base: VfsSnapshot, result: VfsSnapshot): DraftChange[] {
  return changedPaths(base, result).map((path) => ({
    path,
    before: base.files[path],
    after: result.files[path],
  }));
}

export function previewDraft(
  changes: DraftChange[],
  base: VfsSnapshot,
  before: ValidationResult,
  namespace: string,
  resolutions: Map<string, Resolution>,
) {
  const files = { ...base.files };
  const paths: string[] = [];
  const conflicts: { path: string; after?: VfsEntry; useDraft?: boolean }[] = [];
  for (const change of changes) {
    const { path, after } = change;
    const live = base.files[path];
    if (sameEntry(live, after)) continue;
    if (!sameEntry(live, change.before)) {
      const choice = resolutions.get(path);
      // A decision is valid only for the exact file contents the user reviewed.
      const useDraft = choice && sameEntry(live, choice.live) ? choice.useDraft : undefined;
      conflicts.push({ path, after, useDraft });
      if (useDraft === false) continue;
    }
    paths.push(path);
    if (after) files[path] = after;
    else delete files[path];
  }
  const result = { ...base, files };
  const after = paths.length
    ? validateProject(VirtualFileSystem.fromSnapshot(result), namespace)
    : before;
  return {
    base,
    result,
    paths,
    before,
    after,
    conflicts,
    unresolved: conflicts.filter((conflict) => conflict.useDraft === undefined).length,
  };
}

export type DraftPreview = ReturnType<typeof previewDraft>;
