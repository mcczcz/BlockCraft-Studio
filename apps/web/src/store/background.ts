import {
  type ImportProgress,
  type ProjectReferences,
  type ProjectSettings,
  type ValidationResult,
  type VfsPatch,
  type VfsSnapshot,
  diffVfsSnapshots,
} from "@mc-studio/bedrock";

export type Job =
  | { type: "analyze"; patch: VfsPatch; namespace: string }
  | { type: "validate"; snapshot: VfsSnapshot; namespace: string }
  | { type: "import"; file: File }
  | { type: "export"; snapshot: VfsSnapshot };

interface Results {
  analyze: { validation: ValidationResult; references: ProjectReferences };
  validate: ValidationResult;
  import: { settings: ProjectSettings; missing: string | null; snapshot: VfsSnapshot };
  export: Uint8Array<ArrayBuffer>;
}
export type Reply =
  | { [K in keyof Results]: { type: K; result: Results[K] } }[keyof Results]
  | { type: "progress"; progress: ImportProgress }
  | { type: "error"; message: string };

function createWorker() {
  return new Worker(new URL("./project.worker.ts", import.meta.url), { type: "module" });
}

// Each worker has at most one outstanding request. Imports can be terminated even mid-inflate.
async function run<T extends Job>(
  job: T,
  options: { worker?: Worker; signal?: AbortSignal; progress?: (value: ImportProgress) => void } = {},
): Promise<Results[T["type"]]> {
  const { signal, progress } = options;
  signal?.throwIfAborted();
  const worker = options.worker ?? createWorker();
  let abort: () => void;
  try {
    return await new Promise<Results[T["type"]]>((resolve, reject) => {
      abort = () => reject(signal?.reason);
      signal?.addEventListener("abort", abort);
      worker.onerror = worker.onmessageerror = () => reject(new Error("后台任务失败，请重试。"));
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (data.type === "progress") progress?.(data.progress);
        else if (data.type === "error") reject(new Error(data.message));
        else if (data.type === job.type) resolve(data.result as Results[T["type"]]);
      };
      worker.postMessage(job);
    });
  } finally {
    signal?.removeEventListener("abort", abort!);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    if (!options.worker) worker.terminate();
  }
}

// Analysis checks asset paths. Only files read as text need their actual bytes.
function analysisFiles(patch: VfsPatch) {
  for (const [path, entry] of Object.entries(patch.files)) {
    if (entry?.kind === "binary" && !/\.(json|lang|js|ts|mcfunction|molang)$/i.test(path)) {
      patch.files[path] = { kind: "binary", base64: "" };
    }
  }
  return patch;
}

const empty: VfsSnapshot = { version: 1, files: {} };
let worker: Worker | undefined;
let previous = empty;
export async function analyze(snapshot: VfsSnapshot, namespace: string) {
  worker ??= createWorker();
  try {
    const patch = analysisFiles(diffVfsSnapshots(previous, snapshot));
    const result = await run({ type: "analyze", patch, namespace }, { worker });
    previous = snapshot;
    return result;
  } catch (error) {
    worker.terminate();
    worker = undefined;
    previous = empty;
    throw error;
  }
}

export function validateDraft(snapshot: VfsSnapshot, namespace: string, signal: AbortSignal) {
  const input = { ...snapshot, files: { ...snapshot.files } };
  analysisFiles(input);
  return run({ type: "validate", snapshot: input, namespace }, { signal });
}

export function importArchive(file: File, signal: AbortSignal, progress: (p: ImportProgress) => void) {
  return run({ type: "import", file }, { signal, progress });
}

export function exportArchive(snapshot: VfsSnapshot) {
  return run({ type: "export", snapshot });
}
