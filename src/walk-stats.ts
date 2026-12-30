type Detail = { home:boolean; waiting:number; unlit:number; missing:number; uncached:number; settling:number };
type Delay = { from:number; to:number; frames:number; waiting:number; unlit:number; missing:number; home:boolean; uncached:number; settling:number };

/** Counts can overlap. A distant acceleration structure in the build
 * queue and an absent near mesh have very different consequences. */
export class DetailFrames {
  readonly counts = { total:0, waiting:0, unlit:0, missing:0, away:0, uncached:0, settling:0 };
  readonly events: Delay[] = [];
  private active?: Delay;
  sample(metres:number,s:Detail) {
    const n=this.counts;
    if(s.uncached)n.uncached++;
    if(s.settling)n.settling++;
    if(s.home && !s.waiting && !s.unlit && !s.missing){this.active=undefined;return;}
    n.total++;
    if(s.waiting)n.waiting++;
    if(s.unlit)n.unlit++;
    if(s.missing)n.missing++;
    if(!s.home)n.away++;
    const at=Math.round(metres*100)/100;
    if(!this.active){
      if(this.events.length>=24)return;
      this.active={from:at,to:at,frames:0,waiting:0,unlit:0,missing:0,home:true,uncached:0,settling:0};
      this.events.push(this.active);
    }
    const e=this.active;
    e.frames++; e.to=at; e.home=e.home&&s.home;
    e.waiting=Math.max(e.waiting,s.waiting); e.unlit=Math.max(e.unlit,s.unlit);
    e.missing=Math.max(e.missing,s.missing); e.uncached=Math.max(e.uncached,s.uncached);
    e.settling=Math.max(e.settling,s.settling);
  }
}

// Integrate the interval for which a frame was on screen. A slow frame with
// missing detail counts for its full duration. A capture uses its film clock.
export class WalkStats {
  private total = 0;
  private good = 0;
  private loss = 0;
  private gap = 0;
  private worst = 0;
  private run = 0;
  private best = 0;
  private breaks = 0;
  sample(ms: number, ready: boolean) {
    if (!(ms > 0)) return;
    this.total += ms;
    if (ready) {
      this.good += ms;
      this.run += ms;
      this.best = Math.max(this.best, this.run);
      this.gap = 0;
    } else {
      if (!this.gap) this.breaks++;
      this.loss += ms;
      this.gap += ms;
      this.worst = Math.max(this.worst, this.gap);
      this.run = 0;
    }
  }
  report(speed: number) {
    const round = (v: number) => Math.round(v * 100) / 100;
    return {
      readyPercent: this.total ? round(100 * this.good / this.total) : null,
      readyMetres: round(this.good * speed / 1000),
      longestMetres: round(this.best * speed / 1000),
      breaks: this.breaks, unavailableMs: round(this.loss), longestBreakMs: round(this.worst),
    };
  }
}
