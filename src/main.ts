// Ciclo di gioco: comandi, telecamera, strumenti e collegamento fra scena, interfaccia e server.
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { ICONS } from './client/art';
import { Sound } from './client/audio';
import { button, el } from './client/dom';
import { Environment } from './client/environment';
import { Figure } from './client/figure';
import { Geo } from './client/geo';
import { Ground } from './client/ground';
import { Hud, type Prompt } from './client/hud';
import { detectLang, errorText, getLang, name, setLang, t } from './client/i18n';
import { Net, type Reply } from './client/net';
import { panelOf, Panels, type Host, type Settings } from './client/panels';
import { Village } from './client/village';
import { DEFAULT_OUTFIT, findType, HAIRS, isCelebrated, SKINS, type Body, type Lang, type Outfit } from './shared/catalog';
import { gameHour } from './shared/clock';
import type { HoleView, PlayerView, Profile, SeenItem, ServerMessage, Tool } from './shared/protocol';
import { clamp } from './shared/rng';
import type { Weather } from './shared/signal';
import { COLLIDERS, collide, generateWorld, heightAt, inVillage, PLACE_REACH, PLACES, SPAWN, TreeIndex, type PlaceId, type World } from './shared/world';
import './client/style.css';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui-root') as HTMLDivElement;
const SETTINGS = 'dc.settings.v1';
const saved = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS) ?? '{}'); } catch { return {}; } })() as Partial<Settings & { lang: Lang }>;
const settings: Settings = { volume: saved.volume ?? 0.7, quality: saved.quality ?? 'high', softFlash: saved.softFlash ?? matchMedia('(prefers-reduced-motion: reduce)').matches, sensitivity: saved.sensitivity ?? 1 };
setLang(saved.lang ?? detectLang(navigator.language));

// ---------------------------------------------------------------- scena

const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
const scene = new Scene(engine);
scene.skipPointerMovePicking = true;
const camera = new TargetCamera('cam', new Vector3(6, 5, -14), scene);
camera.minZ = 0.06; camera.maxZ = 900; camera.fov = 0.95; camera.rotation.set(0.2, -0.3, 0); camera.inputs?.clear();
const env = new Environment(scene);
const village = new Village(scene);
for (const m of village.meshes) env.cast(m);
const figureMat = new StandardMaterial('figure', scene);
figureMat.specularColor.set(0.06, 0.06, 0.05); figureMat.maxSimultaneousLights = 8;
const sound = new Sound();

let world: World = generateWorld(1);
let trees = new TreeIndex(world);
let ground: Ground | null = null;
let month = '', profile: Profile | null = null, clockSkew = 0, weather: Weather = 'sun';
let playing = false;

const me = { x: SPAWN.x, z: SPAWN.z, yaw: 0, body: 0, pitch: 0.42, speed: 0, vx: 0, vz: 0, tool: 'detector' as Tool };
const figure = new Figure(scene, figureMat, (m) => env.cast(m));
figure.dress({ skin: 0, build: 1, hair: 0 }, DEFAULT_OUTFIT, 'grillo');
interface Other { f: Figure; label: HTMLElement; view: PlayerView; x: number; z: number; yaw: number; speed: number; coil: Vector3 | null }
const others = new Map<number, Other>();
/** piastra: scarto dal giocatore, in coordinate mondo */
const coil = { x: SPAWN.x, z: SPAWN.z + 1, dir: 0, phase: 0, sent: [] as [number, number, number][], lastX: 0, lastZ: 0, last: 0 };
const aim = new Vector3();
let onClod = false;
let holding = false, selfView = false, tryOutfit: Outfit | null = null, pinValue = 0, orbit = 0, warned = false;
const keys = new Set<string>();

// zolle, reperti esposti, segni e fasci di luce
const clods = new Map<number, Mesh[]>();
const markers: Mesh[] = [];
const beams: { m: Mesh; mat: StandardMaterial; t: number }[] = [];

