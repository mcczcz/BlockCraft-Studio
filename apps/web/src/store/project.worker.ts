import {
  VirtualFileSystem,
  analyzeProject,
  completeSinglePack,
  exportMcaddon,
  importMcaddon,
  readProjectSettings,
  validateProject,
} from "@mc-studio/bedrock";
import type { Job, Reply } from "./background.js";

const project = new VirtualFileSystem();
function send(reply: Reply, transfer: Transferable[] = []) {
  self.postMessage(reply, { transfer });
}

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    switch (data.type) {
      case "analyze":
        for (const [path, entry] of Object.entries(data.patch.files)) {
          if (!entry) project.delete(path);
          else if (entry.kind === "text") project.writeText(path, entry.content);
          else project.writeBase64(path, entry.base64);
        }
        send({ type: "analyze", result: analyzeProject(project, data.namespace) });
        break;
      case "validate":
        send({ type: "validate", result: validateProject(
          VirtualFileSystem.fromSnapshot(data.snapshot), data.namespace,
        ) });
        break;
      case "import": {
        const bytes = new Uint8Array(await data.file.arrayBuffer());
        const vfs = importMcaddon(bytes, (progress) => send({ type: "progress", progress }));
        const settings = readProjectSettings(vfs);
        const missing = !vfs.has("BP/manifest.json") ? "行为包"
          : !vfs.has("RP/manifest.json") ? "资源包" : null;
        // Only the temporary snapshot is changed until the user accepts the import.
        if (missing) completeSinglePack(vfs, settings);
        send({ type: "import", result: { settings, missing, snapshot: vfs.toSnapshot() } });
        break;
      }
      case "export": {
        const bytes = exportMcaddon(VirtualFileSystem.fromSnapshot(data.snapshot));
        send({ type: "export", result: bytes }, [bytes.buffer]);
        break;
      }
    }
  } catch (error) {
    send({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
