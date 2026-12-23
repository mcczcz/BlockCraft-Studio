import { Cloud, LogOut, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import {
  type Account,
  type Quotas,
  type Usage,
  CloudError,
  createUser,
  getUsage,
  listUsers,
  login,
  logout,
  setQuotas,
  setUserDisabled,
} from "../store/cloudApi.js";
import { writeLocal } from "../store/browserStorage.js";
import { flushProject, useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";

function storageSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(2) + " KiB";
  return (bytes / 1048576).toFixed(2) + " MiB";
}

const quotaLabels = {
  storageMiB: "云端空间（MiB）",
  aiDaily: "AI 每日次数",
  aiBudgetCents: "AI 每日预算（美元）",
  aiPerMinute: "AI 每分钟次数",
  aiConcurrent: "AI 同时任务数",
};

function QuotaEditor({
  account,
  busy,
  onSave,
}: {
  account: Account;
  busy: boolean;
  onSave: (quotas: Quotas) => void;
}) {
  return (
    <form
      className="grid grid-cols-2 gap-3 border-t border-ink/10 pt-3 pb-2 text-xs"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSave({
          storageMiB: Number(data.get("storageMiB")),
          aiDaily: Number(data.get("aiDaily")),
          aiBudgetCents: Math.round(Number(data.get("aiBudgetCents")) * 100),
          aiPerMinute: Number(data.get("aiPerMinute")),
          aiConcurrent: Number(data.get("aiConcurrent")),
        });
      }}
    >
      {(Object.keys(quotaLabels) as (keyof Quotas)[]).map((key) => (
        <label key={key} className="grid min-w-0 gap-1 text-zinc-400">
          {quotaLabels[key]}
          <input
            className="control w-full"
            name={key}
            type="number"
            min={key === "storageMiB" ? 1 : 0}
            max={key === "aiBudgetCents" ? 21474836.47 : 2147483647}
            step={key === "aiBudgetCents" ? 0.01 : 1}
            defaultValue={key === "aiBudgetCents" ? account[key] / 100 : account[key]}
            required
            disabled={busy}
          />
        </label>
      ))}
      <p className="col-span-2 text-zinc-400">任一 AI 限额设为 0 将暂停该账号的 AI 使用。</p>
      <button type="submit" className="action primary col-span-2" disabled={busy}>
        保存额度
      </button>
    </form>
  );
}

