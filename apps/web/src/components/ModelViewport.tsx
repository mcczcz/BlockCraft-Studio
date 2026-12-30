import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { Pose } from "./entityAnimation.js";
import {
  type Geometry,
  type Model,
  type Selection,
  type V3,
  type Cube,
  zero,
  center,
  directions,
  faceUV,
} from "./entityModel.js";

type Mode = "view" | "translate" | "rotate";
export interface PreviewGuides {
  width: number; height: number; range: number; scale: number;
  collision: boolean; player: boolean; night: boolean; bones: boolean;
}
type Props = {
  guides?: PreviewGuides;
  model: Model;
  selection: Selection;
  select: (s: Selection) => void;
  change: (g: Geometry) => void;
  reset: number;
  animation?: {
    pose: Pose;
    playing: boolean;
    record: (channel: "rotation" | "position", value: V3) => void;
  };
};
const radians = Math.PI / 180;
function point([x, y, z]: V3) {
  return new T.Vector3(-x, y, z);
}
function orient(node: T.Object3D, rotation: V3 = zero) {
  node.rotation.set(-rotation[0] * radians, -rotation[1] * radians, rotation[2] * radians, "ZYX");
}
function mappedBox(c: Cube, geo: Geometry, mirror: boolean, inflate: number) {
  const [x, y, z] = c.size.map((n) => Math.max(0.001, n + inflate * 2)) as V3;
  const box = new T.BoxGeometry(x, y, z);
  const attr = box.getAttribute("uv");
  const { texture_width: w, texture_height: h } = geo.description;
  directions.forEach((side, i) => {
    const key = mirror && side === "west" ? "east" : mirror && side === "east" ? "west" : side;
    const rect = faceUV(c, key);
    if (!rect) {
      box.groups[i]!.count = 0;
      return;
    }
    for (let k = 0; k < 4; k++) {
      let a = k % 2,
        b = k < 2 ? 0 : 1;
      if (side === "up" || side === "down") {
        a = 1 - a;
        b = 1 - b;
      }
      if (mirror) a = 1 - a;
      const turns = ((((rect.uv_rotation ?? 0) % 360) + 360) % 360) / 90;
      for (let t = 0; t < turns; t++) [a, b] = [b, 1 - a];
      attr.setXY(
        4 * i + k,
        (rect.uv[0] + a * rect.uv_size[0]) / w,
        1 - (rect.uv[1] + b * rect.uv_size[1]) / h,
      );
    }
  });
  box.setIndex(
    box.groups.flatMap((g) =>
      g.count ? Array.from(box.index!.array.slice(g.start, g.start + 6)) : [],
    ),
  );
  box.clearGroups();
  return box;
}
function createScene(canvas: HTMLCanvasElement, get: () => Props) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(38, 1, 0.05, 10000);
  const orbit = new OrbitControls(camera, canvas);
  const control = new TransformControls(camera, canvas);
  control.setSize(0.78);
  control.setRotationSnap(5 * radians);
  control.setTranslationSnap(0.5);
  const grid = new T.GridHelper(80, 40, 0x588e89, 0x495863);
  grid.material.transparent = true;
  grid.material.opacity = 0.32;
  const light = new T.DirectionalLight(0xffffff, 1.8);
  light.position.set(8, 16, -10);
  const group = new T.Group();
  const guides = new T.Group();
  const sky = new T.HemisphereLight(0xffffff, 0xb3c1d8, 1.8);
  scene.add(
    group,
    guides,
    grid,
    light,
    sky,
    control.getHelper(),
  );
  const render = () => renderer.render(scene, camera);
  orbit.addEventListener("change", render);
  control.addEventListener("change", render);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    render();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  const tex = new T.Texture();
  tex.magFilter = tex.minFilter = T.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaTest: 0.1 });
  const outline = new T.LineBasicMaterial({
    color: 0x29efbf,
    depthTest: false,
    transparent: true,
    opacity: 0.88,
  });
  const meshes: T.Mesh[] = [];
  let previous = "",
    image: HTMLImageElement | undefined;
  let down: T.Vector2 | undefined;
  const startPosition = new T.Vector3();
  const startRotation = new T.Quaternion();
  function press(e: PointerEvent) {
    if (e.button === 0 && !control.dragging) down = new T.Vector2(e.clientX, e.clientY);
  }
  function release(e: PointerEvent) {
    const start = down;
    down = undefined;
    if (e.button !== 0 || !start || start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4)
      return;
    const r = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      camera,
    );
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) get().select(hit.object.userData.selection);
  }
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointerup", release);
  control.addEventListener("dragging-changed", (e) => {
    orbit.enabled = !e.value;
    if (e.value) {
      down = undefined;
      startPosition.copy(control.object!.position);
      startRotation.copy(control.object!.quaternion);
    }
  });
  control.addEventListener("mouseUp", () => {
    const node = control.object!;
    if (
      control.mode === "rotate"
        ? startRotation.angleTo(node.quaternion) < 1e-7
        : startPosition.distanceToSquared(node.position) < 1e-12
    )
      return;
    const { selection: s, model, change, animation } = get();
    const round = (v: number) => Math.round(v * 1000) / 1000;
    if (animation) {
      const bone = model.geo.bones[s.bone]!;
      if (control.mode === "rotate") {
        const { x, y, z } = node.rotation;
        const rest = bone.rotation ?? zero;
        animation.record("rotation", [
          round(-x / radians - rest[0]),
          round(-y / radians - rest[1]),
          round(z / radians - rest[2]),
        ]);
      } else {
        const d = node.position.clone().sub(startPosition);
        const p = animation.pose[bone.name]?.position ?? zero;
        animation.record("position", [round(p[0] - d.x), round(p[1] + d.y), round(p[2] + d.z)]);
      }
      return;
    }
    const geo = structuredClone(model.geo),
      b = geo.bones[s.bone]!;
    const cube = s.cube === undefined ? undefined : b.cubes![s.cube]!;

    if (control.mode === "rotate") {
      const { x, y, z } = node.rotation;
      if (cube && !cube.pivot) cube.pivot = center(cube);
      (cube ?? b).rotation = [round(-x / radians), round(-y / radians), round(z / radians)];
    } else {
      const d = node.position.clone().sub(startPosition);
      const shift = (v: V3) => [round(v[0] - d.x), round(v[1] + d.y), round(v[2] + d.z)] as V3;
      const move = (c: Cube) => {
        c.origin = shift(c.origin);
        if (c.pivot) c.pivot = shift(c.pivot);
      };
      if (cube) move(cube);
      else {
        const moveBone = (i: number) => {
          const bone = geo.bones[i]!;
          bone.pivot = shift(bone.pivot ?? zero);
          bone.cubes?.forEach(move);
          geo.bones.forEach((child, j) => {
            if (child.parent === bone.name) moveBone(j);
          });
        };
        moveBone(s.bone);
      }
    }
    change(geo);
  });
  function clear() {
    control.detach();
    group.traverse((node) => {
      if (node instanceof T.Mesh || node instanceof T.LineSegments) node.geometry.dispose();
    });
    group.clear();
    meshes.length = 0;
  }
  function clearGuides() {
    guides.traverse((node) => {
      if (node instanceof T.Line || node instanceof T.Mesh) {
        node.geometry.dispose();
        node.material.dispose();
      }
    });
    guides.clear();
  }
  function updateGuides(options: PreviewGuides) {
    clearGuides();
    const { night, scale, width, height, range } = options;
    group.scale.setScalar(scale);
    light.intensity = night ? 0.55 : 1.8;
    sky.intensity = night ? 0.65 : 1.8;
    sky.color.setHex(night ? 0x8ca9ff : 0xffffff);
    function box(w: number, h: number, x: number, color: number) {
      const shape = new T.BoxGeometry(w, h, w);
      const edges = new T.LineSegments(new T.EdgesGeometry(shape),
        new T.LineBasicMaterial({ color, transparent: true, opacity: 0.85, depthTest: false }));
      shape.dispose();
      edges.position.set(x, h / 2, 0);
      edges.renderOrder = 3;
      guides.add(edges);
    }
    if (options.collision) box(width * 16, height * 16, 0, 0x2be9cc);
    if (options.player) box(9.6, 28.8, width * 8 + 14, 0x91b9ff);
    if (range > 0) {
      const points = Array.from({ length: 96 }, (_, i) => {
        const angle = (i * Math.PI) / 48;
        return new T.Vector3(Math.cos(angle) * range * 16, 0.2, Math.sin(angle) * range * 16);
      });
      guides.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({ color: 0xffb64c })));
    }
    if (options.bones) guides.add(new T.ArrowHelper(new T.Vector3(0, 0, -1), new T.Vector3(0, 1, 0), 15, 0xffb64c));
    render();
  }
  function fit(front = false) {
    const bounds = new T.Box3().setFromObject(group);
    if (get().guides) bounds.expandByObject(guides);
    const size = bounds.getSize(new T.Vector3());
    bounds.getCenter(orbit.target);
    const distance = (Math.max(8, size.length()) * 1.75) / Math.min(1, camera.aspect);
    camera.position
      .copy(orbit.target)
      .addScaledVector(
        (front ? new T.Vector3(0, 0, -1) : new T.Vector3(-0.72, 0.52, -1)).normalize(),
        distance,
      );
    orbit.update();
    render();
  }
  let nodes: T.Group[] = [];
  const origins: T.Vector3[] = [];
  function pose() {
    const { animation, model } = get();
    if (!animation) return;
    model.geo.bones.forEach((bone, i) => {
      const node = nodes[i]!;
      const offsets = animation.pose[bone.name];
      node.position.copy(origins[i]!);
      const rotation = bone.rotation ?? zero;
      if (!offsets) {
        orient(node, rotation);
        node.scale.setScalar(1);
        return;
      }
      const [x, y, z] = offsets.position;
      node.position.x -= x;
      node.position.y += y;
      node.position.z += z;
      orient(node, [
        rotation[0] + offsets.rotation[0],
        rotation[1] + offsets.rotation[1],
        rotation[2] + offsets.rotation[2],
      ]);
      node.scale.set(...offsets.scale);
    });
    render();
  }
  function update(mode: Mode) {
    clear();
    const {
      model: { geo, texture },
      selection: s,
    } = get();
    if (previous !== texture) {
      previous = texture;
      const next = new Image();
      image = next;
      next.onload = () => {
        if (image !== next) return;
        tex.image = next;
        tex.needsUpdate = true;
        material.map = tex;
        material.needsUpdate = true;
        render();
      };
      next.src = "data:image/png;base64," + texture;
    }
    nodes = geo.bones.map(() => new T.Group());
    const indices = new Map(geo.bones.map((b, i) => [b.name, i]));
    geo.bones.forEach((b, i) => {
      const parent = indices.get(b.parent ?? "");
      const bone = nodes[i]!,
        pivot = point(b.pivot ?? zero);
      bone.position.copy(pivot);
      if (parent !== undefined) bone.position.sub(point(geo.bones[parent]!.pivot ?? zero));
      origins[i] = bone.position.clone();
      orient(bone, b.rotation);
      (parent === undefined ? group : nodes[parent]!).add(bone);
      if (s.bone === i && s.cube === undefined && mode !== "view") control.attach(bone);
      b.cubes?.forEach((c, j) => {
        const holder = new T.Group();
        const axis = point(c.pivot ?? center(c));
        holder.position.copy(axis).sub(pivot);
        orient(holder, c.rotation);
        bone.add(holder);
        const box = mappedBox(c, geo, c.mirror ?? b.mirror ?? false, c.inflate ?? b.inflate ?? 0);
        const mesh = new T.Mesh(box, material);
        mesh.position.copy(point(center(c))).sub(axis);
        mesh.userData.selection = { bone: i, cube: j };
        holder.add(mesh);
        meshes.push(mesh);
        const highlight = get().guides ? get().guides?.bones : !get().animation?.playing;
        if (highlight && i === s.bone && (s.cube === undefined || s.cube === j)) {
          const line = new T.LineSegments(new T.EdgesGeometry(box), outline);
          line.renderOrder = 2;
          mesh.add(line);
          if (mode !== "view" && s.cube === j) control.attach(holder);
        }
      });
    });
    if (mode !== "view") control.setMode(mode);
    render();
  }
  return {
    update,
    updateGuides,
    pose,
    fit,
    dispose() {
      image = undefined;
      observer.disconnect();
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointerup", release);
      clear();
      clearGuides();
      control.dispose();
      orbit.dispose();
      tex.dispose();
      material.dispose();
      outline.dispose();
      grid.dispose();
      renderer.dispose();
    },
  };
}