function showHole(h: HoleView): void {
  ground!.set(h);
  for (const m of clods.get(h.id) ?? []) m.dispose();
  clods.delete(h.id);
  if (h.open) {
    const list: Mesh[] = [], g = new Geo(h.id), vol = Math.min(1, 0.45 + h.scoops.reduce((a, s) => a + s.r * s.r * s.d, 0) * 45), y = heightAt(world, h.clod.x, h.clod.z);
    g.jit = 0.12;
    g.sphere(0, 0.02, 0, 0.25 * vol, 0.15 * vol, 0.23 * vol, 0x5a3a26, 9, 6);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.14 + (i % 4) * 0.045; g.sphere(Math.cos(a) * r * vol, 0.03 + (i % 3) * 0.02, Math.sin(a) * r * vol, 0.06, 0.05, 0.055, i % 2 ? 0x6b4730 : 0x49301f, 5, 4); }
    const m = g.build('clod', scene, figureMat); m.position.set(h.clod.x, y, h.clod.z); m.receiveShadows = true; env.cast(m); list.push(m);
    h.seen.forEach((s, i) => {
      const k = new Geo(5); k.sphere(0, 0, 0, 0.036, 0.022, 0.032, 0xd9b45a, 6, 4); k.box(0.02, 0.012, 0.01, 0.03, 0.012, 0.02, 0x6b4730);
      const p = k.build('seen', scene, figureMat), q = seenPos(h, s, i); p.position.copyFrom(q); list.push(p);
    });
    clods.set(h.id, list);
  }
  env.refreshGrass();
}
function seenPos(h: HoleView, s: SeenItem, i: number): Vector3 {
  if (s.depth === null) { const a = i * 1.9 + 0.6; return new Vector3(h.clod.x + Math.cos(a) * 0.1, heightAt(world, h.clod.x, h.clod.z) + 0.15, h.clod.z + Math.sin(a) * 0.1); }
  const a = Math.atan2(h.z - s.z, h.x - s.x);
  return new Vector3(s.x + Math.cos(a) * 0.05, heightAt(world, s.x, s.z) - s.depth, s.z + Math.sin(a) * 0.05);
}
function plantMarker(x: number, z: number): void {
  const g = new Geo(1); g.beam([0, -0.1, 0], [0, 0.42, 0], 0.014, 0xf0e2c4); g.tri([0, 0.42, 0], [0, 0.29, 0], [0.15, 0.355, 0], 0xe0642c, [0, 0, 1]); g.tri([0, 0.42, 0], [0, 0.29, 0], [0.15, 0.355, 0], 0xe0642c, [0, 0, -1]);
  const m = g.build('marker', scene, figureMat); m.position.set(x, heightAt(world, x, z), z);
  markers.push(m);
  if (markers.length > 3) markers.shift()!.dispose();
  hud.toast(t('marked'));
}
function launchBeam(x: number, z: number, unique: boolean): void {
  const g = new Geo(1); g.jit = 0; g.segs = 16; g.cyl(0, 60, 0, 0.35, 1.6, 120, 0xffffff, 'y', 16, false); g.cyl(0, 60, 0, 1.1, 3.6, 120, 0xffffff, 'y', 16, false);
  const mat = new StandardMaterial('beam', scene);
  mat.disableLighting = true; mat.emissiveColor.set(1, unique ? 0.72 : 0.86, unique ? 0.35 : 0.62); mat.alpha = 0; mat.backFaceCulling = false; mat.fogEnabled = false; mat.disableDepthWrite = true;
  const m = g.build('beam', scene, mat); m.position.set(x, heightAt(world, x, z), z); m.useVertexColors = false; m.applyFog = false;
  beams.push({ m, mat, t: 0 });
}

// ---------------------------------------------------------------- interfaccia

const hud = new Hud((text) => { hud.openChat(false); if (text?.trim()) void act('chat', { text }); lock(); });
const host: Host = {
  net: undefined as unknown as Net, sound, settings,
  profile: () => profile!, month: () => month, world: () => world, weather: () => weather, players: () => [...others.values()].map((o) => o.view), me: () => ({ x: me.x, z: me.z, yaw: me.yaw }),
  at: (p) => Math.hypot(PLACES[p].x - me.x, PLACES[p].z - me.z) <= PLACE_REACH,
  act,
  tryOn: (o) => { tryOutfit = o; dressMe(); },
  showSelf: (on) => { selfView = on; orbit = 0; },
  toast: (x) => hud.toast(x),
  saveSettings: () => { localStorage.setItem(SETTINGS, JSON.stringify({ ...settings, lang: getLang() })); sound.setVolume(settings.volume); if (appliedQuality !== settings.quality) applyQuality(); },
  setLanguage: (l) => { setLang(l); village.relabel(); hud.setTool(me.tool); host.saveSettings(); },
  openChat: () => openChat(),
};
const panels = new Panels(host, () => lock());
const gate = el('div', { class: 'gate' });
const labels = el('div', { class: 'labels' });
ui.append(labels, hud.root, panels.root, gate);

let appliedQuality = '';
function applyQuality(): void { appliedQuality = settings.quality; env.setQuality(settings.quality); engine.setHardwareScalingLevel(settings.quality === 'high' ? 1 / Math.min(devicePixelRatio, 1.5) : 1.25); }
applyQuality();

