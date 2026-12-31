import { Thumbs } from "../../src/touch.ts";
import type { Movement } from "../../src/preview/data.ts";

export function controls(canvas: HTMLCanvasElement, send: (move: Movement) => void, shortcut: (key: string) => void) {
  const keys = new Set<string>(), touch = new Thumbs();
  let drag = -1, dx = 0, dy = 0, active = false, last = 0, moving = false, loop = 0;
  const key = (...codes: string[]) => codes.some(c => keys.has(c)) ? 1 : 0;
  const axis = (n = 0) => Math.abs(n) < 0.15 ? 0 : n;
  const clear = () => {
    keys.clear();
    touch.reset();
    drag = -1;
    dx = dy = 0;
    if (moving) send({ forward: 0, right: 0, dx: 0, dy: 0, run: false });
    moving = false;
  };
  const tick = (now: number) => {
    if (!active) return;
    const dt = Math.min(60, now - last);
    last = now;
    const pad = navigator.getGamepads?.().find(g => g?.connected);
    const forward = key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown") + touch.y - axis(pad?.axes[1]);
    const right = key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft") + touch.x + axis(pad?.axes[0]);
    dx += touch.dx * 0.004 + axis(pad?.axes[2]) * dt * 0.0023;
    dy += touch.dy * 0.004 + axis(pad?.axes[3]) * dt * 0.0023;
    const run = !!key("ShiftLeft", "ShiftRight") || !!pad?.buttons[10]?.pressed || Math.hypot(touch.x, touch.y) > 0.94;
    const changed = !!(forward || right || dx || dy);
    if (changed || moving) send({ forward, right, dx, dy, run });
    moving = changed;
    dx = dy = touch.dx = touch.dy = 0;
    loop = requestAnimationFrame(tick);
  };
  canvas.addEventListener("pointerdown", e => {
    if (!active) return;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === "touch") touch.down(e);
    else drag = e.pointerId;
  });
  canvas.addEventListener("pointermove", e => {
    if (!active) return;
    if (e.pointerType === "touch") touch.move(e);
    else if (e.pointerId === drag) { dx += e.movementX * 0.004; dy += e.movementY * 0.004; }
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    canvas.addEventListener(event, e => {
      if (drag === e.pointerId) drag = -1;
      touch.up(e);
    });
  }
  addEventListener("blur", clear);
  addEventListener("keydown", e => {
    if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code.startsWith("Arrow")) e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) shortcut(e.code);
  });
  addEventListener("keyup", e => keys.delete(e.code));
  return (enable: boolean) => {
    if (active === enable) return;
    active = enable;
    if (active) loop = requestAnimationFrame(tick);
    else { cancelAnimationFrame(loop); clear(); }
  };
}
