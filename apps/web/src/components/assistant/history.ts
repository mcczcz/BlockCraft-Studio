import { useEffect, useRef, useState } from "react";
import type { DraftChange } from "./draft.js";

export type Call = { name: string; target?: string; error?: string };
export type Turn = {
  role: "user" | "assistant";
  content: string;
  calls?: Call[];
  steps?: string[];
  interrupted?: boolean;
  files?: string[];
};
export interface Thread {
  id: string;
  turns: Turn[];
  changes: DraftChange[];
}
interface Summary {
  id: string;
  updatedAt: number;
  title: string;
  pending: boolean;
}

function emptyThread(): Thread {
  return { id: crypto.randomUUID(), turns: [], changes: [] };
}

// Keep the list lightweight: opening history should not load every draft's PNG data.
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mc-addon-studio-assistant", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("summaries");
      request.result.createObjectStore("threads");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        connection = undefined;
      };
      resolve(db);
    };
  }).catch((error) => {
    connection = undefined;
    throw error;
  }));
}

function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function listThreads(scope: string): Promise<Summary[]> {
  const db = await database();
  const store = db.transaction("summaries").objectStore("summaries");
  const range = IDBKeyRange.bound([scope], [scope, []]);
  const summaries: Summary[] = await read(store.getAll(range));
  return summaries.sort((a, b) => b.updatedAt - a.updatedAt);
}

async function readThread(scope: string, id: string): Promise<Thread> {
  const db = await database();
  const thread: Thread | undefined = await read(
    db.transaction("threads").objectStore("threads").get([scope, id]),
  );
  if (!thread) throw new Error("未找到这段对话。");
  return thread;
}

async function updateThread(scope: string, id: string, data?: { summary: Summary; thread: Thread }) {
  const db = await database();
  const tx = db.transaction(["summaries", "threads"], "readwrite");
  const key = [scope, id];
  const summaries = tx.objectStore("summaries");
  const threads = tx.objectStore("threads");
  if (data) {
    summaries.put(data.summary, key);
    threads.put(data.thread, key);
  } else {
    summaries.delete(key);
    threads.delete(key);
  }
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

// The owning panel is keyed by account and project, including during async loads.
export function useAssistantHistory(scope: string) {
  const [thread, setThread] = useState(emptyThread);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const unsaved = useRef(new Map<string, Thread>());
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let live = true;
    async function restore() {
      try {
        const list = await listThreads(scope);
        if (!live) return;
        setSummaries(list);
        const latest = list[0] && (await readThread(scope, list[0].id));
        if (live && latest) setThread(latest);
      } catch {
        if (live) setError("无法恢复本机对话，仍可发起新对话。");
      } finally {
        if (live) setLoading(false);
      }
    }
    void restore();
    return () => {
      live = false;
    };
  }, [scope]);

  function record(turns: Turn[], changes: DraftChange[]) {
    const id = thread.id;
    const next = { id, turns: [...thread.turns, ...turns], changes };
    const summary: Summary = {
      id,
      title: next.turns[0]?.content.slice(0, 60) || "新对话",
      updatedAt: Date.now(),
      pending: !!changes.length,
    };
    setThread(next);
    setSummaries((list) => [summary, ...list.filter((item) => item.id !== id)]);
    unsaved.current.set(id, next);
    void updateThread(scope, id, { thread: next, summary }).then(
      () => {
        if (unsaved.current.get(id) === next) unsaved.current.delete(id);
        if (!unsaved.current.size) setSaveFailed(false);
      },
      () => setSaveFailed(true),
    );
  }

  async function select(id?: string) {
    setLoading(true);
    setError("");
    try {
      setThread(id ? (unsaved.current.get(id) ?? (await readThread(scope, id))) : emptyThread());
      return true;
    } catch {
      setError("无法读取这段本机对话。");
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function remove(id: string) {
    setLoading(true);
    setError("");
    try {
      await updateThread(scope, id);
      unsaved.current.delete(id);
      if (!unsaved.current.size) setSaveFailed(false);
      setSummaries((list) => list.filter((item) => item.id !== id));
      if (thread.id === id) setThread(emptyThread());
      return true;
    } catch {
      setError("本机对话删除失败，请重试。");
      return false;
    } finally {
      setLoading(false);
    }
  }

  return { thread, summaries, loading, error, saveFailed, select, remove, record };
}