async function act(op: string, args: Record<string, unknown> = {}): Promise<Reply> {
  const r = await net.request(op, args);
  if (!r.ok && r.err !== 'slow') hud.toast(errorText(r.err));
  return r;
}
function dressMe(): void { if (profile) figure.dress(profile.body, tryOutfit ?? profile.outfit, profile.equipped.detector); }

/** Schermata iniziale: nome e aspetto la prima volta, poi solo «Entra». */
function showGate(kind: 'wait' | 'name' | 'ready', note = ''): void {
  gate.hidden = false;
  const logo = el('div', { class: 'logo' }, 'DETECTOR', el('br'), 'CONTEST');
  const studio = el('a', { class: 'studio', href: 'https://seedxygames.github.io/', target: '_blank', rel: 'noopener' }, el('img', { src: './seedxy.svg', alt: 'SeedXY Games' }));
  let form: Node = el('p', { class: 'note' }, note || t('loading'));
  if (kind === 'name') {
    const body: Body = { skin: 0, build: 1, hair: 0 };
    const input = el('input', { name: 'name', maxlength: 16, minlength: 2, required: true, autocomplete: 'nickname', 'aria-label': t('yourName'), placeholder: t('yourName') });
    const row = (label: string, n: number, k: keyof Body, color?: readonly string[]) => {
      const g = el('div', { class: 'colors', role: 'group', 'aria-label': label });
      const draw = () => g.replaceChildren(...Array.from({ length: n }, (_, i) => button(color ? '' : 'SML'[i], () => { body[k] = i; draw(); figure.dress(body, DEFAULT_OUTFIT, 'grillo'); }, { style: color ? `background:${color[i]}` : '', class: color ? '' : 'txt', 'aria-label': `${label} ${i + 1}`, 'aria-pressed': body[k] === i ? 'true' : 'false' })));
      draw();
      return el('div', { class: 'slider' }, el('span', {}, label), g);
    };
    form = el('form', { class: 'form', on: { submit: (e: Event) => { e.preventDefault(); sound.start(); sound.setVolume(settings.volume); net.hello(input.value, body); } } }, input, note && el('p', { class: 'err', role: 'alert' }, note), row(t('skin'), SKINS.length, 'skin', SKINS), row(t('hair'), HAIRS.length, 'hair', HAIRS), row(t('build'), 3, 'build'), el('button', { class: 'primary big' }, t('play')));
  } else if (kind === 'ready') form = button(t('play'), start, { class: 'primary big' });
  gate.replaceChildren(el('div', { class: 'gatebox' }, logo, el('p', { class: 'tag' }, t('tagline')), form, studio));
}
function start(): void { sound.start(); sound.setVolume(settings.volume); gate.hidden = true; hud.root.hidden = false; playing = true; lock(); }
showGate('wait');

// ---------------------------------------------------------------- server

const net: Net = (host.net = new Net(receive, () => { hud.setNet(t('offline')); if (!playing) showGate('wait', t('noServer')); }));

function receive(m: ServerMessage): void {
  switch (m.t) {
    case 'needName': showGate('name', m.reason ? errorText(m.reason) === errorText('bad') ? t('nameLength') : errorText(m.reason) : ''); break;
    case 'welcome': {
      const changed = m.month !== month;
      if (changed) {
        if (month) hud.toast(t('newMonth'));
        month = m.month; world = generateWorld(m.seed); trees = new TreeIndex(world);
        ground?.dispose(); ground = new Ground(scene, world); env.load(world);
        for (const k of markers.splice(0)) k.dispose();
      }
      for (const l of clods.values()) for (const k of l) k.dispose();
      clods.clear();
      for (const id of [...ground!.holes.keys()]) ground!.remove(id);
      profile = m.profile; dressMe(); hud.setProfile(m.profile);
      clockSkew = m.sky.now - Date.now(); weather = m.sky.weather;
      me.x = m.x; me.z = m.z; coil.x = m.x; coil.z = m.z + 1; coil.lastX = coil.x; coil.lastZ = coil.z;
      for (const h of m.holes) showHole(h);
      hud.log.replaceChildren(); for (const e of m.log) hud.add(e, true);
      hud.setNet(null); hud.setTool(me.tool);
      if (!playing) { if (m.first) start(); else showGate('ready'); }
      if (!playing || m.first) hud.toast(t('hello', { n: m.profile.name }));
      break;
    }
    case 'players': syncPlayers(m.list); break;
    case 'place': me.x = m.x; me.z = m.z; break;
    case 'signal': playSignal(m.r); break;
    case 'pin': pinValue = m.v; break;
    case 'hole': showHole(m.hole); break;
    case 'holeGone': ground!.remove(m.id); for (const k of clods.get(m.id) ?? []) k.dispose(); clods.delete(m.id); break;
    case 'log': hud.add(m.entry); if (m.entry.kind === 'find' && m.entry.name !== profile?.name && !isCelebrated(m.entry.rarity)) sound.click(); break;
    case 'beam': launchBeam(m.x, m.z, m.rarity === 'unique'); hud.celebrate(m.name, m.type, m.rarity, settings.softFlash); sound.celebrate(m.rarity); break;
    case 'profile': {
      const low = m.profile.torch && m.profile.charge < 0.15;
      if (low && !warned) hud.toast(t('torchLow'));
      warned = low;
      // il consumo della torcia arriva ogni secondo: non deve ridisegnare le schermate
      const same = profile && JSON.stringify({ ...profile, charge: 0 }) === JSON.stringify({ ...m.profile, charge: 0 });
      profile = m.profile; dressMe(); hud.setProfile(m.profile);
      if (!same) panels.refresh();
      break;
    }
    case 'sky': clockSkew = m.sky.now - Date.now(); weather = m.sky.weather; break;
    case 'club': panels.refresh(); break;
    case 'bye': playing = false; document.exitPointerLock(); hud.root.hidden = true; showGate('wait', t('elsewhere')); break;
  }
}

