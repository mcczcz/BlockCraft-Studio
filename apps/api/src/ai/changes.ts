import type { ValidationResult, VirtualFileSystem } from "@mc-studio/bedrock";

export function changedFiles(before: VirtualFileSystem, after: VirtualFileSystem) {
  const paths = new Set([...before.listFiles(), ...after.listFiles()]);
  return [...paths].filter((path) => {
    const a = before.getEntry(path);
    const b = after.getEntry(path);
    if (!a || !b) return a !== b;
    return a.kind === "text"
      ? b.kind !== "text" || a.content !== b.content
      : b.kind !== "binary" || a.base64 !== b.base64;
  });
}

// A reference error can be reported on an unchanged file. Compare the whole project,
// counting duplicates rather than treating a location as a unique issue ID.
export function introducedIssues(before: ValidationResult, after: ValidationResult) {
  const key = (issue: ValidationResult["issues"][number]) =>
    JSON.stringify([issue.severity, issue.code, issue.path, issue.pointer]);
  const counts = new Map<string, number>();
  for (const issue of before.issues) {
    const id = key(issue);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return after.issues.filter((issue) => {
    const id = key(issue);
    const remaining = counts.get(id) ?? 0;
    if (!remaining) return true;
    counts.set(id, remaining - 1);
    return false;
  });
}
