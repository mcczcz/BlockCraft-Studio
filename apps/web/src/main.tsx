import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import { logout } from "./store/cloudApi.js";
import { initializeProjects, useProjectStore } from "./store/projectStore.js";
import "./index.css";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root element #root not found");
}

const root = createRoot(rootEl);
async function start(localOnly = false) {
  root.render(
    <div role="status" className="studio items-center justify-center text-zinc-400">
      {localOnly ? "正在打开本机项目…" : "正在确认登录状态并加载项目…"}
    </div>,
  );
  try {
    await initializeProjects(localOnly);
    root.render(
      <StrictMode>
        <App localOnly={localOnly} />
      </StrictMode>,
    );
  } catch (error) {
    const user = useProjectStore.getState().user;
    root.render(
      <div className="studio items-center justify-center p-5">
        <div className="surface max-w-sm space-y-4">
          <h1 className="text-lg font-semibold">
            {user ? "无法打开云端项目" : "暂时无法确认登录状态"}
          </h1>
          <p role="alert" className="text-zinc-300">
            {error instanceof Error ? error.message : "请检查网络后重试。"}
          </p>
          <button type="button" className="action primary" onClick={() => window.location.reload()}>
            重试连接
          </button>
          <button type="button" className="action" onClick={() => void start(true)}>
            使用本机项目
          </button>
          <p className="text-xs leading-relaxed text-zinc-400">
            本机模式只打开此浏览器中的项目，不会退出账号或同步云端项目。
          </p>
          {user && (
            <button
              type="button"
              className="action"
              onClick={() => {
                void logout(user)
                  .then(() => window.location.reload())
                  .catch((err) => window.alert(err.message));
              }}
            >
              退出登录
            </button>
          )}
        </div>
      </div>,
    );
  }
}

void start();