/** Le letture arrivano a gruppi: si riproducono distanziate, così un tono breve resta breve. */
let signalTimers: number[] = [];
function playSignal(r: [number, number, number][]): void {
  const span = 50;
  signalTimers = signalTimers.slice(-24);
  r.forEach(([id, s, good], i) => signalTimers.push(window.setTimeout(() => { if (me.tool !== 'detector') return; sound.signal(id, s, good); hud.signal(id, s, good); }, (i / r.length) * span)));
}

function syncPlayers(list: PlayerView[]): void {
  const seen = new Set<number>();
  for (const v of list) {
    if (v.id === profile?.id) continue;
    seen.add(v.id);
    let o = others.get(v.id);
    if (!o) { o = { f: new Figure(scene, figureMat, (m) => env.cast(m)), label: el('div', { class: 'tagname' }), view: v, x: v.x, z: v.z, yaw: v.yaw, speed: 0, coil: null }; others.set(v.id, o); labels.append(o.label); }
    o.view = v;
    o.f.dress(v.body, v.outfit, v.detector);
    const text = v.club ? `${v.name} · ${v.club}` : v.name;
    if (o.label.textContent !== text) o.label.textContent = text;
  }
  for (const [id, o] of others) if (!seen.has(id)) { o.f.dispose(); o.label.remove(); others.delete(id); }
}

// ---------------------------------------------------------------- comandi

function lock(): void { if (playing && !panels.current && hud.chat.hidden) canvas.requestPointerLock()?.catch?.(() => { /* il giocatore cliccherà per riprendere */ }); }
const locked = () => document.pointerLockElement === canvas;
function openChat(): void { keys.clear(); document.exitPointerLock(); hud.openChat(true); }
function openPanel(id: Parameters<Panels['open']>[0]): void { keys.clear(); holding = false; document.exitPointerLock(); panels.open(id); }

