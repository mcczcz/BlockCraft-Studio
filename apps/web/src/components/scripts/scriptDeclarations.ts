import common from "@minecraft/common/index.d.ts?raw";
import server from "@minecraft/server/index.d.ts?raw";
import forms from "@minecraft/server-ui/index.d.ts?raw";
import blocks from "../../../node_modules/@minecraft/vanilla-data/lib/mojang-block.d.ts?raw";

export const definitions = [
  ["common", common],
  ["server", server],
  ["server-ui", forms],
  ["vanilla-data", blocks.replaceAll("export declare ", "export ")],
] as const;
