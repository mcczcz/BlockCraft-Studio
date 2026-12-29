import { generateUuid, VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { readJson, rows, str } from "../blockLoot.js";

export const manifestPath = "BP/manifest.json";
export const server = "@minecraft/server";
export const forms = "@minecraft/server-ui";
export const versions = { [server]: "2.12.0", [forms]: "2.4.0" };
export const isScript = (path: string) => /^BP\/scripts\/.+\.[jt]s$/i.test(path);
export const runtimePath = (path: string) => path.replace(/\.ts$/i, ".js");

export function scriptInfo(snapshot: VfsSnapshot) {
  const doc = readJson(snapshot, manifestPath);
  const modules = doc?.modules;
  const dependencies = doc?.dependencies ?? [];
  const scripts = rows(modules) ? modules.filter((m) => m.type === "script") : [];
  const mod = scripts[0];
  const entry = str(mod?.entry) || "scripts/main.js";
  const output = "BP/" + entry;
  const tsPath = output.replace(/\.js$/, ".ts");
  const path = !snapshot.files[output] && snapshot.files[tsPath] ? tsPath : output;
  const file = snapshot.files[path];
  const version = (name: string) =>
    rows(dependencies) ? str(dependencies.find((d) => d.module_name === name)?.version) : "";
  let error = "";
  if (!doc || !rows(modules) || !rows(dependencies)) {
    error = "请先检查行为包清单的 modules 和 dependencies。";
  } else if (scripts.length > 1 || (mod?.language && mod.language !== "javascript")) {
    error = "请在行为包清单中确认唯一的 JavaScript 入口。";
  } else if (
    !/^scripts\/.+\.js$/.test(entry) ||
    entry.split("/").some((s) => !s || s === "." || s === ".." || s.includes("\\"))
  ) {
    error = "入口应为 scripts/ 下的 .js 文件，请先修改行为包清单。";
  } else if (file && file.kind !== "text") {
    error = "入口路径已被二进制文件占用。";
  } else if (
    dependencies.some(
      (d) => (d.module_name === server || d.module_name === forms) && !str(d.version),
    )
  ) {
    error = "请在行为包清单中填写有效的脚本依赖版本。";
  }
  const ready = !error && !!file && !!mod?.language && !!mod.entry && !!version(server);
  return { doc, mod, entry, path, ready, error, core: version(server), ui: version(forms) };
}

export function enableScripts(snapshot: VfsSnapshot, withForms = false) {
  const { doc, mod, path, entry, error, core, ui } = scriptInfo(snapshot);
  if (error || !doc) throw new Error(error);
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  const modules = doc.modules;
  const dependencies = doc.dependencies ?? [];
  if (!rows(modules) || !rows(dependencies)) throw new Error("清单格式错误。");
  if (!mod) {
    modules.push({
      type: "script",
      language: "javascript",
      entry,
      uuid: generateUuid(),
      version: [1, 0, 0],
    });
  } else {
    mod.language = "javascript";
    mod.entry = entry;
  }
  if (!core) dependencies.push({ module_name: server, version: versions[server] });
  if (withForms && !ui) dependencies.push({ module_name: forms, version: versions[forms] });
  vfs.writeJson(manifestPath, { ...doc, dependencies });
  if (!vfs.has(path)) {
    vfs.writeText(
      path,
      'import { world, system } from "@minecraft/server";\n\n// 在这里编写脚本，或从「代码片段」插入事件。\n',
    );
  }
  return vfs.toSnapshot();
}

function relativeImport(from: string, to: string) {
  const folders = from.split("/").slice(0, -1);
  const target = to.split("/");
  while (folders.length && folders[0] === target[0]) {
    folders.shift();
    target.shift();
  }
  return ("../".repeat(folders.length) || "./") + target.join("/");
}

export function createScript(snapshot: VfsSnapshot, name: string, link: boolean, language = "js") {
  const { path: main, ready } = scriptInfo(snapshot);
  if (!ready) throw new Error("请先启用脚本入口。");
  const file = name.trim().replace(/\.[jt]s$/i, "");
  if (!/^[\w-]+(?:\/[\w-]+)*$/.test(file)) {
    throw new Error("请用英文、数字、下划线或短横线命名，可用 / 分隔目录。");
  }
  const path = "BP/scripts/" + file + "." + language;
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  if (
    vfs
      .listFiles()
      .some(
        (p) =>
          runtimePath(p).toLowerCase() === runtimePath(path).toLowerCase() ||
          p.startsWith(path + "/") ||
          path.startsWith(p + "/"),
      )
  ) {
    throw new Error("文件或目录已存在，或同名 JS 与 TS 会导出到相同路径。");
  }
  vfs.writeText(path, 'import { world, system } from "@minecraft/server";\n\n');
  if (link) {
    const source = vfs.readText(main) ?? "";
    const specifier = relativeImport(main, runtimePath(path));
    const imports = source.matchAll(/^[ \t]*import\s+(?:[^;"']*?\s+from\s*)?["']([^"']+)["']/gm);
    if (!Array.from(imports).some((match) => match[1] === specifier)) {
      vfs.writeText(
        main,
        source + (source.endsWith("\n") ? "" : "\n") + 'import "' + specifier + '";\n',
      );
    }
  }
  return { snapshot: vfs.toSnapshot(), path };
}
