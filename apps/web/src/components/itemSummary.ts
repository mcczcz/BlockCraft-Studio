import type { RegisteredItemSummary } from "@mc-studio/bedrock";

function readNested(components: Record<string, unknown>, key: string, prop: string): unknown {
  const entry = components[`minecraft:${key}`];
  return entry && typeof entry === "object"
    ? (entry as Record<string, unknown>)[prop]
    : undefined;
}

function readScalar(components: Record<string, unknown>, key: string): unknown {
  return readNested(components, key, "value") ?? components[`minecraft:${key}`];
}

export function summarizeItemStats(item: RegisteredItemSummary): string[] {
  const c = item.components;
  const stats: string[] = [];

  const damage = readScalar(c, "damage");
  if (typeof damage === "number") stats.push(`伤害 ${damage}`);

  const protection = readNested(c, "wearable", "protection");
  if (typeof protection === "number") stats.push(`护甲 ${protection}`);

  const nutrition = readNested(c, "food", "nutrition");
  if (typeof nutrition === "number") stats.push(`饥饿 +${nutrition}`);

  const durability = readNested(c, "durability", "max_durability");
  if (typeof durability === "number") stats.push(`耐久 ${durability}`);

  const cooldown = readNested(c, "cooldown", "duration");
  if (typeof cooldown === "number") stats.push(`CD ${cooldown}s`);

  const fuel = readNested(c, "fuel", "duration") ?? readScalar(c, "fuel");
  if (typeof fuel === "number") stats.push(`燃料 ${fuel}s`);

  const stack = readScalar(c, "max_stack_size");
  if (typeof stack === "number" && stats.length < 2) stats.push(`堆叠 ${stack}`);

  if (stats.length === 0) {
    const count = Object.keys(c).length;
    if (count > 0) stats.push(`${count} 组件`);
  }

  return stats.slice(0, 3);
}
