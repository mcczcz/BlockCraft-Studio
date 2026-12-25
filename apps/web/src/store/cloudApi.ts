import { type VfsSnapshot, diffVfsSnapshots } from "@mc-studio/bedrock";
import type { ProjectData, RecentProject } from "./projectDatabase.js";

export interface CloudUser {
  id: string;
  username: string;
  role: "admin" | "member";
}
export interface Quotas {
  storageMiB: number;
  aiDaily: number;
  aiBudgetCents: number;
  aiPerMinute: number;
  aiConcurrent: number;
}
export type Usage = Quotas & {
  usedBytes: number;
  projectBytes: number;
  historyBytes: number;
  aiUsed: number;
  aiSpentUsd: number;
};
export type Account = CloudUser & Quotas & { disabled: boolean };

export class CloudError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  user?: CloudUser,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const headers = new Headers({ "X-Studio-Client": "web", "Content-Type": "application/json" });
  if (user) headers.set("X-Studio-User", user.id);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  let data: unknown;
  try {
    response = await fetch("/api/cloud" + path, {
      method,
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });
    data = await response.json().catch(() => {
      throw new CloudError("云端服务不可用，请检查后端。", response.status);
    });
  } catch (error) {
    if (error instanceof CloudError) throw error;
    throw new CloudError("无法连接云端，请检查网络或启动后端。", 0);
  } finally {
    window.clearTimeout(timeout);
  }
  if (!response.ok) {
    const message = (data as { error?: string } | null)?.error;
    throw new CloudError(message || "云端请求失败。", response.status);
  }
  return data as T;
}

export const currentUser = async () => (await request<{ user: CloudUser | null }>("/auth/me")).user;
export const login = async (username: string, password: string) =>
  (await request<{ user: CloudUser }>("/auth/login", undefined, "POST", { username, password }))
    .user;
export const logout = (user: CloudUser) => request("/auth/logout", user, "POST");
export const listUsers = (user: CloudUser) => request<Account[]>("/admin/users", user);
export const getUsage = (user: CloudUser) => request<Usage>("/usage", user);
export const setQuotas = (user: CloudUser, id: string, quotas: Quotas) =>
  request<Account>("/admin/users/" + id + "/quotas", user, "PUT", quotas);
export const createUser = (user: CloudUser, username: string, password: string) =>
  request<Account>("/admin/users", user, "POST", { username, password });
export const setUserDisabled = (user: CloudUser, id: string, disabled: boolean) =>
  request<Account>("/admin/users/" + id, user, "PATCH", { disabled });

export const listCloudProjects = (user: CloudUser) =>
  request<(RecentProject & { revision: string })[]>("/projects", user);
export const deleteCloudProject = (user: CloudUser, id: string, revision: string, activeProjectId: string) =>
  request("/projects/" + id, user, "DELETE", { activeProjectId, revision });
export const readCloudProject = (user: CloudUser, id: string) =>
  request<ProjectData & { revision: string }>("/projects/" + id, user);
export interface CloudCommit {
  id: string;
  parentId: string | null;
  message: string;
  projectName: string;
  namespace: string;
  selectedPath: string | null;
  createdAt: number;
}
export const cloudCommitLimit = 50;
export const deleteCloudCommit = (user: CloudUser, id: string, commitId: string) =>
  request(`/projects/${id}/commits/${commitId}`, user, "DELETE");
export const listCloudCommits = (user: CloudUser, id: string) =>
  request<CloudCommit[]>(`/projects/${id}/commits`, user);
export const readCloudCommit = (user: CloudUser, id: string, commitId: string) =>
  request<ProjectData & { revision: string; commitId: string; message: string; createdAt: number }>(
    `/projects/${id}/commits/${commitId}`,
    user,
  );
export async function saveCloudProject(
  user: CloudUser,
  id: string,
  data: ProjectData,
  revision: string | null,
  base?: VfsSnapshot,
  commitMessage?: string,
) {
  if (revision !== null && !base) {
    throw new CloudError("云端项目基线丢失，请重新加载项目后再保存。", 409);
  }
  // A new project (including a conflict copy) has no files on the server.
  const patch = revision === null || !base ? data.snapshot : diffVfsSnapshots(base, data.snapshot);
  return request<RecentProject & { revision: string }>(`/projects/${id}`, user, "PUT", {
    projectName: data.projectName,
    namespace: data.namespace,
    selectedPath: null, // Navigation is local to this browser.
    patch,
    revision,
    commitMessage,
  });
}