canvas.addEventListener('mousedown', (e) => {
  if (!playing) return;
  sound.start();
  if (!locked()) return lock();
  if (e.button === 0) { holding = true; if (me.tool === 'digger') void dig(); }
});
addEventListener('mouseup', () => { holding = false; });
addEventListener('mousemove', (e) => {
  if (!locked()) { if (selfView && e.buttons) orbit += e.movementX * 0.01; return; }
  const k = 0.0022 * settings.sensitivity;
  if (holding && me.tool === 'detector') {
    // la piastra segue la mano; la vista resta ferma
    const c = Math.cos(me.yaw), s = Math.sin(me.yaw), dx = e.movementX * k * 0.9, dz = -e.movementY * k * 0.9;
    moveCoil(coil.x + dx * c + dz * s, coil.z - dx * s + dz * c);
  } else { me.yaw += e.movementX * k; me.pitch = clamp(me.pitch + e.movementY * k, -0.5, 1.35); }
});
addEventListener('keydown', (e) => {
  if (!playing || !hud.chat.hidden) return;
  if (e.code === 'Escape' && panels.current) { panels.close(); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (panels.current) panels.close(); else openPanel('menu'); return; }
  if (panels.current || e.repeat || e.ctrlKey || e.metaKey) return;
  keys.add(e.code);
  if (e.code === 'Digit1') setTool('detector'); if (e.code === 'Digit2') setTool('digger'); if (e.code === 'Digit3') setTool('pinpointer');
  if (e.code === 'KeyF') void act('torch', { on: !profile?.torch }).then((r) => { if (r.ok) sound.click(); });
  if (e.code === 'KeyB') void act('battery').then((r) => { if (r.ok) sound.click(); });
  if (e.code === 'KeyQ') { const p = me.tool === 'detector' ? coil : aim; plantMarker(p.x, p.z); }
  if (e.code === 'KeyE') void interact();
  if (e.code === 'KeyR') void coverHole();
  if (e.code === 'KeyG') openPanel('guide'); if (e.code === 'KeyM') openPanel('map'); if (e.code === 'KeyI') openPanel('inventory');
  if (e.code === 'Enter') { e.preventDefault(); openChat(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); holding = false; });
addEventListener('resize', () => engine.resize());

function setTool(k: Tool): void { if (me.tool === k) return; me.tool = k; sound.quiet(); pinValue = 0; hud.setTool(k); sound.click(); if (k === 'detector') { coil.x = me.x + Math.sin(me.yaw) * 1.1; coil.z = me.z + Math.cos(me.yaw) * 1.1; coil.lastX = coil.x; coil.lastZ = coil.z; } }

let digging = false;
async function dig(): Promise<void> {
  if (digging) return;
  digging = true; figure.dig(); setTimeout(() => sound.dig(), 160);
  await act('dig', { x: aim.x, z: aim.z });
  setTimeout(() => { digging = false; }, 330);
}
function nearHole(): HoleView | null {
  let best: HoleView | null = null, d = 1.9;
  for (const h of ground?.holes.values() ?? []) if (h.open) { const k = Math.min(Math.hypot(h.x - aim.x, h.z - aim.z), Math.hypot(h.clod.x - aim.x, h.clod.z - aim.z)) + Math.hypot(h.x - me.x, h.z - me.z) * 0.3; if (k < d && Math.hypot(h.x - me.x, h.z - me.z) < 2.6) { d = k; best = h; } }
  return best;
}
function nearPlace(): PlaceId | null { for (const p of Object.keys(PLACES) as PlaceId[]) if (host.at(p) && (p !== 'ledger' || Math.hypot(PLACES[p].x - me.x, PLACES[p].z - me.z) < 1.6)) return p; return null; }
async function interact(): Promise<void> {
  const p = nearPlace();
  if (p) return openPanel(panelOf(p));
  const h = nearHole();
  if (!h) return;
  if (h.seen.length) {
    const r = await act('take', { item: h.seen[0].id, month });
    if (r.ok) { figure.cheer(); const f = findType(r.data.type); if (!isCelebrated(f.rarity)) { sound.celebrate(f.rarity); if (f.rarity === 'junk') hud.toast(name(f.name)); } }
  } else { const r = await act('sift', { hole: h.id }); if (r.ok) { sound.cover(); hud.toast(t(r.data.found ? 'clodFound' : 'emptyClod')); } }
}
async function coverHole(): Promise<void> { const h = nearHole(); if (h && (await act('cover', { hole: h.id })).ok) sound.cover(); }

// ---------------------------------------------------------------- ciclo

function moveCoil(x: number, z: number): void {
  let dx = x - me.x, dz = z - me.z;
  const d = Math.hypot(dx, dz) || 1e-6, r = clamp(d, 0.45, 2);
  dx *= r / d; dz *= r / d;
  coil.x = me.x + dx; coil.z = me.z + dz;
}

function updateMe(dt: number): void {
  const free = locked() && !panels.current;
  let fx = 0, fz = 0;
  if (free) { if (keys.has('KeyW') || keys.has('ArrowUp')) fz++; if (keys.has('KeyS') || keys.has('ArrowDown')) fz--; if (keys.has('KeyD') || keys.has('ArrowRight')) fx++; if (keys.has('KeyA') || keys.has('ArrowLeft')) fx--; }
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight'), l = Math.hypot(fx, fz) || 1;
  // con il detector in mano si cammina piano: la piastra deve coprire il terreno
  const max = run ? 4.6 : holding && me.tool === 'detector' ? 0.7 : me.tool === 'detector' && !inVillage(me.x, me.z) ? 1.15 : 2.4;
  const c = Math.cos(me.yaw), s = Math.sin(me.yaw), tx = ((fx * c + fz * s) / l) * max, tz = ((-fx * s + fz * c) / l) * max, k = 1 - Math.exp(-dt * 10);
  me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k;
  const px = me.x, pz = me.z, p = collide(world, trees, me.x + me.vx * dt, me.z + me.vz * dt);
  me.x = p.x; me.z = p.z;
  me.speed = dt > 0 ? Math.hypot(me.x - px, me.z - pz) / dt : 0;
  const moving = me.speed > 0.15;
  // il corpo guarda avanti; si gira verso la direzione di marcia quando corre
  const face = run && moving ? Math.atan2(me.vx, me.vz) : me.yaw;
  me.body += Math.atan2(Math.sin(face - me.body), Math.cos(face - me.body)) * (1 - Math.exp(-dt * 9));

  if (me.tool !== 'detector') return;
  if (holding) moveCoil(coil.x + me.x - px, coil.z + me.z - pz);
  else if (moving && !run) {
    coil.phase += (dt * Math.PI * 2) / 1.5;
    const a = Math.sin(coil.phase) * 0.72, tX = me.x + Math.sin(me.yaw + a) * 1.15, tZ = me.z + Math.cos(me.yaw + a) * 1.15, q = 1 - Math.exp(-dt * 16);
    moveCoil(coil.x + (tX - coil.x) * q, coil.z + (tZ - coil.z) * q);
  } else {
    // da fermi la piastra resta dov'è, ma torna davanti se ci si gira
    const off = Math.atan2(coil.x - me.x, coil.z - me.z) - me.yaw, d = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(d) > 1.1 || run) moveCoil(me.x + Math.sin(me.yaw + clamp(d, -1, 1)) * 1.1, me.z + Math.cos(me.yaw + clamp(d, -1, 1)) * 1.1);
    else moveCoil(coil.x, coil.z);
  }
}

