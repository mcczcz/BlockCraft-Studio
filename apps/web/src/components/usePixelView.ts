import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { Point } from "./pixelDrawing.js";

const center = { x: 0, y: 0, zoom: 1 };
type View = typeof center;
type Pan = Point & { id: number; start: Point };

export function usePixelView(
  width: number,
  height: number,
  hand: boolean,
  stroke: RefObject<unknown>,
  clearPosition: () => void,
) {
  const viewport = useRef<HTMLDivElement>(null);
  const pan = useRef<Pan | null>(null);
  const [space, setSpace] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [box, setBox] = useState({ width: 1, height: 1 });
  const [view, setView] = useState(center);
  const fit = Math.max(0.01, Math.min((box.width - 32) / width, (box.height - 32) / height));
  const boardWidth = width * fit,
    boardHeight = height * fit;
  const grabbing = hand || space || dragging;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setBox(entry.contentRect);
    });
    observer.observe(viewport.current!);
    function down(e: KeyboardEvent) {
      if (
        e.code !== "Space" ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,select,textarea,[contenteditable=true]"))
      )
        return;
      if (e.target instanceof HTMLButtonElement && !viewport.current?.matches(":hover")) return;
      e.preventDefault();
      if (!stroke.current) setSpace(true);
    }
    function up(e: KeyboardEvent) {
      if (e.code === "Space") setSpace(false);
    }
    function blur() {
      setSpace(false);
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [stroke]);

  function constrain(next: View) {
    const limitX = Math.max(0, (boardWidth * next.zoom - box.width + 32) / 2);
    const limitY = Math.max(0, (boardHeight * next.zoom - box.height + 32) / 2);
    return {
      zoom: next.zoom,
      x: Math.max(-limitX, Math.min(limitX, next.x)),
      y: Math.max(-limitY, Math.min(limitY, next.y)),
    };
  }
  const current = constrain(view);
  function zoomTo(value: number, anchor = { x: 0, y: 0 }) {
    if (stroke.current || pan.current) return;
    const zoom = Math.max(0.5, Math.min(8, value));
    const ratio = zoom / current.zoom;
    setView(
      constrain({
        zoom,
        x: anchor.x + (current.x - anchor.x) * ratio,
        y: anchor.y + (current.y - anchor.y) * ratio,
      }),
    );
    clearPosition();
  }
  useEffect(() => {
    const node = viewport.current!;
    function wheel(e: WheelEvent) {
      if (!e.deltaY) return;
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      zoomTo(current.zoom - Math.sign(e.deltaY) * 0.25, {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      });
    }
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  });

  function end(e: PointerEvent) {
    if (pan.current?.id !== e.pointerId) return;
    pan.current = null;
    setDragging(false);
  }
  const handlers = {
    onPointerDownCapture(e: PointerEvent<HTMLDivElement>) {
      if (!e.isPrimary || stroke.current || !(grabbing || e.button === 1)) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      pan.current = {
        id: e.pointerId,
        start: { x: e.clientX, y: e.clientY },
        x: current.x,
        y: current.y,
      };
      clearPosition();
      setDragging(true);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const p = pan.current;
      if (!p || p.id !== e.pointerId) return;
      setView(
        constrain({
          zoom: current.zoom,
          x: p.x + e.clientX - p.start.x,
          y: p.y + e.clientY - p.start.y,
        }),
      );
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  };
  return {
    viewport,
    handlers,
    grabbing,
    dragging,
    zoomTo,
    zoom: current.zoom,
    reset: () => {
      setView(center);
      clearPosition();
    },
    scale: current.zoom * fit,
    style: {
      width: boardWidth * current.zoom,
      height: boardHeight * current.zoom,
      left: (box.width - boardWidth * current.zoom) / 2 + current.x,
      top: (box.height - boardHeight * current.zoom) / 2 + current.y,
    },
  };
}
