import { describe, expect, it } from "vitest";
import { entryOdds, percent, poolOdds, ruleSummary } from "./lootModel.js";

describe("percent", () => {
  it("rounds and clamps the display value", () => {
    expect(percent(1)).toBe("100");
    expect(percent(0.5)).toBe("50");
    expect(percent(0.12345)).toBe("12.3");
    expect(percent(0.0001)).toBe("<0.1");
    expect(percent(0)).toBe("0");
  });
});

describe("entryOdds", () => {
  it("combines weight share with a chance condition", () => {
    const odds = entryOdds(
      {
        type: "item",
        name: "minecraft:stone",
        weight: 1,
        conditions: [{ condition: "random_chance", chance: 0.5 }],
        functions: [
          { function: "set_count", count: { min: 1, max: 1 } },
          { function: "enchant_randomly", treasure: false },
        ],
      },
      1,
    );
    expect(odds.share).toBe(1);
    expect(odds.gate).toBe(0.5);
    expect(odds.chance).toBe(0.5);
    expect(odds.count).toBe(1);
    expect(odds.effects).toEqual(["随机附魔"]);
    expect(odds.uncertain).toBe(false);
    expect(odds.summary).toBe("50% 概率掉落 1 个，随机附魔");
  });

  it("splits share by weight and averages a count range", () => {
    const odds = entryOdds(
      {
        type: "item",
        name: "minecraft:diamond",
        weight: 1,
        functions: [{ function: "set_count", count: { min: 2, max: 4 } }],
      },
      4,
    );
    expect(odds.share).toBe(0.25);
    expect(odds.min).toBe(2);
    expect(odds.max).toBe(4);
    expect(odds.count).toBe(3);
    expect(odds.summary).toBe("掉落 2–4 个");
  });

  it("keeps situational conditions out of the gate but lists them", () => {
    const odds = entryOdds(
      {
        type: "item",
        name: "minecraft:bone",
        weight: 1,
        conditions: [{ condition: "killed_by_player" }],
      },
      1,
    );
    expect(odds.gate).toBe(1);
    expect(odds.context).toEqual(["玩家击杀"]);
    expect(odds.uncertain).toBe(false);
    expect(odds.summary).toBe("掉落 1 个，仅在玩家击杀时");
  });

  it("flags an unrecognised condition as uncertain", () => {
    const odds = entryOdds(
      {
        type: "item",
        name: "minecraft:bone",
        weight: 1,
        conditions: [{ condition: "modded:custom" }],
      },
      1,
    );
    expect(odds.uncertain).toBe(true);
    expect(odds.context).toEqual(["modded:custom"]);
  });

  it("treats per-difficulty chances as uncertain", () => {
    const odds = entryOdds(
      {
        type: "item",
        name: "minecraft:bone",
        weight: 1,
        conditions: [{ condition: "random_difficulty_chance", default_chance: 0.5, hard: 1 }],
      },
      1,
    );
    expect(odds.uncertain).toBe(true);
    expect(odds.gate).toBe(1);
  });

  it("never drops anything for an empty entry", () => {
    const odds = entryOdds({ type: "empty", weight: 1 }, 2);
    expect(odds.count).toBe(0);
    expect(odds.summary).toBe("抽中时不掉落任何东西");
  });
});

describe("poolOdds", () => {
  it("counts empty entries toward a miss instead of a hit", () => {
    const pool = poolOdds({
      rolls: 1,
      entries: [
        { type: "item", name: "minecraft:stone", weight: 1 },
        { type: "empty", weight: 1 },
      ],
    });
    expect(pool.entries[0]!.chance).toBe(0.5);
    expect(pool.miss).toBe(0.5);
    expect(pool.expected).toBe(0.5);
  });

  it("averages a roll range", () => {
    const pool = poolOdds({
      rolls: { min: 2, max: 4 },
      entries: [{ type: "item", name: "minecraft:stone", weight: 1 }],
    });
    expect(pool.rolls).toBe(3);
    expect(pool.expected).toBe(3);
  });

  it("marks an unparsable roll count as uncertain", () => {
    const pool = poolOdds({ rolls: { min: 1 }, entries: [] });
    expect(pool.uncertain).toBe(true);
    expect(pool.rolls).toBe(1);
  });
});

describe("ruleSummary", () => {
  it("renders rates as percentages and booleans as on/off", () => {
    expect(ruleSummary({ condition: "random_chance", chance: 0.25 }, "condition")).toBe(
      "触发概率 25%",
    );
    expect(ruleSummary({ function: "enchant_randomly", treasure: true }, "function")).toBe(
      "允许宝藏附魔开",
    );
    expect(ruleSummary({ function: "set_count", count: { min: 1, max: 3 } }, "function")).toBe(
      "掉落数量 1–3",
    );
    expect(ruleSummary({ function: "furnace_smelt" }, "function")).toBe("无额外参数");
  });
});
