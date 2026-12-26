// Chi guida il caddy e lo zaino nel cesto: due masse trascinate dalle variazioni di velocità del mezzo.
// Contano solo gli scarti fra un fotogramma e l'altro, quindi curve, derapate, frenate e urti si sentono da soli.

/** Quanti radianti di volante per ogni radiante delle ruote davanti. */
const RATIO = 2.7;
/** Gioco dello zaino nel cesto, da solo e in due, e in lunghezza; con un passeggero ognuno ha la sua metà. */
const ROOM = 0.17, HALF = 0.045, BERTH = 0.19, SLACK = 0.025;
/** Quanto il busto è già piegato in avanti, e quanto risente delle spinte: sul tetto non c'è schienale. */
const BOW = [0.1, 0.03, 0.5], FEEL = [1, 1.3, 1.15];
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Molla smorzata con fine corsa: `x` torna a `to`. */
class Spring {
  x = 0; v = 0;
  constructor(private w: number, private z: number, private min: number, private max: number, private bounce = 0) {}
  step(h: number, to = 0): void {
    this.v += ((to - this.x) * this.w * this.w - this.v * 2 * this.z * this.w) * h; this.x += this.v * h;
    const at = clamp(this.x, this.min, this.max);
    if (at !== this.x) { this.x = at; if (this.v * at >= 0 || at === 0) this.v *= -this.bounce; }
  }
  still(to = 0): void { this.x = to; this.v = 0; }
}

export class Rider {
  /** Angolo del volante: positivo verso destra. */
  wheel = 0;
  /** Busto: verso destra, in avanti, torsione e sobbalzo sul sedile. */
  private side = new Spring(8.5, 0.36, -0.4, 0.4); private bow = new Spring(9, 0.42, -0.13, 0.42); private hop = new Spring(17, 0.3, -0.008, 0.045, 0.2);
  /** La testa resta un attimo indietro e poi cerca l'uscita della curva. */
  private nape = new Spring(13, 0.5, -0.3, 0.3); private nod = new Spring(13, 0.5, -0.25, 0.3); look = 0;
  /** Zaino: scivola, si inclina sullo spigolo e salta sui dossi. */
  private slide = { x: 0, v: 0 }; private tip = new Spring(10, 0.28, -0.3, 0.3, 0.15); private rock = new Spring(12, 0.35, -0.1, 0.1, 0.2); private jump = new Spring(13, 0.3, 0, 0.09, 0.35); private back = new Spring(9, 0.6, -SLACK, SLACK);
  private vy = 0; private t = 0; private berth = 0;
  /** Sul tetto: le anche scivolano sulla vernice, di lato e in lunghezza; `scare` = quanto sta per cadere, 0..1. */
  private skate = new Spring(4.4, 0.3, -0.23, 0.23, 0.3); private skid = new Spring(4.8, 0.34, -0.2, 0.24, 0.3); private scare = 0; private next = 3;
  constructor(private seat: number) {
    this.t = seat * 2.3;
    // accanto si sballotta di più di chi ha il volante in mano; sul tetto l'equilibrio è molle e il fine corsa è l'orlo
    if (seat === 1) { this.side = new Spring(7.4, 0.3, -0.5, 0.5, 0.1); this.bow = new Spring(8, 0.36, -0.13, 0.5); }
    if (seat === 2) { this.side = new Spring(4.6, 0.17, -0.92, 0.92, 0.25); this.bow = new Spring(5, 0.24, -0.62, 0.6, 0.2); }
  }
  /** Spostamento delle anche dal posto a sedere. */
  get slip(): { x: number; z: number } { return { x: this.skate.x, z: this.skid.x }; }
  /** Quanto un braccio (-1 sinistro, 1 destro) ha mollato la presa e mulina: quello dalla parte in cui si cade, tutti e due all'indietro. L'altro resta aggrappato. */
  flail(arm: number): number { return this.seat === 2 ? this.scare * clamp(0.35 + arm * this.side.x * 2.6 - this.bow.x * 0.7, 0, 1) : 0; }
  /** Colpo d'aria delle braccia, per farle girare fuori tempo. */
  get beat(): number { return this.t; }

  get roll(): number { return this.side.x; }
  get pitch(): number { return BOW[this.seat] + this.bow.x; }
  get lift(): number { return this.hop.x; }
  get twist(): number { return this.seat ? this.side.x * 0.35 : this.wheel * 0.09; }
  /** Il collo tiene la testa quasi dritta. */
  get headRoll(): number { return -this.side.x * 0.6 + this.nape.x; }
  get headPitch(): number { return -this.pitch * 0.8 + this.nod.x; }
  get pack(): { x: number; y: number; z: number; roll: number; pitch: number; yaw: number } { return { x: this.slide.x, y: this.jump.x, z: this.back.x, roll: this.tip.x, pitch: this.rock.x, yaw: (this.slide.x - this.berth) * 0.55 }; }

