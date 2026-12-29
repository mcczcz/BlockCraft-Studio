import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";
import type { VirtualFileSystem } from "@mc-studio/bedrock";
import ts from "typescript";
import { scriptContext, scriptPath, scriptVersions } from "./scriptContext.js";

const require = createRequire(import.meta.url);
const declarations = new Map<string, string>();
const api: { module: string; name: string; signature: string; docs: string }[] = [];

function indexApi(module: string, source: string) {
  const file = ts.createSourceFile("index.d.ts", source, ts.ScriptTarget.Latest, true);
  function add(name: string, node: ts.Node, signature = node.getText(file)) {
    const comment = ts.getLeadingCommentRanges(source, node.getFullStart())?.at(-1);
    const docs = comment
      ? source
          .slice(comment.pos, comment.end)
          .replace(/^\/\*\*|\*\/$/g, "")
          .replace(/^\s*\* ?/gm, "")
          .trim()
          .slice(0, 800)
      : "";
    api.push({ module, name, signature: signature.slice(0, 600), docs });
  }
  for (const node of file.statements) {
    if (ts.isVariableStatement(node)) {
      for (const item of node.declarationList.declarations) add(item.name.getText(file), node);
    } else if (
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isEnumDeclaration(node)
    ) {
      const name = node.name?.text;
      if (!name) continue;
      add(name, node, node.getText(file).split("{", 1)[0]!.trim());
      for (const member of node.members) {
        if (
          ts.getCombinedModifierFlags(member) &
          (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)
        )
          continue;
        const key = ts.isConstructorDeclaration(member)
          ? "constructor"
          : member.name?.getText(file);
        if (key) add(name + "." + key, member);
      }
    } else if (ts.isFunctionDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      if (node.name) add(node.name.text, node);
    }
  }
}

// Read the same pinned packages as the editor. Project paths never become host file paths.
for (const module of [
  ...Object.keys(scriptVersions),
  "@minecraft/common",
  "@minecraft/vanilla-data",
]) {
  const path =
    module === "@minecraft/vanilla-data"
      ? join(dirname(require.resolve(module)), "mojang-block.d.ts")
      : require.resolve(module + "/index.d.ts");
  const source = readFileSync(path, "utf8");
  declarations.set("/types/" + module + ".d.ts", source);
  if (Object.hasOwn(scriptVersions, module)) indexApi(module, source);
}