/** Invia il tratto percorso dalla piastra, campionato abbastanza fitto da non saltare un tono breve. */
function sendCoil(now: number): void {
  if (now - coil.last < 50) return;
  coil.last = now;
  const dx = coil.x - coil.lastX, dz = coil.z - coil.lastZ, d = Math.hypot(dx, dz);
  if (d > 0.004) coil.dir = Math.atan2(dz, dx);
  const n = clamp(Math.ceil(d / 0.018), 2, 12), p: [number, number, number][] = [];
  for (let i = 1; i <= n; i++) p.push([+(coil.lastX + (dx * i) / n).toFixed(4), +(coil.lastZ + (dz * i) / n).toFixed(4), +coil.dir.toFixed(3)]);
  coil.lastX = coil.x; coil.lastZ = coil.z;
  net.send({ t: 'coil', p });
}

const pivot = new Vector3(), want = new Vector3(), ray = new Vector3();
let dist = 3;
function updateCamera(dt: number): void {
  const y = heightAt(world, me.x, me.z);
  if (selfView) {
    // camerino: il personaggio a figura intera nella metà sinistra dello schermo
    const a = me.body + orbit;
    want.set(me.x + Math.sin(a) * 2.7, y + 1.0, me.z + Math.cos(a) * 2.7);
    camera.position.copyFrom(want);
    const right = new Vector3(Math.cos(a), 0, -Math.sin(a));
    camera.setTarget(new Vector3(me.x, y + 0.72, me.z).add(right.scale(-0.75)));
    return;
  }
  const c = Math.cos(me.yaw), s = Math.sin(me.yaw), cp = Math.cos(me.pitch), sp = Math.sin(me.pitch);
  const side = me.tool === 'detector' ? 0.5 : 0.62, goal = me.tool === 'detector' ? 2.7 : 1.55;
  dist += (goal - dist) * (1 - Math.exp(-dt * 7));
  pivot.set(me.x + c * side, y + 1.32, me.z - s * side);
  ray.set(s * cp, -sp, c * cp);
  let d = dist;
  for (let k = 0.15; k <= dist; k += 0.1) {
    const x = pivot.x - ray.x * k, z = pivot.z - ray.z * k, h = pivot.y - ray.y * k;
    const wall = COLLIDERS.some((b) => b.x1 - b.x0 + b.z1 - b.z0 > 4.5 && x > b.x0 - 0.12 && x < b.x1 + 0.12 && z > b.z0 - 0.12 && z < b.z1 + 0.12 && h < 3.4);
    const roof = x > -9 && x < 9 && z > 8 && z < 18 && h > 3 && me.z > 8;
    if (wall || roof || h < heightAt(world, x, z) + 0.12) { d = Math.max(0.15, k - 0.12); break; }
  }
  camera.position.set(pivot.x - ray.x * d, pivot.y - ray.y * d, pivot.z - ray.z * d);
  camera.rotation.set(me.pitch, me.yaw, 0);
}

