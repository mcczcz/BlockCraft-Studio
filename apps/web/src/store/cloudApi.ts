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
export type Usage = Quotas & { usedBytes: number; aiUsed: number; aiSpentUsd: number };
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
  const response = await fetch("/api/cloud" + path, {
    method,
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
  }).catch(() => {
    throw new CloudError("无法连接云端，请检查网络或启动后端。", 0);
  });
  const data = await response.json().catch(() => {
    throw new CloudError("云端服务不可用，请检查后端。", response.status);
  });
  if (!response.ok) throw new CloudError(data.error || "云端请求失败。", response.status);
  return data;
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

export const listCloudProjects = (user: CloudUser) => request<RecentProject[]>("/projects", user);
export const readCloudProject = (user: CloudUser, id: string) =>
  request<ProjectData & { revision: string }>("/projects/" + id, user);
export const saveCloudProject = (
  user: CloudUser,
  id: string,
  data: ProjectData,
  revision: string | null,
) =>
  request<RecentProject & { revision: string }>("/projects/" + id, user, "PUT", {
    ...data,
    revision,
  });
