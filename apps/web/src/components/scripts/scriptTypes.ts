import common from "@minecraft/common/index.d.ts?raw";
import server from "@minecraft/server/index.d.ts?raw";
import forms from "@minecraft/server-ui/index.d.ts?raw";
import blocks from "../../../node_modules/@minecraft/vanilla-data/lib/mojang-block.d.ts?raw";
import { languages, typescript } from "monaco-editor";

// Ambient modules also resolve in Monaco models opened without a physical node_modules tree.
const definitions = [
  ["common", common],
  ["server", server],
  ["server-ui", forms],
  ["vanilla-data", blocks.replaceAll("export declare ", "export ")],
];

for (const defaults of [typescript.javascriptDefaults, typescript.typescriptDefaults]) {
  for (const [name, source] of definitions) {
    defaults.addExtraLib(
      'declare module "@minecraft/' + name + '" {\n' + source + "\n}",
      "file:///sapi/" + name + ".d.ts",
    );
  }
}

const tips = new Map([
  ["world", "访问世界、维度、在线玩家和游戏事件。"],
  ["system", "安排定时任务，或订阅系统事件。20 游戏刻约为 1 秒。"],
  ["afterEvents", "事件发生后触发，可读取结果并执行操作。"],
  ["beforeEvents", "事件发生前触发。修改世界的操作通常需要放进 system.run 回调。"],
  ["subscribe", "注册监听函数，事件触发时会收到事件对象。"],
  ["playerSpawn", "玩家进入世界或重生时触发。用 initialSpawn 区分首次进入。"],
  ["itemUse", "玩家成功使用物品时触发，source 是玩家，itemStack 是使用的物品。"],
  ["sendMessage", "world 向所有玩家发送消息，player 只向该玩家发送消息。"],
  ["getAllPlayers", "获取当前世界中所有在线玩家。"],
  ["runInterval", "每隔指定游戏刻执行一次。将返回值传给 system.clearRun 可停止。"],
  ["runTimeout", "延迟指定游戏刻执行一次。"],
  ["ActionFormData", "创建按钮菜单，用 show(player) 显示给玩家。需要启用表单模块。"],
]);

for (const language of ["javascript", "typescript"]) {
  languages.registerHoverProvider(language, {
    provideHover(model, position) {
      if (!/^(?:\/)?BP\/scripts\//i.test(model.uri.path)) return;
      const word = model.getWordAtPosition(position);
      const tip = word && tips.get(word.word);
      if (tip) return { contents: [{ value: "**SAPI** · " + tip }] };
    },
  });
}
