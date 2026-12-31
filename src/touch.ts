// Fingers instead of a mouse and keys: one on the left half of the picture is a stick, one on the right half looks round.
export class Thumbs {
  /** The stick, -1 to 1 each way: to the right, and ahead. */ x = 0; y = 0; /** Pixels that the other finger has moved since they were last taken. */ dx = 0; dy = 0;
  private stick = -1; private look = -1; private readonly from = [0, 0]; private readonly last = [0, 0]; private readonly mark = document.querySelector<HTMLElement>("#stick");
  down(e: PointerEvent) {
    if (e.clientX < innerWidth * 0.42 && this.stick < 0) { this.stick = e.pointerId; this.from[0] = e.clientX; this.from[1] = e.clientY; this.show(true); }
    else if (this.look < 0) { this.look = e.pointerId; this.last[0] = e.clientX; this.last[1] = e.clientY; }
  }
  move(e: PointerEvent) {
    if (e.pointerId === this.stick) { const x = (e.clientX - this.from[0]) / 56, y = (this.from[1] - e.clientY) / 56, n = Math.max(1, Math.sqrt(x * x + y * y)); this.x = x / n; this.y = y / n; this.show(true); }
    if (e.pointerId === this.look) { this.dx += e.clientX - this.last[0]; this.dy += e.clientY - this.last[1]; this.last[0] = e.clientX; this.last[1] = e.clientY; }
  }
  up(e: PointerEvent) { if (e.pointerId === this.stick) { this.stick = -1; this.x = this.y = 0; this.show(false); } if (e.pointerId === this.look) this.look = -1; }
  reset() { this.stick = this.look = -1; this.x = this.y = this.dx = this.dy = 0; this.show(false); }
  private show(on: boolean) { const m = this.mark; if (!m) return; m.style.display = on ? "block" : "none"; m.style.transform = `translate(${this.from[0]}px, ${this.from[1]}px)`; (m.firstElementChild as HTMLElement | null)?.style.setProperty("transform", `translate(${this.x * 40}px, ${-this.y * 40}px)`); }
}
