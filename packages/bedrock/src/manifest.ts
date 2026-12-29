import { TARGET_FORMAT_VERSION, TARGET_MIN_ENGINE_VERSION } from "./constants.js";
import type { AddonProjectMeta, VfsSnapshot } from "./types.js";
import type { VirtualFileSystem } from "./vfs.js";

export function isEngineVersion(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 &&
    value.every((part) => Number.isSafeInteger(part) && part >= 0);
}

/** Default for new definitions that follow the engine version, never a migration rule. */
export function projectFormatVersion(
  project: Pick<VfsSnapshot, "files"> | Pick<VirtualFileSystem, "readText">,
  pack: "BP" | "RP" = "BP",
): string {
  const path = pack + "/manifest.json";
  const file = "files" in project ? project.files[path] : undefined;
  const text = "readText" in project ? project.readText(path) : file?.kind === "text" ? file.content : undefined;
  if (!text) return TARGET_FORMAT_VERSION;
  try {
    const version = JSON.parse(text)?.header?.min_engine_version;
    if (isEngineVersion(version)) return version.join(".");
  } catch {
    // The manifest may be in the middle of a code edit.
  }
  return TARGET_FORMAT_VERSION;
}

export type ManifestDependency =
  | { uuid: string; version: [number, number, number]; module_name?: never }
  | { module_name: string; version: string; uuid?: never };

export interface BedrockManifest {
  format_version: 2;
  header: {
    name: string;
    description: string;
    uuid: string;
    version: [number, number, number];
    min_engine_version: [number, number, number];
  };
  modules: Array<{
    type: "data" | "resources" | "script";
    uuid: string;
    version: [number, number, number];
  }>;
  dependencies?: ManifestDependency[];
}

export function generateUuid(): string {
  return crypto.randomUUID();
}

export function createAddonManifests(meta: AddonProjectMeta): {
  bpManifest: BedrockManifest;
  rpManifest: BedrockManifest;
} {
  const version: [number, number, number] = meta.version ?? [1, 0, 0];
  const bpHeaderUuid = meta.bpHeaderUuid ?? generateUuid();
  const bpModuleUuid = meta.bpModuleUuid ?? generateUuid();
  const rpHeaderUuid = meta.rpHeaderUuid ?? generateUuid();
  const rpModuleUuid = meta.rpModuleUuid ?? generateUuid();

  const rpManifest: BedrockManifest = {
    format_version: 2,
    header: {
      name: `${meta.name} (RP)`,
      description: meta.description,
      uuid: rpHeaderUuid,
      version,
      min_engine_version: [...(meta.minEngineVersion ?? TARGET_MIN_ENGINE_VERSION)],
    },
    modules: [
      {
        type: "resources",
        uuid: rpModuleUuid,
        version,
      },
    ],
  };

  const bpManifest: BedrockManifest = {
    format_version: 2,
    header: {
      name: `${meta.name} (BP)`,
      description: meta.description,
      uuid: bpHeaderUuid,
      version,
      min_engine_version: [...(meta.minEngineVersion ?? TARGET_MIN_ENGINE_VERSION)],
    },
    modules: [
      {
        type: "data",
        uuid: bpModuleUuid,
        version,
      },
    ],
    dependencies: [
      {
        uuid: rpHeaderUuid,
        version,
      },
    ],
  };

  return { bpManifest, rpManifest };
}