/** Punto del suolo sotto il mirino, dentro la portata del braccio. */
function updateAim(): void {
  const p = camera.position, dy = -Math.sin(me.pitch), cp = Math.cos(me.pitch), dx = Math.sin(me.yaw) * cp, dz = Math.cos(me.yaw) * cp;
  let hit = false; onClod = false;
  for (let k = 0.5; k < 7; k += 0.02) {
    const x = p.x + dx * k, y = p.y + dy * k, z = p.z + dz * k;
    if (me.tool === 'pinpointer') for (const h of ground!.holes.values()) if (h.open && Math.hypot(h.clod.x - x, h.clod.z - z) < 0.24 && y < heightAt(world, x, z) + 0.16) onClod = true;
    if (onClod || y <= ground!.height(x, z)) { aim.set(x, y, z); hit = true; break; }
  }
  if (!hit) aim.set(me.x + Math.sin(me.yaw) * 1.6, 0, me.z + Math.cos(me.yaw) * 1.6);
  const ax = aim.x - me.x, az = aim.z - me.z, d = Math.hypot(ax, az), r = clamp(d, 0.4, 2.2);
  if (Math.abs(d - r) > 0.001) { aim.x = me.x + (ax / (d || 1)) * r; aim.z = me.z + (az / (d || 1)) * r; hit = false; }
  if (!hit) aim.y = ground!.height(aim.x, aim.z);
}

const ring = (() => { const g = new Geo(1); g.jit = 0; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, b = ((i + 0.6) / 20) * 6.283; g.beam([Math.cos(a), 0, Math.sin(a)], [Math.cos(b), 0, Math.sin(b)], 0.07, 0xffe9b0, 0.03); } const m = new StandardMaterial('ring', scene); m.disableLighting = true; m.emissiveColor.set(1, 0.92, 0.7); const r = g.build('ring', scene, m); r.setEnabled(false); return r; })();

