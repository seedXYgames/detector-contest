// Risoluzione dinamica: si disegna alla densità vera dello schermo (fino a 1,5×) e si scende da soli quando il computer
// non tiene i 60 fotogrammi. Quando torna fluido si riprova a salire: uno scatto passeggero non deve lasciare l'immagine sgranata. Se scendere non serve (il limite è altrove: processore, risparmio energetico) si torna indietro.
const LEVELS = [1.5, 1.25, 1, 0.85];
const SLOW = 1 / 52, SMOOTH = 1 / 57, WINDOW = 90;

export class Sharpness {
  /** Tetto della densità: più basso con la qualità bassa. */
  cap = 1.5;
  private level = 0; private sum = 0; private n = 0; private bad = 0;
  private before = 0; private from = 0; private locked = false;
  /** Finestre fluide di fila, e quante ne servono per riprovare a salire: ogni tentativo andato male le triplica. */
  private good = 0; private wait = 8; private climbed = false;
  /** Pixel disegnati per pixel CSS. */
  get ratio(): number { return Math.min(this.cap, LEVELS[this.level], Math.max(1, globalThis.devicePixelRatio || 1)); }
  /** Si riparte dalla nitidezza piena: dopo un cambio di qualità il conto è da rifare. */
  reset(): void { this.level = this.sum = this.n = this.bad = this.before = this.good = 0; this.wait = 8; this.locked = this.climbed = false; }
  /** Un fotogramma in più: restituisce true quando la risoluzione è cambiata. */
  frame(dt: number): boolean {
    if (dt >= 0.1 || this.locked) return false; // scheda in secondo piano o caricamento: non conta
    this.sum += dt;
    if (++this.n < WINDOW) return false;
    const avg = this.sum / this.n;
    this.sum = this.n = 0;
    if (this.before && avg > SLOW && avg > this.before * 0.94) { // meno pixel, stesso tempo: non era colpa loro
      this.level = this.from; this.before = 0; this.locked = true;
      return true;
    }
    this.before = 0;
    this.bad = avg > SLOW ? this.bad + 1 : 0;
    this.good = avg < SMOOTH ? this.good + 1 : 0;
    const was = this.ratio;
    if (this.good >= this.wait) {
      this.good = 0;
      while (this.level > 0 && this.ratio <= was) this.level--;
      return (this.climbed = this.ratio > was);
    }
    if (this.bad < 2) return false;
    this.bad = 0;
    if (this.climbed) { this.wait = Math.min(this.wait * 3, 2000); this.climbed = false; }
    this.from = this.level;
    while (this.level < LEVELS.length - 1 && this.ratio >= was) this.level++;
    if (this.ratio < was) { this.before = avg; return true; }
    return false;
  }
}
