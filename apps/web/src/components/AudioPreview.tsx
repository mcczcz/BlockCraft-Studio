import { useState } from "react";
import { AudioLines } from "lucide-react";
import { useProjectStore } from "../store/projectStore.js";

const audioTypes: Record<string, string> = {
  ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav",
  mp3: "audio/mpeg", m4a: "audio/mp4", flac: "audio/flac", aac: "audio/aac",
  webm: "audio/webm", fsb: "audio/fsb",
};

export function audioType(path: string) {
  const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return Object.hasOwn(audioTypes, ext) ? audioTypes[ext] : undefined;
}

export function AudioPreview({ path }: { path: string }) {
  const entry = useProjectStore((s) => s.snapshot.files[path]);
  const [failed, setFailed] = useState(false);
  const mime = audioType(path);
  if (!mime || entry?.kind !== "binary") return null;
  return (
    <div className="w-full max-w-lg space-y-3 rounded-xl border border-ink/10 bg-zinc-900 p-4">
      <div className="flex items-center gap-2 text-sm text-zinc-200">
        <AudioLines size={18} className="shrink-0 text-emerald-300" />
        <span className="truncate" title={path}>{path}</span>
      </div>
      {mime === "audio/fsb" || failed ? (
        <p className="text-sm text-amber-300">浏览器无法解码此音频，请检查文件或使用 OGG、WAV 试听。</p>
      ) : (
        <audio controls preload="none" className="w-full" aria-label={"试听 " + path}
          src={"data:" + mime + ";base64," + entry.base64} onError={() => setFailed(true)}>
          <track kind="captions" />
        </audio>
      )}
    </div>
  );
}