export function ModelViewport(props: Props) {
  const latest = useRef(props);
  latest.current = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>("view");
  useEffect(() => {
    if (!canvas.current!.getContext("webgl2", { antialias: true, alpha: true })) {
      setFailed(true);
      return;
    }
    scene.current = createScene(canvas.current!, () => latest.current);
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => {
    scene.current?.update(props.animation?.playing ? "view" : mode);
  }, [props.model, props.selection, mode, props.animation?.playing, props.guides?.bones]);
  useEffect(() => {
    scene.current?.pose();
  }, [props.model, props.selection, mode, props.animation?.pose, props.animation?.playing, props.guides?.bones]);
  useEffect(() => {
    if (props.guides) scene.current?.updateGuides(props.guides);
  }, [props.guides]);
  useEffect(() => {
    scene.current?.fit();
  }, [props.reset, props.guides?.player, props.guides?.range, props.guides?.scale]);
  return (
    <div className="relative flex min-h-80 flex-col overflow-hidden rounded-xl border border-ink/10 bg-zinc-950">
      <div className="flex flex-wrap gap-1 p-1">
        {!props.guides && (["view", "translate", "rotate"] as const).map((m, i) => (
          <button
            type="button"
            key={m}
            className="action px-2 text-xs"
            aria-pressed={mode === m}
            disabled={props.animation?.playing}
            onClick={() => setMode(m)}
          >
            {["查看", "移动", "旋转"][i]}
          </button>
        ))}
        <button
          type="button"
          className="action ml-auto px-2 text-xs"
          onClick={() => scene.current?.fit(true)}
        >
          正面
        </button>
        <button type="button" className="action px-2 text-xs" onClick={() => scene.current?.fit()}>
          居中
        </button>
      </div>
      <div className="relative flex-1">
        <canvas
          aria-label="实体模型三维预览"
          className="absolute inset-0 size-full touch-none"
          ref={canvas}
        />
        {failed && (
          <p className="absolute inset-4 text-sm text-amber-300">
            浏览器未开启 WebGL 2，暂时无法预览。仍可在列表中选中部位并编辑参数。
          </p>
        )}
      </div>
      <p className="px-3 py-2 text-xs text-zinc-400">
        {props.guides ? "点击部位查看骨骼名称，滚轮缩放。" : props.animation
          ? props.animation.playing
            ? "正在预览当前动作，暂停后可编辑。"
            : mode === "view"
              ? "点模型选骨骼，滚轮缩放。"
              : "拖动操作轴，松开后自动记录关键帧。"
          : mode === "view"
            ? "点击模型选方块，滚轮缩放。"
            : mode === "translate"
              ? "拖动彩色箭头移动，按半格吸附。"
              : "拖动圆环旋转，每次吸附 5°。"}{" "}
        拖动空白处转动视角。
      </p>
    </div>
  );
}