let last = performance.now(), lastMove = 0, lastProbe = 0, stepAt = 0;
function frame(): void {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const serverNow = Date.now() + clockSkew, hour = gameHour(serverNow);
  if (!ground) { if (month === '') { camera.rotation.y += dt * 0.02; } env.update(dt, hour, weather, camera.position, camera.position, false, () => false); scene.render(); return; }
  if (playing) updateMe(dt);
  updateCamera(dt);
  if (!playing) { me.yaw += dt * 0.06; me.pitch = 0.12; }
  updateAim();

  const y = heightAt(world, me.x, me.z), target = selfView || !playing ? null : me.tool === 'detector' ? new Vector3(coil.x, heightAt(world, coil.x, coil.z), coil.z) : aim;
  figure.pose(dt, me.x, y + (inside(me.x, me.z) ? 0.06 : 0), me.z, me.body, me.speed, me.tool, target);
  figure.setVisible(playing && (selfView || Vector3.Distance(camera.position, pivot) > 0.7));
  const digger = profile?.equipped.digger;
  ring.setEnabled(playing && me.tool === 'digger' && !selfView);
  if (ring.isEnabled()) { ring.position.set(aim.x, ground.height(aim.x, aim.z) + 0.025, aim.z); const r = digger === 'vanga' ? 0.21 : digger === 'vanghetta' ? 0.17 : 0.13; ring.scaling.set(r, 1, r); }

  if (playing) {
    if (now - lastMove > 66) { lastMove = now; net.send({ t: 'move', x: +me.x.toFixed(3), z: +me.z.toFixed(3), yaw: +me.body.toFixed(3), tool: me.tool }); }
    if (me.tool === 'detector' && !panels.current) sendCoil(now); else if (me.tool === 'detector') sound.quiet();
    if (me.tool === 'pinpointer' && now - lastProbe > 66 && !panels.current) { lastProbe = now; net.send({ t: 'probe', x: aim.x, y: aim.y - heightAt(world, aim.x, aim.z), z: aim.z }); }
    if (me.tool === 'pinpointer' && !panels.current) hud.pin(pinValue, sound.pin(pinValue));
    if (me.speed > 0.3 && now > stepAt) { stepAt = now + 620 / Math.max(1, me.speed * 0.6); sound.step(); }
    hud.drawTrace();
    hud.setLockNote(!locked() && !panels.current && hud.chat.hidden);
    const place = nearPlace(), h = nearHole(), list: Prompt[] = [];
    if (place) list.push({ key: 'E', label: `${t('enter')}: ${t(panelOf(place) as 'tools')}` });
    else if (h) { list.push({ key: 'E', label: t(h.seen.length ? 'take' : 'sift') }); list.push({ key: 'R', label: t('cover'), icon: ICONS.cover }); }
    if (me.tool === 'digger' && !inVillage(aim.x, aim.z)) list.push({ key: getLang() === 'it' ? 'Clic' : 'Click', label: t('dig'), icon: ICONS.dig });
    hud.setPrompts(panels.current ? [] : list);
  }

  // altri giocatori: moto continuo fra un aggiornamento e l'altro
  const vp = scene.getTransformMatrix(), W = canvas.clientWidth, H = canvas.clientHeight, view = camera.viewport.toGlobal(W, H);
  for (const o of others.values()) {
    const v = o.view, k = 1 - Math.exp(-dt * 9), ox = o.x, oz = o.z;
    o.x += (v.x - o.x) * k; o.z += (v.z - o.z) * k; o.yaw += Math.atan2(Math.sin(v.yaw - o.yaw), Math.cos(v.yaw - o.yaw)) * k;
    o.speed += ((dt > 0 ? Math.hypot(o.x - ox, o.z - oz) / dt : 0) - o.speed) * 0.2;
    const oy = heightAt(world, o.x, o.z) + (inside(o.x, o.z) ? 0.06 : 0);
    if (v.coil) { const c = new Vector3(v.coil[0], heightAt(world, v.coil[0], v.coil[1]), v.coil[1]); o.coil = o.coil ? Vector3.Lerp(o.coil, c, k) : c; } else o.coil = null;
    o.f.pose(dt, o.x, oy, o.z, o.yaw, o.speed, v.tool, v.tool === 'detector' ? o.coil : new Vector3(o.x + Math.sin(o.yaw) * 0.8, oy, o.z + Math.cos(o.yaw) * 0.8));
    const s = Vector3.Project(new Vector3(o.x, oy + 1.55, o.z), Matrix.IdentityReadOnly, vp, view), far = Math.hypot(o.x - camera.position.x, o.z - camera.position.z);
    const on = playing && !selfView && s.z > 0 && s.z < 1 && far < 60;
    o.label.style.display = on ? '' : 'none';
    if (on) { o.label.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`; o.label.style.opacity = String(clamp(1.3 - far / 50, 0.25, 1)); }
  }

  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i]; b.t += dt;
    b.mat.alpha = Math.min(1, b.t * 3) * Math.max(0, 1 - Math.max(0, b.t - 5) / 3) * (settings.softFlash ? 0.16 : 0.42) * clamp(Math.hypot(b.m.position.x - me.x, b.m.position.z - me.z) / 9, 0.3, 1);
    if (b.t > 8) { b.m.dispose(); b.mat.dispose(); beams.splice(i, 1); }
  }

  const torch = !!profile?.torch;
  // la torcia segue lo sguardo e raggiunge il fondo della buca
  env.torch.position.set(me.x + Math.cos(me.yaw) * 0.25, y + 1.25, me.z - Math.sin(me.yaw) * 0.25);
  const look = me.tool === 'detector' ? new Vector3(coil.x, heightAt(world, coil.x, coil.z), coil.z).scale(0.55).add(new Vector3(me.x + Math.sin(me.yaw) * 5, y - Math.sin(me.pitch - 0.35) * 4, me.z + Math.cos(me.yaw) * 5).scale(0.45)) : aim;
  env.torch.direction.copyFrom(look.subtract(env.torch.position)).normalize();
  env.update(dt, hour, weather, camera.position, new Vector3(me.x, y, me.z), torch, (x, z) => { for (const h of ground!.holes.values()) if (Math.hypot(h.x - x, h.z - z) < 0.75 || Math.hypot(h.clod.x - x, h.clod.z - z) < 0.4) return true; return false; });
  village.update(env.day);
  ground.update();
  hud.setClock(hour, weather, env.day > 0.4);
  sound.ambience(env.weather.wind, env.weather.precipType === 'rain' ? env.weather.precip : 0, env.day, hudTalking());
  scene.render();
}
const inside = (x: number, z: number) => x > -9 && x < 9 && z > 8 && z < 18;
const hudTalking = () => pinValue > 0 && me.tool === 'pinpointer';

document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.quiet(); keys.clear(); } });
engine.runRenderLoop(frame);
net.connect();

// solo per le prove automatiche nel browser: assente nella versione pubblicata
if (import.meta.env.VITE_DEBUG) Object.assign(window, { dc: { me, coil, aim, settings, env, net, engine, scene, frame, setTool, moveCoil, act, others, openPanel, panels, dig, interact, get ground() { return ground; }, get world() { return world; }, get profile() { return profile; }, set weather(w: Weather) { weather = w; }, set skew(ms: number) { clockSkew = ms; }, set playing(v: boolean) { playing = v; } } });