export function lookupApi(target: string) {
  const query = target
    .trim()
    .replace(/\(.*$/, "")
    .toLowerCase()
    .replace(/^world\.(afterevents|beforeevents)\./, "world$1.")
    .replace(/^system\.(afterevents|beforeevents)\./, "system$1.");
  const matches = api.filter((item) => item.name.toLowerCase().includes(query));
  const score = (name: string) =>
    name === query ? 0 : name.endsWith("." + query) ? 1 : name.startsWith(query + ".") ? 2 : 3;
  matches.sort((a, b) => score(a.name.toLowerCase()) - score(b.name.toLowerCase()));
  return {
    declarationVersions: scriptVersions,
    total: matches.length,
    results: matches.slice(0, 8).map((item, i) => (i < 3 ? item : { ...item, docs: undefined })),
    related: matches.slice(8, 48).map((item) => item.name),
  };
}

const libDir = dirname(require.resolve("typescript"));
const compiler: ts.CompilerOptions = {
  allowJs: true,
  checkJs: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
  noUncheckedSideEffectImports: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  paths: { "@minecraft/*": ["/types/@minecraft/*.d.ts"] },
};
declarations.set(
  "/types/console.d.ts",
  "declare const console: { log(...args: unknown[]): void; warn(...args: unknown[]): void; error(...args: unknown[]): void };",
);

function readLibrary(path: string) {
  if (!/^\/lib\.([a-z0-9.]+)\.d\.ts$/.test(path)) return undefined;
  if (!declarations.has(path)) {
    const text = ts.sys.readFile(join(libDir, path.slice(1)));
    if (text !== undefined) declarations.set(path, text);
  }
  return declarations.get(path);
}

export function inspectScripts(vfs: VirtualFileSystem, path?: string) {
  const context = scriptContext(vfs);
  const files = new Map<string, string>();
  const scripts = vfs.listFiles("BP/scripts/").filter((p) => scriptPath.test(p));
  if (path && !scripts.includes(path))
    return { error: "请指定 BP/scripts/ 中存在的 JS 或 TS 文件。", context };
  // Prioritize the requested file and the entry when a project is too large for one check.
  const entry = context.entries[0]?.path;
  const paths = new Set(scripts);
  const order = new Set([path, entry, ...scripts]);
  let size = 0;
  for (const p of order) {
    if (!p || !paths.has(p)) continue;
    const file = vfs.getEntry(p);
    if (file?.kind !== "text" || size + file.content.length > 1_000_000) continue;
    files.set("/" + p, file.content);
    size += file.content.length;
    if (files.size >= 100) break;
  }
  const issues: string[] = [];
  if (!context.entries.length && !("manifestError" in context)) issues.push("清单未配置脚本入口。");
  if (context.entries.length > 1) issues.push("清单含多个脚本入口，请确认加载方式。");
  for (const item of context.entries) {
    if (!item.exists || !item.path.endsWith(".js") || item.language !== "javascript") {
      issues.push("请检查入口路径、文件和脚本语言 " + item.path);
    }
  }
  const deps = new Map(context.dependencies.map((d) => [d.module, d.version] as const));
  for (const [module, version] of Object.entries(scriptVersions)) {
    if (deps.has(module) && deps.get(module) !== version)
      issues.push(module + " 版本与内置声明不同，类型诊断仅供参考。");
  }
  if (files.size < scripts.length) issues.push("只检查了部分脚本，未载入的依赖可能导致误报。");
  if (!files.size) return { context, issues, checked: 0 };
  const read = (p: string) => files.get(p) ?? declarations.get(p) ?? readLibrary(p);
  const host: ts.CompilerHost = {
    readFile: read,
    fileExists: (p) => read(p) !== undefined,
    getSourceFile: (p, target) => {
      const text = read(p);
      return text === undefined ? undefined : ts.createSourceFile(p, text, target);
    },
    getDefaultLibFileName: () => "/lib.es2022.d.ts",
    getCanonicalFileName: (p) => p,
    getCurrentDirectory: () => "/",
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    writeFile() {},
  };
  const program = ts.createProgram([...files.keys(), "/types/console.d.ts"], compiler, host);
  const imports: { path: string; modules: string[] }[] = [];
  const diagnostics: { path: string; line: number; column: number; message: string }[] = [];
  const missing = new Set<string>();
  for (const p of files.keys()) {
    const file = program.getSourceFile(p)!;
    const modules: string[] = [];
    for (const statement of file.statements) {
      if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
      const specifier = statement.moduleSpecifier;
      if (!specifier || !ts.isStringLiteral(specifier)) continue;
      if (
        ts.isImportDeclaration(statement)
          ? statement.importClause?.isTypeOnly
          : statement.isTypeOnly
      )
        continue;
      const name = specifier.text;
      modules.push(name);
      if (name.startsWith("@minecraft/") && !deps.has(name)) missing.add(name);
      if (
        p.endsWith(".js") &&
        name.startsWith(".") &&
        !paths.has(posix.join(posix.dirname(p.slice(1)), name))
      ) {
        issues.push(p.slice(1) + " 未找到相对导入 " + name + "，请核对 .js 后缀和路径。");
      }
    }
    imports.push({ path: p.slice(1), modules: modules.slice(0, 20) });
    if (diagnostics.length >= 24) continue;
    for (const diagnostic of [
      ...program.getSyntacticDiagnostics(file),
      ...program.getSemanticDiagnostics(file),
    ]) {
      const pos = file.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
      diagnostics.push({
        path: p.slice(1),
        line: pos.line + 1,
        column: pos.character + 1,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, " ").slice(0, 350),
      });
      if (diagnostics.length >= 24) break;
    }
  }
  return {
    context,
    issues: issues.slice(0, 16),
    missingDependencies: [...missing],
    imports: imports.slice(0, 24),
    checked: files.size,
    diagnostics,
    diagnosticsLimit: 24,
  };
}
