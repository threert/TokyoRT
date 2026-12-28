// Keeps a browser at the display's pace: when frames take too long the scene is drawn with fewer pixels, and in less detail;
// when there is time to spare it goes back. A step is seen for a moment, so it is taken seldom, and one that did not hold is not tried again soon.
export type Step = { /** Of the window's pixels, along each edge. */ share: number; /** Pixels by which a mesh may be off. */ pixels: number };
export class Pace {
  /** The one in use, 0 the finest. */ at: number; private readonly steps: Step[]; private readonly set: (s: Step) => void; private readonly times: number[] = []; private rest = 0; private barred = -1; private bar = 0;
  /** What the display shows a second, as far as is known. */ private period = 1000 / 60;
  constructor(steps: Step[], start: number, set: (s: Step) => void) { this.steps = steps; this.set = set; this.at = start; set(steps[start]); }
  get step() { return this.steps[this.at]; }
  /** `took`: milliseconds from the frame before to this one. */
  frame(took: number) {
    if (took > 250) return; this.times.push(took); this.rest -= took; this.bar -= took; if (this.times.length < 45) return;
    const sorted = [...this.times].sort((a, b) => a - b), mid = sorted[sorted.length >> 1]; this.times.length = 0; this.period = Math.max(4, Math.min(this.period, sorted[4])); if (this.rest > 0) return;
    // A display of 120 Hz need not be kept up with: sixty frames a second are what is wanted.
    const slow = mid > 19.5, fast = mid < Math.max(this.period, 16.7) * 1.04 && sorted[Math.floor(sorted.length * 0.9)] < 19.5;
    if (slow && this.at < this.steps.length - 1) { this.barred = this.at; this.bar = 45000; this.go(this.at + (mid > 30 ? 2 : 1), 1200); }
    else if (fast && this.at > 0 && (this.at - 1 !== this.barred || this.bar < 0)) this.go(this.at - 1, 5000);
  }
  private go(to: number, rest: number) { this.at = Math.max(0, Math.min(this.steps.length - 1, to)); this.rest = rest; this.set(this.steps[this.at]); }
}
