import { diffVfsSnapshots } from "@mc-studio/bedrock";
import { useEffect, useState } from "react";
import { useProjectStore } from "./projectStore.js";

function readList(key: string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? "[]");
    return list.filter((value: unknown) => typeof value === "string");
  } catch {
    return [];
  }
}

function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Preferences can still be used for the current session.
  }
}

export function useWorkspacePreferences() {
  const account = useProjectStore((s) => s.user?.id ?? "guest");
  const projectId = useProjectStore((s) => s.projectId);
  const favoritesKey = "studio-favorites:" + account;
  const recentKey = "studio-recent-edits:" + account + ":" + projectId;
  const [favorites, setFavorites] = useState(() => readList(favoritesKey));
  const [recent, setRecent] = useState(() => readList(recentKey));

  useEffect(() => setFavorites(readList(favoritesKey)), [favoritesKey]);
  useEffect(() => {
    let last = readList(recentKey);
    setRecent(last);
    return useProjectStore.subscribe((state, previous) => {
      if (
        state.projectId !== projectId ||
        previous.projectId !== projectId ||
        state.snapshot === previous.snapshot
      )
        return;
      const patch = diffVfsSnapshots(previous.snapshot, state.snapshot);
      const changed = Object.keys(patch.files).filter((path) => patch.files[path]);
      const selected = state.selectedPath;
      if (selected && patch.files[selected]) changed.unshift(selected);
      const next = [...new Set([...changed, ...last])]
        .filter((path) => state.snapshot.files[path])
        .slice(0, 6);
      if (next.length === last.length && next.every((path, i) => path === last[i])) return;
      last = next;
      setRecent(next);
      writeList(recentKey, next);
    });
  }, [recentKey, projectId]);

  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((m) => m !== id) : [...favorites, id];
    setFavorites(next);
    writeList(favoritesKey, next);
  }

  return { favorites, recent, toggleFavorite };
}

export type WorkspacePreferences = ReturnType<typeof useWorkspacePreferences>;
