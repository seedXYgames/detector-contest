// Costruttore minimo di elementi: i testi passano sempre da textContent.
type Child = Node | string | number | null | undefined | false;
type Props = { class?: string; html?: string; on?: Record<string, (e: any) => void>; style?: string; [attr: string]: unknown };

/** `html` è riservato agli SVG disegnati nel codice. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, p: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = String(v);
    else if (k === 'html') e.innerHTML = String(v);
    else if (k === 'on') for (const [ev, f] of Object.entries(v as Record<string, (e: Event) => void>)) e.addEventListener(ev, f);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) e.append(typeof c === 'number' ? String(c) : c);
  return e;
}
export const icon = (html: string, cls = ''): HTMLSpanElement => el('span', { class: `i ${cls}`, html });
export const button = (label: Child, fn: () => void, p: Props = {}): HTMLButtonElement => el('button', { type: 'button', ...p, on: { click: fn } }, label);
/** Pulsante per le scelte che non si annullano: chiede un secondo tocco. */
export function sureButton(label: string, ask: string, fn: () => void, p: Props = {}): HTMLButtonElement {
  let sure = false;
  const b = button(label, () => { if (sure) return fn(); sure = true; b.textContent = ask; b.classList.add('primary'); }, p);
  return b;
}
