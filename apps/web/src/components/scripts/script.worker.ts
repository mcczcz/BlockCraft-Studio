import type { VfsSnapshot } from "@mc-studio/bedrock";
import ts from "typescript";
import { rows, str } from "../blockLoot.js";
import type { ScriptBuild, ScriptIssue } from "./scriptBuild.js";
import { definitions } from "./scriptDeclarations.js";
import { isScript, manifestPath, runtimePath, scriptInfo, versions } from "./scriptProject.js";

const libraries = import.meta.glob<string>("../../../../../node_modules/typescript/lib/lib.es*.d.ts", {
  exhaustive: true, eager: true, query: "?raw", import: "default",
});
const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  types: [],
  allowJs: true,
  checkJs: true,
  skipLibCheck: true,
  noUncheckedSideEffectImports: true,
  rewriteRelativeImportExtensions: true,
  outDir: "/out",
};

function compile(snapshot: VfsSnapshot): ScriptBuild {
  const info = scriptInfo(snapshot);
  const issues: ScriptIssue[] = [];
  const compiled: Record<string, string> = {};
  const sources = new Map<string, string>();
  const paths = Object.keys(snapshot.files).filter(isScript);
  const outputs = new Map<string, string>();
  let blocked = false;
  function report(path: string, message: string, severity: ScriptIssue["severity"] = "error",
    source?: ts.SourceFile, start?: number, length = 1) {
    const issue: ScriptIssue = { path, message, severity };
    if (source && start !== undefined) {
      const pos = source.getLineAndCharacterOfPosition(start);
      issue.line = pos.line + 1;
      issue.column = pos.character + 1;
      issue.range = { start, end: start + length };
    }
    issues.push(issue);
  }
  if (info.error || !info.ready) report(manifestPath, info.error ||
    (!snapshot.files[info.path] ? "找不到入口 " + info.entry + "，请在脚本工作区配置入口。" :
      "请补齐清单中的脚本入口、语言及 @minecraft/server 依赖。"));
  const deps = new Map<string, string>();
  if (rows(info.doc?.dependencies)) {
    for (const dep of info.doc.dependencies) deps.set(str(dep.module_name), str(dep.version));
  }
  let otherVersion = false;
  for (const [name, version] of Object.entries(versions)) {
    if (deps.has(name) && deps.get(name) !== version) {
      otherVersion = true;
      report(manifestPath, name + " 使用 " + deps.get(name) + "，内置声明为 " + version + "，类型提示仅供参考。", "warning");
    }
  }
  for (const path of paths) {
    const file = snapshot.files[path]!;
    if (file.kind !== "text") {
      report(path, "无法读取二进制脚本。");
      blocked = true;
      continue;
    }
    sources.set("/" + path, file.content);
    if (/\.d\.ts$/i.test(path)) continue;
    const output = runtimePath(path);
    if (outputs.has(output)) {
      report(path, "与 " + outputs.get(output) + " 同时输出到 " + output + "，请重命名其中一个。");
      blocked = true;
    }
    outputs.set(output, path);
  }
  for (const [path, text] of Object.entries(libraries)) sources.set(path.slice(path.lastIndexOf("/")), text);
  const api = definitions.map(([name, text]) => 'declare module "@minecraft/' + name + '" {\n' + text + "\n}").join("\n");
  sources.set("/sapi.d.ts", api + "\ndeclare const console: { log(...v: unknown[]): void; warn(...v: unknown[]): void; error(...v: unknown[]): void };");
  const host: ts.CompilerHost = {
    getSourceFile(path, target) {
      const text = sources.get(path);
      return text === undefined ? undefined : ts.createSourceFile(path, text, target, true);
    },
    fileExists: (p) => sources.has(p),
    readFile: (p) => sources.get(p),
    getCanonicalFileName: (p) => p,
    getCurrentDirectory: () => "/",
    getNewLine: () => "\n",
    useCaseSensitiveFileNames: () => true,
    getDefaultLibFileName: () => "/lib.es2022.d.ts",
    writeFile() {},
  };
  const program = ts.createProgram([...paths.map((p) => "/" + p), "/sapi.d.ts"], options, host);
  const graph = new Map<string, Set<string>>();
  const listeners = new Map<string, string>();
  for (const path of paths) {
    const source = program.getSourceFile("/" + path);
    if (!source || source.isDeclarationFile) continue;
    const typed = /\.ts$/i.test(path);
    const syntax: readonly ts.Diagnostic[] = program.getSyntacticDiagnostics(source);
    if (typed && syntax.length) blocked = true;
    for (const d of [...syntax, ...program.getSemanticDiagnostics(source)]) {
      const level = syntax.includes(d) || (typed && !otherVersion) ? "error" : "warning";
      report(path, "TS" + d.code + " · " + ts.flattenDiagnosticMessageText(d.messageText, "\n"),
        level, source, d.start, d.length);
    }
    let runtime = source;
    if (typed) {
      const result = program.emit(source, (_, text) => { compiled[path] = text; });
      const js = compiled[path];
      if (result.emitSkipped || js === undefined) {
        blocked = true;
        report(path, "未能生成 JavaScript。");
        continue;
      }
      runtime = ts.createSourceFile(runtimePath(path), js, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
    }
    // Use emitted imports so type-only dependencies never count as loaded game scripts.
    const links = new Set<string>();
    graph.set(path, links);
    function visit(node: ts.Node) {
      let spec: ts.Node | undefined;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) spec = node.moduleSpecifier;
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        spec = node.arguments[0];
        if (spec && !ts.isStringLiteralLike(spec)) report(path, "动态导入路径需要在游戏中确认。", "warning");
      }
      if (spec && ts.isStringLiteralLike(spec)) {
        const name = spec.text;
        if (name.startsWith(".")) {
          const output = new URL(name, "https://studio.invalid/" + runtimePath(path)).pathname.slice(1);
          const target = outputs.get(decodeURI(output));
          if (target) links.add(target);
          else report(path, "找不到运行时导入 " + name + "，请检查路径和 .js 后缀。");
        } else {
          links.add(name);
          if (!deps.has(name)) report(path, "清单中未声明模块 " + name + "。");
        }
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "subscribe" && node.arguments.length) {
        const key = node.getText(runtime);
        const previous = listeners.get(key);
        if (previous) report(path, "发现与 " + previous + " 相同的订阅语句，请确认是否重复注册。", "warning");
        else listeners.set(key, path);
      }
      ts.forEachChild(node, visit);
    }
    visit(runtime);
  }
  const stack = new Set<string>();
  const visited = new Set<string>();
  function walk(path: string) {
    if (stack.has(path)) {
      const chain = [...stack];
      report(path, "循环导入：" + [...chain.slice(chain.indexOf(path)), path].join(" → "), "warning");
      return;
    }
    if (visited.has(path) || !graph.has(path)) return;
    visited.add(path);
    stack.add(path);
    for (const target of graph.get(path)!) walk(target);
    stack.delete(path);
  }
  if (info.mod?.entry) walk(info.path);
  const loaded = new Set(visited);
  for (const path of graph.keys()) {
    walk(path);
    if (!loaded.has(path)) report(path, "未从入口追踪到此文件，请确认是否需要导入。", "warning");
  }
  const files = [...visited].map((path) => ({ path, imports: [...graph.get(path)!], loaded: loaded.has(path) }));
  return { files, entry: info.path, issues, compiled, blocked };
}

self.onmessage = ({ data }: MessageEvent<VfsSnapshot>) => {
  try {
    self.postMessage(compile(data));
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
