import { forms, server } from "./scriptProject.js";

export const snippets = [
  {
    title: "玩家加入欢迎语",
    detail: "只在玩家进入世界时发送，死亡重生不会重复触发。",
    code: `world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) player.sendMessage("欢迎来到服务器，" + player.name + "！");
});`,
  },
  {
    title: "使用指定物品",
    detail: "把雪球 ID 换成自己的物品标识符。",
    code: `world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack.typeId !== "minecraft:snowball") return;
  source.sendMessage("你使用了雪球！");
});`,
  },
  {
    title: "破坏方块",
    detail: "读取破坏前的方块类型，通知挖掘它的玩家。",
    code: `world.afterEvents.playerBreakBlock.subscribe(({ player, brokenBlockPermutation }) => {
  player.sendMessage("挖到了 " + brokenBlockPermutation.type.id);
});`,
  },
  {
    title: "保护指定方块",
    detail: "取消破坏事件，并在可写的游戏刻提示玩家。",
    code: `world.beforeEvents.playerBreakBlock.subscribe((event) => {
  if (event.block.typeId !== "minecraft:diamond_block") return;
  event.cancel = true;
  const player = event.player;
  system.run(() => player.sendMessage("这个方块受到保护。"));
});`,
  },
  {
    title: "定时显示坐标",
    detail: "每 20 游戏刻刷新所有玩家的快捷栏提示。",
    code: `system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const { x, y, z } = player.location;
    player.onScreenDisplay.setActionBar([x, y, z].map(Math.floor).join(", "));
  }
}, 20);`,
  },
  {
    title: "延迟广播",
    detail: "等待 100 游戏刻（约 5 秒）后执行一次。",
    code: `system.runTimeout(() => {
  world.sendMessage("活动开始！");
}, 100);`,
  },
  {
    title: "监听脚本命令",
    detail: "在游戏内执行 /scriptevent demo:hello 你好 触发。",
    code: `system.afterEvents.scriptEventReceive.subscribe(({ id, message }) => {
  if (id === "demo:hello") world.sendMessage(message);
});`,
  },
  {
    title: "按钮表单",
    detail: "使用雪球后显示菜单，根据选择发送消息。需要 @minecraft/server-ui。",
    code: `world.afterEvents.itemUse.subscribe(async ({ source, itemStack }) => {
  if (itemStack.typeId !== "minecraft:snowball") return;
  const result = await new ActionFormData()
    .title("快捷菜单")
    .body("请选择一项")
    .button("查看在线人数")
    .button("关闭")
    .show(source);
  if (result.selection === 0) {
    source.sendMessage("当前在线：" + world.getAllPlayers().length + " 人");
  }
});`,
  },
];

export function prepareSnippet(source: string, snippet: string) {
  let code = snippet;
  const imports: string[] = [];
  for (const module of [server, forms]) {
    const bindings = new Map<string, string>();
    for (const match of source.matchAll(
      /^[ \t]*import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/gm,
    )) {
      if (match[2] !== module) continue;
      for (const part of match[1]!.split(",")) {
        const [name, alias] = part.trim().split(/\s+as\s+/);
        if (name) bindings.set(name, alias ?? name);
      }
    }
    const missing: string[] = [];
    for (const name of module === server ? ["world", "system"] : ["ActionFormData"]) {
      const pattern = new RegExp("\\b" + name + "\\b", "g");
      if (!snippet.match(pattern)) continue;
      let local = bindings.get(name);
      if (!local) {
        local = name;
        while (new RegExp("\\b" + local + "\\b").test(source)) local = "_" + local;
        missing.push(local === name ? name : name + " as " + local);
      }
      code = code.replace(pattern, () => local);
    }
    if (missing.length)
      imports.push("import { " + missing.join(", ") + ' } from "' + module + '";');
  }
  return { header: imports.length ? imports.join("\n") + "\n\n" : "", code };
}