  still(): void { this.wheel = this.look = this.vy = 0; for (const s of [this.side, this.bow, this.hop, this.nape, this.nod, this.tip, this.rock, this.jump, this.back, this.skate, this.skid]) s.still(); this.scare = 0; this.slide.x = this.berth; this.slide.v = 0; }

  /** `right`, `ahead`: di quanto è cambiata la velocità del mezzo da un fotogramma all'altro; `drift`: velocità di traverso; `vy`: quanto sale o scende il terreno sotto. */
  step(dt: number, pair: boolean, right: number, ahead: number, speed: number, drift: number, vy: number, steer: number): void {
    right = clamp(right, -7, 7); ahead = clamp(ahead, -7, 7);
    const feel = FEEL[this.seat], up = clamp(vy - this.vy, -2, 2); this.vy = vy; this.t += dt;
    this.side.v -= right * 2.35 * feel; this.bow.v -= ahead * 2.4 * feel; this.nape.v -= right * 0.9; this.nod.v -= ahead * 1.1;
    this.slide.v -= right * 0.85; this.tip.v -= right * 1.9; this.rock.v -= ahead * 0.9; this.back.v -= ahead * 0.3;
    this.hop.v -= up * 0.55; this.jump.v -= up * 0.8;
    // le gomme che strisciano fanno tremare tutto
    const rub = Math.min(1, Math.max(0, Math.abs(drift) - 0.7) / 3) * Math.min(1, dt * 60);
    if (rub) { this.hop.v += rub * 0.09 * Math.sin(this.t * 71); this.side.v += rub * 0.14 * Math.sin(this.t * 53 + 1); this.jump.v += rub * 0.1 * Math.sin(this.t * 62 + 2); }
    if (this.seat === 2) this.teeter(dt, right, ahead, speed);
    const room = pair ? HALF : ROOM; this.berth += ((pair ? (this.seat ? BERTH : -BERTH) : 0) - this.berth) * (1 - Math.exp(-dt * 5));
    const n = Math.max(1, Math.ceil(dt * 120)), h = Math.min(dt, 0.1) / n, near = (k: number) => 1 - Math.exp(-dt * k);
    for (let i = 0; i < n; i++) {
      for (const s of [this.side, this.bow, this.hop, this.nape, this.nod, this.rock, this.jump, this.back, this.skate, this.skid]) s.step(h);
      // una cinghia lenta lo richiama verso il centro, l'attrito lo frena, le sponde lo fermano
      const p = this.slide; p.v -= (p.x - this.berth) * 15 * h; p.v *= Math.exp(-2.2 * h); p.v -= Math.sign(p.v) * Math.min(Math.abs(p.v), 1.3 * h); p.x += p.v * h;
      const off = p.x - this.berth; if (Math.abs(off) > room) { p.x = this.berth + Math.sign(off) * room; if (p.v * off > 0) { this.tip.v += p.v * 1.6; p.v *= -0.28; } }
      this.tip.step(h);
    }
    this.wheel += (clamp(steer * RATIO, -1.7, 1.7) - this.wheel) * near(16);
    const way = speed > 1.5 ? Math.atan2(drift, speed) * 0.7 : 0;
    this.look += (clamp((steer * 0.75 + way) * (this.seat ? 0.7 : 1), -0.75, 0.75) - this.look) * near(6);
  }
  /** Sul tetto sembra sempre sul punto di cadere: ondeggia da solo, ogni tanto perde l'equilibrio, arriva all'orlo e si riprende. Le molle non lo lasciano mai andare oltre. */
  private teeter(dt: number, right: number, ahead: number, speed: number): void {
    const go = Math.min(1, Math.abs(speed) / 5), t = this.t, h = Math.min(dt, 0.1);
    this.skate.v -= right * 0.5; this.skid.v -= ahead * 0.5;
    this.side.v += (0.12 + go) * (4.2 * Math.sin(t * 1.9) + 3 * Math.sin(t * 3.17 + 1)) * h;
    this.bow.v += (0.1 + go) * (2.4 * Math.sin(t * 1.37 + 2) + 2.2 * Math.sin(t * 2.9)) * h;
    this.skate.v += go * 0.9 * Math.sin(t * 1.3 + 0.6) * h;
    if ((this.next -= dt * go) < 0) {
      // verso dove già pende, così il colpo si somma e non si annulla
      const to = this.side.x < 0 ? -1 : 1; this.next = 3.5 + 4 * Math.random();
      this.side.v += to * (2.6 + 1.2 * Math.random()); this.skate.v += to * 0.75; this.bow.v -= 1.6 * Math.random();
    }
    const off = Math.max((Math.abs(this.side.x) - 0.16) / 0.34, (-this.bow.x - 0.1) / 0.25, (Math.hypot(this.skate.x, this.skid.x) - 0.12) / 0.14);
    this.scare += (clamp(off, 0, 1) - this.scare) * (1 - Math.exp(-dt * 9));
  }
}
