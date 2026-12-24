import { useLayoutEffect } from "react";

const drafts = new Set<object>();

export function useUnsavedDraft(dirty: boolean) {
  useLayoutEffect(() => {
    if (!dirty) return;
    const token = {};
    drafts.add(token);
    return () => {
      drafts.delete(token);
    };
  }, [dirty]);
}

export function hasUnsavedDrafts() {
  return drafts.size > 0;
}
