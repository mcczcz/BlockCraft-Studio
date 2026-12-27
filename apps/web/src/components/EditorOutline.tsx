import { ListTree, PanelLeftClose, Search, X } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";

// 标题是章节，data-outline 是章节下的条目。字段仅在搜索时显示，避免长文件淹没目录。
const sections = "h2,h3,[data-outline]";
type Link = { node: HTMLElement; title: string; parent: string; detail: string; keywords: string; field: boolean };

function readLinks(root: HTMLElement) {
  const links: Link[] = [];
  let heading = "";
  for (const node of root.querySelectorAll<HTMLElement>(`${sections},[data-field]`)) {
    if (node.closest("dialog") || node.matches(":disabled")) continue;
    const { outline, field, keywords, detail, component } = node.dataset;
    const title = (outline || field || node.textContent || "").trim();
    if (!title) continue;
    const main = node.matches("h2");
    if (main) heading = title;
    const ancestor = node.parentElement?.closest<HTMLElement>("[data-outline]");
    const parent = main ? "" : ancestor?.dataset.outline || heading;
    links.push({ node, title, parent, detail: detail ?? "", field: !!field,
      keywords: [title, component, keywords, detail].join(" ").toLowerCase() });
  }
  return links;
}

function reveal(node: HTMLElement) {
  for (let el: HTMLElement | null = node; el; el = el.parentElement) {
    if (el instanceof HTMLDetailsElement) el.open = true;
  }
  const expand = node.querySelector<HTMLButtonElement>("[data-expand]");
  if (expand?.getAttribute("aria-expanded") === "false") expand.click();
  if (node.matches("button[data-activate]")) node.click();
  requestAnimationFrame(() => {
    if (!node.isConnected) return;
    node.scrollIntoView({ block: "start", inline: "nearest" });
    node.animate([{ backgroundColor: "rgba(16,185,129,.22)" }, { backgroundColor: "transparent" }], 1100);
  });
}

export function EditorOutline({ target }: { target: RefObject<HTMLDivElement | null> }) {
  const [links, setLinks] = useState<Link[]>([]);
  const [active, setActive] = useState<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const root = target.current!;
    let frame = 0;
    function update() {
      frame = 0;
      setLinks(readLinks(root));
    }
    update();
    // 组件、交易等级等由子编辑器独立增删；只监听目录相关的结构和标记。
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(update); });
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ["data-outline", "data-field", "data-detail", "data-keywords"] });
    function track(event: Event) {
      if (!(event.target instanceof HTMLElement)) return;
      const row = event.target.closest<HTMLElement>(sections)
        ?? event.target.closest("section")?.querySelector("h2");
      if (row) setActive(row);
    }
    root.addEventListener("focusin", track);
    root.addEventListener("click", track);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      root.removeEventListener("focusin", track);
      root.removeEventListener("click", track);
    };
  }, [target]);

  const term = query.trim().toLowerCase();
  const results = links.filter((link) => term ? link.keywords.includes(term) : !link.field);
  function jump(link: Link) {
    setActive(link.node);
    setMobile(false);
    reveal(link.node);
  }
  return (
    <nav className="file-outline" aria-label="文件结构" data-collapsed={collapsed} data-mobile={mobile}
      onKeyDown={(e) => { if (e.key === "Escape") { setQuery(""); setMobile(false); } }}>
      <button type="button" className="outline-toggle action text-xs" aria-expanded={mobile}
        onClick={() => setMobile(!mobile)}><ListTree size={16} /> 文件结构与搜索</button>
      <button type="button" className="outline-expand action px-1" aria-label="展开文件结构" title="展开文件结构"
        onClick={() => setCollapsed(false)}><ListTree size={17} /></button>
      <div className="outline-body">
        <div className="flex items-center gap-2 px-2 pb-1 pl-3 text-sm font-semibold">
          <ListTree size={16} className="text-emerald-300" />文件结构
          <button type="button" className="action ml-auto px-1 text-zinc-400" aria-label="收起文件结构" title="收起文件结构"
            onClick={() => { setCollapsed(true); setMobile(false); }}><PanelLeftClose size={15} /></button>
        </div>
        <div className="relative mx-2 mb-2">
          <Search size={14} className="absolute top-1/2 left-2 -translate-y-1/2 text-zinc-400" />
          <input ref={search} className="control w-full pr-6 pl-7 text-[13px]" aria-label="搜索当前文件属性"
            placeholder="搜索属性、名称或 ID" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && results[0]) jump(results[0]); }} />
          {query && <button type="button" className="absolute top-1/2 right-1 -translate-y-1/2 p-1" aria-label="清空搜索"
            onClick={() => { setQuery(""); search.current?.focus(); }}><X size={14} /></button>}
        </div>
        <div className="min-h-0 overflow-y-auto px-1.5 pb-2">
          {!results.length && <p className="p-2 text-xs text-zinc-400">{term ? "没有匹配的属性" : "暂无可定位的配置"}</p>}
          {results.map((link, i) => (
            <button key={i} type="button" aria-current={link.node === active ? "location" : undefined}
              className="outline-link" data-child={!!link.parent && !term} title={[link.title, link.detail].filter(Boolean).join(" · ")}
              onClick={() => jump(link)}>
              <span className="min-w-0 flex-1 truncate">
                {term && link.parent && <span className="block truncate text-xs text-zinc-400">{link.parent}</span>}
                {link.title}
              </span>
              {link.detail && <span className="max-w-[42%] truncate text-xs text-zinc-400">{link.detail}</span>}
            </button>
          ))}
        </div>
      </div>
    </nav>
  );
}