export function AccountPanel({ onClose }: { onClose: () => void }) {
  const user = useProjectStore((s) => s.user);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const [renew, setRenew] = useState(false);
  const [expired, setExpired] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState<Account[]>([]);
  const [editing, setEditing] = useState("");
  const [usage, setUsage] = useState<Usage>();
  const [notice, setNotice] = useState("");
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!user) return;
    function failed(err: Error) {
      if (err instanceof CloudError && err.status === 401) setExpired(true);
      setError(err.message);
    }
    void getUsage(user).then(setUsage).catch(failed);
    if (user.role === "admin") void listUsers(user).then(setMembers).catch(failed);
  }, [user]);

  async function exit() {
    if (!user) return;
    try {
      await flushProject();
    } catch {
      if (!window.confirm("当前修改尚未保存，退出会丢失这些修改。确定退出吗？")) return;
    }
    try {
      await logout(user);
      writeLocal("studio-account", "");
    } catch (err) {
      if (!(err instanceof CloudError && err.status === 401)) throw err;
    }
    useProjectStore.setState({ saveStatus: "saved" });
    window.location.reload();
  }

  const fields = (creating: boolean) => (
    <>
      <label className="grid gap-1.5">
        用户名
        <input
          className="control"
          value={renew ? user?.username : username}
          autoComplete="username"
          readOnly={renew}
          maxLength={64}
          autoCapitalize="off"
          required
          onChange={(e) => setUsername(e.target.value)}
        />
      </label>
      <label className="grid gap-1.5">
        {creating ? "初始密码" : "密码"}
        <input
          className="control"
          type="password"
          value={password}
          minLength={8}
          maxLength={256}
          autoComplete={creating ? "new-password" : "current-password"}
          placeholder="至少 8 位"
          required
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
    </>
  );
  return (
    <Panel
      title="账号与云端"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {user && !renew ? (
        <div className="space-y-5 p-4">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <strong className="flex items-center gap-2 break-all">
              <Cloud size={18} className="shrink-0 text-emerald-300" />
              {user.username}
            </strong>
            <p className="mt-2 text-xs text-zinc-400">
              {user.role === "admin" ? "网站管理员" : "普通账号"} · 个人云端
            </p>
            {usage && (
              <div className="mt-3 space-y-1 text-xs text-zinc-300 tabular-nums">
                <p>
                  云端空间 · {storageSize(usage.usedBytes)} / {usage.storageMiB} MiB
                </p>
                <p>
                  所有项目 {storageSize(usage.projectBytes)} · 历史版本 {storageSize(usage.historyBytes)}
                </p>
                <p className="text-zinc-400">
                  项目和版本共用的素材只计入项目，多个版本共用的素材只计一次。
                </p>
                <p>
                  今日 AI · {usage.aiUsed} / {usage.aiDaily} 次
                </p>
                <p>
                  今日费用 · ${usage.aiSpentUsd.toFixed(5)} / $
                  {(usage.aiBudgetCents / 100).toFixed(2)}
                </p>
                <p>
                  每分钟 {usage.aiPerMinute} 次 · 同时 {usage.aiConcurrent} 个任务
                </p>
                <p className="text-zinc-400">按官方标准价逐步结算，北京时间零点重置。</p>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            {(expired || saveStatus === "error") && (
              <button
                type="button"
                disabled={busy}
                className="action primary"
                onClick={() => {
                  setPassword("");
                  setError("");
                  setRenew(true);
                }}
              >
                重新登录
              </button>
            )}
            <button
              type="button"
              className="action flex-1 border border-ink/12"
              disabled={busy}
              onClick={() => void run(exit)}
            >
              <LogOut size={16} />
              退出登录
            </button>
          </div>
          {user.role === "admin" && (
            <section className="space-y-4 border-t border-ink/8 pt-5">
              <h3 className="font-semibold">分配账号</h3>
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    const member = await createUser(user, username, password);
                    setMembers((list) => [member, ...list]);
                    setUsername("");
                    setPassword("");
                    setNotice("已创建账号 " + member.username + "，请将登录信息交给使用者。");
                  });
                }}
              >
                {fields(true)}
                <button type="submit" className="action primary w-full" disabled={busy}>
                  <UserPlus size={16} />
                  创建普通账号
                </button>
              </form>
              {notice && (
                <p role="status" className="break-all text-sm text-emerald-300">
                  {notice}
                </p>
              )}
              <h3 className="font-semibold">账号列表 · {members.length}</h3>
              <div className="space-y-2">
                {members.map((member) => (
                  <div key={member.id} className="rounded-lg bg-zinc-950/50 px-3 text-sm">
                    <div className="flex min-h-12 items-center gap-2">
                      <span className="flex-1 truncate">{member.username}</span>
                      <span className="text-xs text-zinc-400">
                        {member.role === "admin" ? "管理员" : member.disabled ? "已停用" : "正常"}
                      </span>
                      <button
                        type="button"
                        className="action min-h-8 px-2 text-xs"
                        disabled={busy}
                        aria-expanded={editing === member.id}
                        onClick={() => {
                          setNotice("");
                          setEditing(editing === member.id ? "" : member.id);
                        }}
                      >
                        {editing === member.id ? "取消" : "额度"}
                      </button>
                      {member.role === "member" && (
                        <button
                          type="button"
                          className="action min-h-8 px-2 text-xs"
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              const updated = await setUserDisabled(
                                user,
                                member.id,
                                !member.disabled,
                              );
                              setMembers((list) =>
                                list.map((item) => (item.id === updated.id ? updated : item)),
                              );
                            })
                          }
                        >
                          {member.disabled ? "启用" : "停用"}
                        </button>
                      )}
                    </div>
                    {editing === member.id && (
                      <QuotaEditor
                        account={member}
                        busy={busy}
                        onSave={(quotas) =>
                          void run(async () => {
                            const updated = await setQuotas(user, member.id, quotas);
                            setMembers((list) =>
                              list.map((item) => (item.id === updated.id ? updated : item)),
                            );
                            if (user.id === member.id)
                              setUsage((prev) => prev && { ...prev, ...quotas });
                            setEditing("");
                            setNotice("已保存 " + member.username + " 的额度。");
                          })
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <form
          className="space-y-4 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              if (user) {
                const account = await login(user.username, password);
                writeLocal("studio-account", account.id);
                await flushProject();
                onClose();
              } else {
                await flushProject();
                const account = await login(username, password);
                writeLocal("studio-account", account.id);
                window.location.reload();
              }
            });
          }}
        >
          <p className="text-sm leading-relaxed text-zinc-400">
            {renew
              ? "请登录原账号以重试保存。"
              : "账号由网站管理员分配。登录后自动保存到个人云端。本机项目保留在当前浏览器，可在项目管理中选择上传。"}
          </p>
          {fields(false)}
          <button type="submit" className="action primary w-full" disabled={busy}>
            {busy ? "登录中…" : "登录"}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="px-4 pb-4 text-red-300">
          {error}
        </p>
      )}
    </Panel>
  );
}
