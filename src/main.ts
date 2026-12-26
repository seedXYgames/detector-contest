import {coilPlane} from './shared/coil';
import { model } from './client/metalwork';
import { finish } from './shared/finish';
import { objective } from './client/community';
import { PODIUM } from './shared/world';
import { titles, type Channel, type Winner } from './shared/career';
import { choice } from './client/guide';
import { Ufo } from './client/ufo';
import { Wildlife } from './client/wildlife';
// Ciclo di gioco: comandi, telecamera, strumenti e collegamento fra scena, interfaccia e server.
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { AccountLink } from './client/account';
import { findArt, ICONS, PINS, QUICK } from './client/art';
import { Sound } from './client/audio';
import { button, el, icon } from './client/dom';
import { demoStage, previewCommand } from './client/storm';
import { Environment } from './client/environment';
import { Film } from './client/film';
import { prepareTrees } from './client/impostors';
import { LOOKS } from './client/quality';
import { RealAssets, setRealAssets } from './client/realAssets';
import { keepGlow } from './client/glow';
import { Graphics } from './client/graphics';
import { Sharpness } from './client/sharpness';
import { Coat, gleam } from './client/coat';
import { Figure, LEAP, type Hop } from './client/figure';
import { Dirt } from './client/dirt';
import { Portrait, REST_ZOOM } from './client/portrait';
import { Geo } from './client/geo';
import { CaddyFleet, SEATS } from './client/caddy';
import { Clouds } from './client/clouds';
import { God } from './client/god';
import { campFire, hearthAt, hearthFire, patrolAt } from './client/hearth';
import { PIT } from './client/camp';
import { Tracks } from './client/tracks';
import { aspect } from './client/aspect';
import { Keeper, KEEPERS } from './client/keepers';
import { Drunkard } from './client/drunkard';
import { ROAM, Stroll } from './client/stroll';
import { newPage, thumb } from './client/thumbs';
import { Picker } from './client/picker';
import { drawMap,questMark,questPin } from './client/mapView';
import { Lobby, logo, waiting } from './client/lobby';
import { holdBack } from './client/shade';
import { beams as torches, torchLit } from './client/torch';
import { Ground } from './client/ground';
import { DOME, heapAt, heapSize, LUMP, LUMPS } from './shared/holes';
import { air, sheltered } from './client/matter';
import { Driving } from './client/driving';
import { Underfoot } from './client/underfoot';
import { Hud, type Goal, type Prompt } from './client/hud';
import { errorText, getLang, name, num, setLang, t } from './client/i18n';
import { MatchHud } from './client/matchHud';
import { Net, type Reply } from './client/net';
import { panelOf, Panels, type Host, type Settings } from './client/panels';
import { rankName, rankSvg } from './client/rank';
import { Fishing } from './client/fishing';
import { Litter, litterName } from './client/litter';
import { Flags, remains } from './client/flags';
import { Antiquity } from './client/antiquity';
import { Hall } from './client/hall';
import {roman} from './shared/lore';
import {describe,label as itemLabel} from './client/engraving';
import { Stakes } from './client/stakes';
import { Touch } from './client/touch';
import { Village } from './client/village';
import { ARMOURS, ARENA_KIT, caddyKey, boosted, MAGNETS, DEFAULT_OUTFIT, DIG_COOLDOWN, DIGGERS, FINDS, findType, HAIRS, isCelebrated, isNotable, SKINS, type Body, type Outfit, TOOLS } from './shared/catalog';
import { DAY_MINUTES, gameHour } from './shared/clock';
import type { CaddyView, HoleView, PlayerView, Profile, Roster, SeenItem, ServerMessage, Tool, TreasureView } from './shared/protocol';
import { QUEST } from './shared/quests';
import { clamp } from './shared/rng';
import type { Weather } from './shared/signal';
import { LOOKS as KEEPER_LOOKS } from './client/keeperShapes';
import { ARCH, CADDY, CANOPY, KEEPER_AT, atKiosk, caddyEnds, clearLine, collide, fishable, floorAt, waterAt, generateArena, generateWorld, heightAt, inVillage, shoreAt, doorOf, HALLS, MUSEUM, WAREHOUSE, WING, atPlace, PLACES, rollCaddy, slideCoil, SPAWN, TreeIndex, type PlaceId, type World } from './shared/world';
import './client/style.css';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ui = document.getElementById('ui-root') as HTMLDivElement;
const SETTINGS = 'dc.settings.v1';
const saved = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS) ?? '{}'); } catch { return {}; } })() as Partial<Settings>;
const settings: Settings = { volume: saved.volume ?? 0.7, quality: saved.quality && saved.quality in LOOKS ? saved.quality : matchMedia('(pointer: coarse)').matches ? 'low' : 'high', softFlash: saved.softFlash ?? matchMedia('(prefers-reduced-motion: reduce)').matches, sensitivity: saved.sensitivity ?? 1 };
/** Lingua scelta dal giocatore: italiano finché non decide lui. */
const LANG = 'dc.lang';
setLang(localStorage.getItem(LANG) === 'en' ? 'en' : 'it');

// ---------------------------------------------------------------- scena

const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
const scene = new Scene(engine);
keepGlow(engine);
scene.skipPointerMovePicking = true;
const camera = new TargetCamera('cam', new Vector3(-1, 3.2, -8), scene);
camera.minZ = 0.06; camera.maxZ = 1400; camera.rotation.set(0.1, -0.1, 0); camera.inputs?.clear();
/** In verticale il campo visivo si allarga, altrimenti dal telefono si vedrebbe solo una striscia. */
let wide = 0.95;
function resize(): void { engine.resize(); const a = innerWidth / innerHeight; wide = a >= 1 ? 0.95 : clamp(2 * Math.atan(Math.tan(0.36) / a), 0.95, 1.4); }
resize();
/** Z: zoom per guardare lontano, visto con gli occhi del personaggio. */
let zooming = false, zoom = 0;
/** Tasto sinistro in ricerca: 0 = terza persona, 1 = dagli occhi del personaggio, chino sui propri piedi. */
let peer = 0;
/** Da dove guarda in prima persona: avanti rispetto ai piedi, altezza, inclinazione e giro rispetto alla visuale. */
const eye = { f: 0.2, h: 1.18, p: 1.06, a: 0 };
/** Dove si trovava il cursore alla pressione: finché il mouse non si muove la piastra resta dov'è. */
let still: { x: number; y: number } | null = null;
// i materiali fotografici servono a tutto ciò che si disegna: si caricano prima della scena
{
  const box = el('div', { class: 'gate solid' }, el('div', { class: 'gatebox' }, logo(), el('div', { class: 'step' }, waiting())));
  ui.append(box);
  const assets = await RealAssets.load(engine);
  setRealAssets(assets); await prepareTrees(assets); box.remove();
}
const film = new Film(camera), sharpness = new Sharpness();
const env = new Environment(scene);
const village = new Village(scene);
for (const m of village.meshes) env.cast(m);
const figureMat = new StandardMaterial('figure', scene);
figureMat.specularColor.set(0.06, 0.06, 0.05); figureMat.maxSimultaneousLights = 8;
torchLit(figureMat); new Coat(figureMat);
const sound = new Sound();
const god = new God(scene);
const hall = new Hall(scene, village);
const antiquity=new Antiquity(scene,figureMat,m=>env.cast(m));
const stakes = new Stakes(scene, figureMat);
const fleet = new CaddyFleet(scene, figureMat, (m) => env.cast(m));

// un terreno qualsiasi finché il server non manda quello vero
let world: World = generateArena(1, 'duel');
let trees = new TreeIndex(world);
let ground: Ground | null = null;
/** area caricata: la mappa del mese oppure il terreno di una gara */
let area = '';
let month = '', profile: Profile | null = null, clockSkew = 0, weather: Weather = 'sun';
let playing = false;

const me = { x: SPAWN.x, z: SPAWN.z, yaw: 0, body: 0, pitch: 0.61, speed: 0, vx: 0, vz: 0, tool: 'detector' as Tool };
/** Prove visive dalla chat: neve e ora del giorno, solo per chi le chiede. */
const trial = { preview: null as ReturnType<typeof previewCommand>, shift: 0, demo: -1, stage: -1 };
const ufo = new Ufo(scene);
const wildlife = new Wildlife(scene, (m) => env.cast(m));
const fire = hearthFire(scene), bonfire = campFire(scene);
const tracks = new Tracks(scene, { height: (x, z) => ground!.height(x, z), snowy: (x, z) => !(sheltered(x, z) && !world.arena) && shoreAt(world, x, z) > 0.1 && floorAt(world, x, z) - heightAt(world, x, z) < 0.01 && ground!.height(x, z) > heightAt(world, x, z) - 0.02 });
const keepers = KEEPERS.map((id) => ({ k: new Keeper(scene, figureMat, id, (m) => env.cast(m)), label: el('div', { class: 'tagname keeper' }) }));
/** L'ubriacone e il suo giro, che dipende dalla mappa del mese. */
const drunk = { k: new Drunkard(scene, figureMat, (m) => env.cast(m), (n) => sound.drunk(n, Math.max(0, 1 - Math.hypot(drunk.k.x - me.x, drunk.k.z - me.z) / 24) ** 2)), said: '', bumped: 0, label: el('div', { class: 'tagname keeper' }), map: null as World | null, stroll: null as Stroll | null };
const figure = new Figure(scene, figureMat, (m, caster) => { if (caster) env.cast(m, true); });
figure.dress({ skin: 0, build: 1, hair: 0 }, DEFAULT_OUTFIT, 'grillo');
interface Other { f: Figure; label: HTMLElement; view: PlayerView; x: number; z: number; yaw: number; speed: number; /** ultimo fotogramma in cui è stato spostato */ beat?: number; coil: Vector3 | null; line?: Vector3 | null; hop: Hop; up: boolean; /** ciò che sta dicendo */ say?: HTMLElement }
const others = new Map<number, Other>();
const GRAVITY = 11.5, WIND = 0.085;
const grounded = (): Hop => ({ y: 0, v: 0, up: false, wind: 0 });
const hop = grounded(); figure.hop = hop;
function leap(h: Hop): void { if (!h.up) { h.up = true; h.v = LEAP; h.wind = WIND; } }
function fly(h: Hop, dt: number): void { if (!h.up) return; if (h.wind > 0) { h.wind -= dt; return; } h.y += h.v * dt - 0.5 * GRAVITY * dt * dt; h.v -= GRAVITY * dt; if (h.y <= 0) { h.y = h.v = 0; h.up = false; } }
function jump(): void { if (!playing || !steady() || panels.current || drive.id !== null || hop.up || !matchHud.live(Date.now() + clockSkew)) return; leap(hop); sound.step(); }
/** piastra: scarto dal giocatore, in coordinate mondo */
const coil = { x: SPAWN.x, z: SPAWN.z + 1, dir: 0, phase: 0, sent: [] as [number, number, number][], lastX: 0, lastZ: 0, last: 0 };
const aim = new Vector3();
let onClod = false;
let holding = false, tryOutfit: Outfit | null = null, pinValue = 0, warned = false;
const keys = new Set<string>();
/** pezzi ancora da trovare qui, per rarità */
let left: number[] = [];
/** mappe del tesoro da seguire */
let maps: TreasureView[] = [];
/** prova con giocatori simulati in corso, avviata da qui */
let testing = false;
/** torcia: livello che sale e scende in un attimo, direzione che segue lo sguardo con un po' di peso */
const lamp = { level: 0, dir: new Vector3(0, 0, 1), to: new Vector3() };
/** alla guida: caddy, velocità con segno e ultimo sguardo libero */
const drive = { id: null as number | null, /** 0 = guida, 1 = accanto, 2 = sul tetto */ seat: 0, v: 0, looked: 0, bumped: 0, dust: 0, honked: 0 }, wheels = new Driving();
function honk(): void { const t = performance.now(); if (drive.id === null || drive.seat || t - drive.honked < 450) return; drive.honked = t; sound.horn(); net.send({ t: 'honk' }); }

// zolle, reperti esposti, segni e fasci di luce
const clods = new Map<number, Mesh[]>();
const markers: { m: Mesh; mate: boolean }[] = [];
const beams: { m: Mesh; mat: StandardMaterial; t: number }[] = [];

const dirt = new Dirt(scene, figureMat), clouds = new Clouds(scene, figureMat);
const under = new Underfoot(scene, figureMat, (x, z) => heightAt(world, x, z));
/** Terra, zolla e reperti di scena: ciò che ferma il pinpointer. */
const earthAt = (x: number, z: number): number => Math.max(heightAt(world, x, z) + Math.max(ground!.mound(x, z), -ground!.dug(x, z)), under.top(x, z));
const crawl = (x: number, z: number): number => { const m = ground!.mound(x, z); return heightAt(world, x, z) + (m || -ground!.dug(x, z)); };
const spills = (f: Figure) => { f.soil = earthAt; f.onDirt = (at, right, toss) => dirt.burst(at, heightAt(world, at.x, at.z) + 0.01, toss ? 9 : 6, toss ? right.scale(1.3).add(new Vector3(0, 0.5, 0)) : Vector3.Zero()); };
spills(figure);
figure.probe.onTouch = (at, hard) => { sound.prod(hard); dirt.burst(at, at.y - 0.01, 1 + Math.round(hard * 3), Vector3.Zero()); };
const scooped = new Map<number, number>();
/** Un altro giocatore ha scavato: chi ha la pala in mano lì vicino fa il gesto. */
function watchDig(h: HoleView): void {
  const n = h.scoops.length, grown = n > (scooped.get(h.id) ?? 0), last = h.scoops[n - 1];
  scooped.set(h.id, n);
  if (!h.open || !grown || !last || (digging && Math.hypot(last.x - me.x, last.z - me.z) < 2.6)) return;
  let who: Other | null = null, d = 2.8;
  for (const o of others.values()) { const k = Math.hypot(last.x - o.x, last.z - o.z); if (o.view.tool === 'digger' && k < d) { d = k; who = o; } }
  who?.f.dig();
}
function showHole(h: HoleView): void {
  ground!.set(h); under.set(h);
  for (const m of clods.get(h.id) ?? []) m.dispose();
  clods.delete(h.id);
  if (h.open) {
    const list: Mesh[] = [], g = new Geo(h.id), vol = heapSize(h), y = heightAt(world, h.clod.x, h.clod.z);
    g.jit = 0.12;
    g.sphere(0, 0.02, 0, DOME[0] * vol, DOME[1] * vol, DOME[2] * vol, 0x5a3a26, 9, 6);
    LUMPS.forEach(([x, up, z], i) => g.sphere(x * vol, up, z * vol, ...LUMP, i % 2 ? 0x6b4730 : 0x49301f, 5, 4));
    const m = g.build('clod', scene, figureMat); m.position.set(h.clod.x, y, h.clod.z); m.receiveShadows = true; env.cast(m); list.push(m);
    h.seen.forEach((s, i) => {
      const key=s.type??'copper-coin', {rgb,grade}=finish(key,s.serial), k=model(key,rgb,grade,s.mark);
      const p = k.build('seen', scene, figureMat), q = seenPos(h, s, i); p.scaling.setAll(0.113); p.rotation.set(-1.06,i*2.4,0); p.position.copyFrom(q); list.push(p);
    });
    clods.set(h.id, list);
  }
  env.refreshGrass();
}
function seenPos(h: HoleView, s: SeenItem, i: number): Vector3 {
  if (s.depth === null) { const a = i * 1.9 + 0.6, x = h.clod.x + Math.cos(a) * 0.1, z = h.clod.z + Math.sin(a) * 0.1; return new Vector3(x, heightAt(world, h.clod.x, h.clod.z) + heapAt(h, x, z) + 0.015, z); }
  const a = Math.atan2(h.z - s.z, h.x - s.x);
  return new Vector3(s.x + Math.cos(a) * 0.05, heightAt(world, s.x, s.z) - s.depth, s.z + Math.sin(a) * 0.05);
}
/** Solo in gara: tre segni propri e quelli dei compagni di squadra. */
function plantMarker(x: number, z: number, mate = ''): void {
  const g = new Geo(1), c = mate ? 0x3fa2c9 : 0xe0642c;
  g.beam([0, -0.1, 0], [0, 0.42, 0], 0.014, 0xf0e2c4); g.tri([0, 0.42, 0], [0, 0.29, 0], [0.15, 0.355, 0], c, [0, 0, 1]); g.tri([0, 0.42, 0], [0, 0.29, 0], [0.15, 0.355, 0], c, [0, 0, -1]);
  const m = g.build('marker', scene, figureMat); m.position.set(x, heightAt(world, x, z), z);
  markers.push({ m, mate: !!mate });
  const same = markers.filter((k) => k.mate === !!mate);
  if (same.length > (mate ? 12 : 3)) { same[0].m.dispose(); markers.splice(markers.indexOf(same[0]), 1); }
  hud.toast(mate ? t('mateMarked', { n: mate }) : t(matchHud.view && matchHud.view.mates.length > 2 ? 'markedTeam' : 'marked'));
}
function moveMarker(): void {
  const marker = myFlag();
  if (!marker) return;
  const p = me.tool === 'detector' ? coil : aim;
  void act('moveMarker', { id: marker.id, x: p.x, z: p.z }).then(r => {
    if (r.ok) { sound.click(); hud.toast(t('movedMarker')); }
  });
}
/** In gara un segno libero per la squadra; nella mappa del mese un marker comprato, che vedono tutti. */
function mark(): void {
  const p = me.tool === 'detector' ? coil : aim;
  if (world.arena) { plantMarker(p.x, p.z); void act('flag', { x: p.x, z: p.z }); return; }
  const near = myFlag();
  if (near) void act('unplant', { id: near.id }).then((r) => { if (r.ok) { sound.click(); hud.toast(t('unplanted')); } });
  else { const left = (profile?.markers ?? 1) - 1; void act('plant', { x: p.x, z: p.z }).then((r) => { if (r.ok) { sound.click(); hud.toast(t('planted', { n: left })); } }); }
}
/** Il proprio marker a un passo: Q lo toglie invece di piantarne un altro. */
const myFlag = () => (profile && !world.arena ? flags.near(profile.id, me.x, me.z, 1.8) : null);
function launchBeam(x: number, z: number, unique: boolean): void {
  const g = new Geo(1); g.jit = 0; g.segs = 16; g.cyl(0, 60, 0, 0.35, 1.6, 120, 0xffffff, 'y', 16, false); g.cyl(0, 60, 0, 1.1, 3.6, 120, 0xffffff, 'y', 16, false);
  const mat = new StandardMaterial('beam', scene);
  mat.disableLighting = true; mat.emissiveColor.set(1, unique ? 0.72 : 0.86, unique ? 0.35 : 0.62); mat.alpha = 0; mat.backFaceCulling = false; mat.fogEnabled = false; mat.disableDepthWrite = true;
  const m = g.build('beam', scene, mat); m.position.set(x, heightAt(world, x, z), z); m.useVertexColors = false; m.applyFog = false;
  beams.push({ m, mat, t: 0 });
}

// ---------------------------------------------------------------- interfaccia

const hud = new Hud((text) => { hud.openChat(false); if (text?.trim()) void sendChat(text); }, (k) => setTool(k), () => callCaddy());
const matchHud = new MatchHud(() => void act('matchQuit'), (go) => (go ? sound.celebrate('uncommon') : sound.click()));
hud.root.append(matchHud.root);
const graphics = new Graphics(hud.root, engine, (text) => hud.add({ kind: 'chat', name: '\\grafica', text, at: Date.now() }));
const host: Host = {
  changeCharacter: () => changeCharacter(),
  net: undefined as unknown as Net, account: undefined as unknown as AccountLink, sound, settings,
  profile: () => profile!, month: () => month, world: () => world, weather: () => weather, players: () => [...others.values()].map((o) => o.view), me: () => ({ x: me.x, z: me.z, yaw: me.yaw }),
  markerTarget: () => { const { x, z } = me.tool === 'detector' ? coil : aim; return { x, z }; },
  god, left: () => left, caddies: () => [...fleet.carts.values()].filter((c) => c.view.by === null && (c.view.owner === undefined || c.view.owner === profile?.id)).map((c) => c.view), fleet: () => [...fleet.carts.values()].map((c) => c.view), leave: () => panels.close(), match: () => matchHud.view, maps: () => maps, markers: () => flags.own(profile?.id ?? 0), now: () => Date.now() + clockSkew,
  at: (p) => !world.arena && atPlace(p, me),
  act,
  face: (back) => { behind = back; portrait.turn = back ? BEHIND : 0; },
  tryOn: (o) => { tryOutfit = o; dressMe(); },
  turn: (dx) => { portrait.turn += dx * 0.01; },
  zoom: (k) => portrait.scale(k),
  toast: (x) => hud.toast(x),
  saveSettings: () => { localStorage.setItem(SETTINGS, JSON.stringify(settings)); sound.setVolume(settings.volume); if (appliedQuality !== settings.quality) applyQuality(); },
  setLanguage: (l) => { setLang(l); localStorage.setItem(LANG, l); ui.lang = l; labelShortcuts(); mapButton.title = t('map') + ' (M)'; mapButton.setAttribute('aria-label', t('map')); village.relabel(); hall.relabel(); nameKeepers(); hud.setTool(me.tool); touch.relabel(); matchHud.set(matchHud.view); for (const o of others.values()) o.label.dataset.k = ''; },
  party:()=>party,
  whisper: (id,n) => { panels.close(); openChat(id,n); },
  gesture: action => { panels.close(); void act('emote',{action}); },
  openChat: () => openChat(),
};
const mini = el('canvas', { width: 296, height: 296 });
const mapButton = button(mini, () => openPanel('map'), { class: 'minimap', 'aria-label': t('map'), title: t('map') + ' (M)' });
const journal = button(icon(PINS.quests),()=>openPanel('quests'),{class:'journal','aria-label':t('quests'),title:t('quests')+' (J)'});
const channel=el('select',{'aria-label':t('chat')});
channel.addEventListener('keydown',e=>{e.stopPropagation(); if(e.key==='Escape'){hud.openChat(false);}});
hud.chat.prepend(channel);
let peerId:number|undefined, peerName='', party:number[]=[];
const miniQuest=questPin();
mapButton.append(miniQuest);
const shortcuts = el('nav', { class: 'quickAccess' });
function labelShortcuts(): void {
  shortcuts.setAttribute('aria-label', t('menu'));
  shortcuts.replaceChildren(...(['inventory', 'profile', 'finds', 'social'] as const).map(id => {
    const hotkey = id === 'inventory' ? 'I' : id === 'profile' ? 'P' : '';
    const label = t(id) + (hotkey ? ' (' + hotkey + ')' : '');
    const key = button(icon(QUICK[id]), () => openPanel(id), { title: label, 'aria-label': label });
    if (hotkey) key.append(el('kbd', {}, hotkey));
    return key;
  }));
}
labelShortcuts();
hud.root.append(mapButton, shortcuts, journal);
let lastMap = -Infinity;
/** Agli adesivi si guarda lo zaino: il ritratto parte di spalle. */
const BEHIND = Math.PI - 0.55;
let behind = false, framed: string | null = null;
const portrait = new Portrait(scene, figureMat, camera, env.hemi, env.sun);
const panels = new Panels(host, () => { screenName(); });
const gate = el('div', { class: 'gate' }), lobby = new Lobby();
const labels = el('div', { class: 'labels' }), mouth = el('div', { class: 'tagname' });
const champions: {statue:Figure; tag:HTMLElement; mat:StandardMaterial; rank:number}[]=[];
async function podium(season:string) {
  for(const x of champions.splice(0)){x.statue.dispose();x.mat.dispose();x.tag.remove();}
  if(world.arena) return;
  const r=await net.request('seasons',{podium:true});
  if(!r.ok || month!==season || world.arena) return;
  const previous=new Date(season+'-01T00:00:00Z');
  previous.setUTCMonth(previous.getUTCMonth()-1);
  if(r.data.month!==previous.toISOString().slice(0,7)) return;
  for(const w of r.data.winners.slice(0,3) as Winner[]) {
    const {x,z,h}=PODIUM[w.rank-1],mat=new StandardMaterial('medal',scene);
    mat.diffuseColor.set(...([[0.94,0.57,0.11],[0.68,0.79,0.88],[0.74,0.32,0.14]][w.rank-1] as [number,number,number]));
    mat.specularPower=48;mat.specularColor.setAll(0.85);
    const statue=new Figure(scene,mat,m=>{m.useVertexColors=false;},true);
    statue.dress(w.body,w.outfit,'grillo');
    if(w.rank===1) statue.cheer(); else statue.wave();
    statue.pose(0.16,x,h+0.04,z,0,0,'detector',null);
    const tag=el('div',{class:'tagname keeper'},'#'+w.rank+' '+w.name);
    tag.hidden=true;labels.append(tag);champions.push({statue,tag,mat,rank:w.rank});
  }
}
const flags = new Flags(scene, figureMat, labels), litter = new Litter(scene, figureMat, labels);
function nameKeepers():void {
  const stage=profile?.career?.tutorial, mark=questMark(stage), open=stage!==undefined && stage!==8;
  const key=getLang()+mark+open;
  if (journal.dataset.key===key) return;
  journal.dataset.key=key;
  journal.dataset.mark=mark;
  journal.title=t('quests')+' (J)'; journal.setAttribute('aria-label',t('quests'));
  drunk.label.replaceChildren(el('div',{},drunk.k.name),el('small',{},t('drunk')));
  for(const {k,label} of keepers) {
    label.replaceChildren(el('div',{},k.name),el('small',{},t(k.id)));
    if(k.id==='tools' && open) label.prepend(el('div',{class:'questOver'},icon(PINS.quests),mark && el('b',{class:'questMark'},mark)));
  }
}
nameKeepers(); for (const x of [...keepers, drunk]) { x.label.style.display = 'none'; labels.append(x.label); }
labels.append(mouth);
ui.append(god.root, labels, hud.root, panels.root, gate);
ui.lang = getLang();
/** Il pulsante dell'account SeedXY si mostra solo sulle schermate di menu, mai durante la ricerca. */
function screenName(): void { if (!gate.hidden || panels.current === 'menu' || panels.current === 'settings') ui.dataset.screen = 'menu'; else delete ui.dataset.screen; }

let appliedQuality = '';
function applyQuality(): void { appliedQuality = settings.quality; env.setQuality(settings.quality); ground?.setQuality(settings.quality); film.samples = LOOKS[settings.quality].samples; sharpness.cap = LOOKS[settings.quality].pixels; sharpness.reset(); sharpen(); }
function sharpen(): void { engine.setHardwareScalingLevel(1 / sharpness.ratio); }
applyQuality();

/** Prova dei colori: pezzi e matricole a caso posati a terra attorno, visibili solo a chi scrive il comando. */
let show: Mesh[] = [];
function rainbow(): boolean {
  if (show.length) { for (const m of show) m.dispose(); show = []; return false; }
  for (let i = 0; i < 30; i++) {
    const f = FINDS[Math.floor(Math.random() * FINDS.length)], { rgb, grade } = finish(f.key, `#${Math.random()}`), r = 1.1 + Math.sqrt(i) * 0.42, a = i * 2.4;
    const x = me.x + Math.cos(a) * r, z = me.z + Math.sin(a) * r, m = model(f.key, rgb, grade).build('show', scene, figureMat);
    m.scaling.setAll(0.3); m.position.set(x, ground!.height(x, z) + 0.12, z); m.rotation.set(-0.7, Math.atan2(me.x - x, me.z - z), 0); m.isPickable = false; show.push(m);
  }
  return true;
}
function previewWeather(preview: ReturnType<typeof previewCommand>): void {
  trial.preview = preview;
  env.storm.reset(preview?.kind === 'rain' ? Date.now() + clockSkew : 0);
  const title = getLang() === 'it' ? 'Meteo' : 'Weather';
  hud.toast(preview ? `${t(preview.kind === 'snow' ? 'w_snow' : 'w_rain')} · ${preview.level}/3` : title + ' · Auto');
}
async function sendChat(text: string): Promise<void> {
  // solo sullo schermo di chi lo scrive: serve a vedere il passaggio senza aspettare
  // prove visive: cambiano solo ciò che vede chi scrive
  const fx = /^\\(?:grafica|graphics)(?:\s+(.*))?$/.exec(text.trim());
  if (fx) { graphics.command(fx[1] ?? ''); return; }
  const cmd = text.trim().toLowerCase();
  if (/^\\meteo(?:\s|$)/.test(cmd) || cmd === '\\neve') {
    if (cmd === '\\meteo test') {
      trial.demo = performance.now(); trial.stage = -1;
      return;
    }
    const auto = cmd === '\\meteo auto' || (cmd === '\\neve' && trial.preview?.kind === 'snow');
    const preview = auto ? null : previewCommand(cmd === '\\neve' ? '\\meteo neve 2' : cmd);
    if (!auto && !preview) { hud.toast('\\meteo test · \\meteo temporale 1–3 · \\meteo neve 1–3 · \\meteo auto'); return; }
    trial.demo = -1;
    previewWeather(preview);
    return;
  }
  const at = /^\\ora(?:\s+(\d{1,2})(?:[:.](\d{2}))?)?$/.exec(text.trim());
  if (at) { trial.shift = at[1] ? ((((Number(at[1]) + Number(at[2] ?? 0) / 60 - gameHour(Date.now() + clockSkew)) % 24) + 24) % 24) * (DAY_MINUTES / 24) * 60000 : 0; return; }
  if (text.trim() === '\\resti') { hud.toast(t(under.everything() ? 'sceneAll' : 'sceneOdds')); return; }
  if (text.trim() === '\\colori') { hud.toast(t(rainbow() ? 'rainbowOn' : 'rainbowOff')); return; }
  if (text.trim() === '\\ubriacone' || text.trim() === '\\drunk') { if (world.arena || !drunk.stroll?.call(Date.now() + clockSkew, me.x, me.z, me.yaw)) hud.toast(t('noDrunk')); else drunk.k.reset(); return; }
  if (text.trim() === '\\equipaggio' || text.trim() === '\\crew') { crew.on = !crew.on; hud.toast(t(!crew.on ? 'crewOff' : drive.id !== null && !drive.seat ? 'crewOn' : 'crewWait')); return; }
  const beast = /^\\(?:(coniglio|rabbit)|(volpe|fox)|(cinghiale|boar)|(cervo|deer))$/.exec(text.trim());
  if (beast) { if (!wildlife.call(beast.findIndex((v, i) => i > 0 && !!v) - 1, world, trees, me.x, me.z, me.yaw)) hud.toast(t('noBeast')); return; }
  const reply = await act('chat', { text, channel:channel.value||'global', target:peerId });
  if (!reply.ok) return;
  if (reply.data === 'soldi') hud.toast(t('plusCoins', { n: num(1_000_000_000) }));
  const gift = reply.data as { list?: true; suit?: string; key?: string; level?: number } | null;
  if (gift && typeof gift === 'object') {
    const every = Object.values(TOOLS).flat(), called = (k: string) => every.find((o) => o.key === k)!.name[getLang()];
    if (gift.suit) hud.toast(`${ARMOURS.find((a) => a.style === gift.suit)!.name[getLang()]} +${gift.level}`);
    else if (gift.list) hud.toast(every.map((o) => o.name[getLang()].toLowerCase()).join(' · '));
    else if (gift.level !== undefined) hud.toast(gift.key ? `${called(gift.key)} +${gift.level}` : t('allTools', { n: gift.level }));
  }
  const bots = (reply.data as { bots?: Roster } | null)?.bots;
  if (bots) for (const k of bots) hud.add({ kind: 'chat', name: `${getLang() === 'it' ? k.it : k.en} (${k.who.filter((w) => w.on).length}/${k.who.length})`, text: k.who.sort((a, b) => +b.on - +a.on).map((w) => `${w.on ? '●' : '○'} ${w.name} ${num(w.hours)} h, ${w.wit}/10`).join(' · '), at: Date.now() });
  if (reply.data === 'help') {
    for (const [command, it, en] of [
      ['help', 'Elenca i comandi', 'List commands'],
      ['god', 'Mostra i reperti', 'Reveal finds'],
      ['gode', 'Nascondi i reperti', 'Hide finds'],
      ['mappa', 'Ricevi una mappa del tesoro', 'Get a treasure map'],
      ['testaserver', 'Avvia i bot', 'Start bots'],
      ['testaservere', 'Ferma e rimuovi i bot', 'Stop and remove bots'],
      ['reset', 'Rigenera la mappa come a fine stagione, restando in questa stagione', 'Rebuild the map as at season end, staying in this season'],
      ['hreset', 'Azzera tutto per tutti: livelli, Club, guerre, monete, oggetti e mappa. Restano nome e aspetto dei personaggi', 'Wipe everything for everyone: levels, Clubs, wars, coins, items and map. Characters keep name and looks'],
      ['bot', 'Elenca i bot per carattere, con abilità e ore al giorno', 'List bots by character, with skill and hours a day'],
      ['teleport', 'Torna in città', 'Return to town'],
      ['ufo', 'L’UFO illumina subito un oggetto sepolto qui vicino, solo per te', 'The UFO lights up a buried find nearby right away, only for you'], ['scade', 'Gli oggetti a terra e i tuoi marker spariscono fra 15 secondi, il caddy affittato fra 20', 'Items on the ground and your markers vanish in 15 seconds, your rented caddy in 20'], ['colori', 'Trenta pezzi di colore casuale attorno a te, solo per te; di nuovo per toglierli', 'Thirty finds in random colours around you, only for you; again to remove them'], ['resti', 'Ossa, teschi, fossili e insetti in ogni buca, solo per te; di nuovo per tornare al caso', 'Bones, skulls, fossils and bugs in every hole, only for you; again to go back to chance'],
      ['coniglio', 'Un coniglio davanti a te; anche \\volpe, \\cinghiale, \\cervo', 'A rabbit ahead of you; also \\fox, \\boar, \\deer'],
      ['grafica', 'Pannello degli effetti grafici, solo per te; \\grafica bagliore ne accende o spegne uno, \\grafica prova misura quanto costa', 'Graphics effects panel, only for you; \\graphics bloom toggles one, \\graphics test measures the cost'],
      ['equipaggio', 'Due passeggeri di prova sul caddy che guidi, solo per te; di nuovo per farli scendere', 'Two test passengers on the caddy you drive, only for you; again to drop them'],
      ['ubriacone', 'Fiasco davanti a te per 8 minuti, solo per te', 'Fiasco ahead of you for 8 minutes, only for you'],
      ['meteo', 'test, temporale 1–3, neve 1–3, auto · Prova locale', 'test, storm 1–3, snow 1–3, auto · Local preview'],
      ['neve', 'Neve sì o no, solo per te', 'Snow on or off, only for you'], ['ora 16:55', 'Ora del giorno, solo per te; \\ora da solo torna a quella vera', 'Time of day, only for you; \\ora alone goes back to the real one'],
      ['item gufo 9', 'Ricevi e equipaggia uno strumento, da +0 a +9; \\item da solo elenca i nomi', 'Get and equip a tool, +0 to +9; \\item alone lists the names'],
      ['tutti', 'Tutti gli strumenti a +7, poi +8, poi +9; oppure \\tutti 9', 'Every tool at +7, then +8, then +9; or \\tutti 9'],
      ['tenuta minatore 7', 'Indossa una tenuta a quel potenziamento; \\tenuta da solo passa alla successiva a +9; \\tenute te le dà tutte', 'Wear a full outfit at that upgrade; \\tenuta alone goes to the next one at +9; \\tenute gives them all'],
      ['soldi', '+1.000.000.000 monete', '+1,000,000,000 coins'],
    ]) hud.add({ kind: 'chat', name: '\\' + command, text: getLang() === 'it' ? it : en, at: Date.now() });
  }
}

async function act(op: string, args: Record<string, unknown> = {}): Promise<Reply> {
  const r = await net.request(op, args);
  if (!r.ok && r.err !== 'slow') hud.toast(errorText(r.err));
  return r;
}
function dressMe(): void { if (profile) figure.dress(profile.body, tryOutfit ?? profile.outfit, kit()?.detector ?? 'grillo', kit()?.digger, kit()?.pinpointer, kit()?.magnet); }
/** Strumenti in mano: in gara sono uguali per tutti. */
const kit = () => (world.arena ? ARENA_KIT : profile?.equipped);

/** Nome e aspetto scritti finora: cambiare lingua non li cancella. */
const draft: { name: string; body: Body } = { name: '', body: { skin: 0, build: 1, hair: 0 } };
let gateTurn = 0;
/** Personaggi del profilo, come li ha mandati il server. */
let cast: Extract<ServerMessage, { t: 'slots' }> | null = null;
/** «Entra nel mondo» già premuto: da lì in poi si torna direttamente alla scelta del personaggio. */
let entered = sessionStorage.getItem('dc.pick') === '1';
sessionStorage.removeItem('dc.pick');
const picker = new Picker({
  play: (slot) => { sound.start(); sound.setVolume(settings.volume); net.slot = slot; showGate('wait'); void net.hello(); },
  create: (slot) => { net.slot = slot; showGate('name', undefined, slot ? undefined : cast?.fixed); },
  erase: (slot, name) => { showGate('wait'); void net.erase(slot, name); },
  signIn: () => account.available && !account.user ? () => account.open() : null,
});
/** Torna alla scelta del personaggio ripartendo da una pagina pulita. */
function changeCharacter(): void { sessionStorage.setItem('dc.pick', '1'); location.reload(); }
/** Schermata iniziale: «Entra», poi la scelta fra i personaggi, poi nome e aspetto di quelli nuovi. */
function showGate(kind: 'wait' | 'name' | 'ready' | 'pick' | 'signIn', say = (): string => '', fixed = ''): void {
  const note = say();
  gate.hidden = false; screenName();
  const loading = kind === 'wait' && !note, turn = ++gateTurn;
  // il villaggio fa da sfondo solo dopo l'accesso, quando ha già disegnato qualche fotogramma completo
  const scenic = !!ground && !!cast && kind !== 'signIn';
  if (!scenic) gate.classList.add('solid');
  else if (gate.classList.contains('solid')) {
    const from = performance.now();
    let frames = 0;
    const watch = scene.onAfterRenderObservable.add(() => {
      const waited = performance.now() - from;
      if (turn !== gateTurn) { scene.onAfterRenderObservable.remove(watch); return; }
      // le scritte del museo si disegnano quando arrivano i dati dal server: non devono tenere coperto lo sfondo
      const late = (x: unknown) => x instanceof DynamicTexture && !x.isReady();
      frames = scene.meshes.every((m) => !m.isEnabled() || !m.subMeshes?.length || late((m.material as StandardMaterial | null)?.diffuseTexture) || m.isReady(true)) ? frames + 1 : 0;
      if ((frames >= 10 && waited > 1000) || waited > 10000) { scene.onAfterRenderObservable.remove(watch); gate.classList.remove('solid'); }
    });
  }
  const studio = el('a', { class: 'studio', href: 'https://seedxygames.github.io/', target: '_blank', rel: 'noopener' }, el('img', { src: './seedxy.svg', alt: 'SeedXY Games' }));
  let form: Node = loading ? waiting() : el('p', { class: 'note' }, note);
  if (kind === 'name') {
    const { body } = draft;
    const input = el('input', { name: 'name', maxlength: 16, minlength: 2, required: true, autocomplete: 'nickname', 'aria-label': t('yourName'), placeholder: t('yourName') });
    input.value = draft.name; input.addEventListener('input', () => { draft.name = input.value; });
    const look = el('div', { class: 'maker' });
    const draw = () => { newPage(); look.replaceChildren(thumb('full', body, DEFAULT_OUTFIT, 220, 300), aspect(body, (b) => { const y = look.lastElementChild?.scrollTop ?? 0; Object.assign(body, b); figure.dress(body, DEFAULT_OUTFIT, 'grillo'); draw(); look.lastElementChild!.scrollTop = y; })); };
    draw();
    form = el('form', { class: 'form newcomer', on: { submit: (e: Event) => { e.preventDefault(); sound.start(); sound.setVolume(settings.volume); void net.hello(fixed || input.value, body); } } }, fixed ? el('p', {}, el('b', { class: 'fixed' }, fixed), el('small', { class: 'dim' }, t('fixedName'))) : input, note && el('p', { class: 'err', role: 'alert' }, note), look, el('div', { class: 'row' }, button(t('back'), () => { void net.slots(); }), el('button', { class: 'primary big' }, t('createIt'))));
  } else if (kind === 'signIn') form = el('div', { class: 'form' }, el('p', {}, t('signInFirst')), button(t('newGuest'), () => net.newGuest()));
  else if (kind === 'pick' && cast) form = el('div', { class: 'form' }, note && el('p', { class: 'err', role: 'alert' }, note), picker.draw(cast));
  else if (kind === 'ready') form = button(t('play'), () => { entered = true; sound.start(); sound.setVolume(settings.volume); showGate('pick'); }, { class: 'primary big' });
  const access = kind === 'wait' || kind === 'pick' || !account.available ? null : account.user ? el('p', { class: 'note' }, t('signedAs', { n: account.user })) : button(t('signIn'), () => account.open(), { class: 'access' });
  lobby.draw();
  gate.replaceChildren(el('div', { class: 'entry' }, lobby.world, el('div', { class: 'gatebox' }, logo(), el('div', { class: 'step' }, form, access), studio), lobby.tops));
}
function start(): void { sound.start(); sound.setVolume(settings.volume); gate.hidden = true; screenName(); hud.root.hidden = false; playing = true; if(drive.id===null)me.pitch=0.61; }

// ---------------------------------------------------------------- server

const account: AccountLink = (host.account = new AccountLink((same) => { if (same && playing) net.restart(); else if (playing) changeCharacter(); else { net.slot = null; net.restart(); } }));
const net: Net = (host.net = new Net(receive, () => { cast = null; party=[]; hud.setNet(t('offline')); lobby.set(null); if (!playing) showGate('wait', () => t('noServer')); }, () => account.proof()));
showGate('wait');
setInterval(() => { if (!gate.hidden && !document.hidden) net.lobby(); }, 5000);

/** Torna alla schermata iniziale. */
function out(): void { playing = false; releaseMouse(); panels.close(); hud.root.hidden = true; }

const facing = (x: number, z: number): number => (world.arena ? Math.atan2(-x, -z) : Math.hypot(x - PLACES.dungeon.x, z - PLACES.dungeon.z) < 6 ? Math.PI / 2 : 0);
/** Carica la mappa del mese o un'arena, se non è già quella. */
function travel(m: { area: string; month: string; arena: Extract<ServerMessage, { t: 'welcome' }>['arena']; seed: number; x: number; z: number }): void {
  if (m.area !== area) {
    if (month && m.month !== month) hud.toast(t('newMonth')); else if (area.startsWith('month:') && m.area.startsWith('month:')) hud.toast(t('newMap'));
    area = m.area; world = m.arena ? generateArena(m.seed, m.arena) : generateWorld(m.seed); trees = new TreeIndex(world);
    ground?.dispose(); ground = new Ground(scene, world); ground.setQuality(settings.quality); env.load(world); village.setVisible(!world.arena);
    for (const k of markers.splice(0)) k.m.dispose();
    for (const b of beams.splice(0)) { b.m.dispose(); b.mat.dispose(); }
    for (const id of [...others.keys()]) forget(id);
    fleet.clear(); getOff(); tracks.clear();
    antiquity.clear();stakes.clear(); flags.clear(); litter.clear(); maps = [];
    ground.update(m.x, m.z, true);
    sound.quiet(); holding = false; keys.clear(); panels.close();
    // in gara si parte guardando il centro del terreno; al ritorno si dà le spalle al portone
    me.yaw = me.body = facing(m.x, m.z); me.pitch = 0.61;
  }
}

function receive(m: ServerMessage): void {
  switch (m.t) {
    case 'lobby': lobby.set(m.lobby); break;
    case 'slots': {
      out(); net.slot = null; cast = m;
      travel({ ...m, arena: null, ...SPAWN });
      month = m.month; clockSkew = m.sky.now - Date.now(); weather = m.sky.weather;
      const why = m.reason;
      if (entered || why) showGate('pick', () => (why ? errorText(why) : '')); else showGate('ready');
      break;
    }
    case 'needName': out(); if (m.reason === 'signIn') showGate('signIn'); else { const why = m.reason; showGate('name', () => (why ? errorText(why) : ''), m.fixed); }; break;
    case 'welcome': {
      travel(m);
      // si entra dando le spalle alla stazione, o al portone se si torna da una gara
      if (!playing) { me.yaw = me.body = facing(m.x, m.z); me.pitch = 0.61; }
      month = m.month; god.set(null); if (!m.arena) matchHud.set(null);
      hud.root.classList.toggle('arena', !!m.arena);
      net.send({ t: 'ready', area });
      for (const l of clods.values()) for (const k of l) k.dispose();
      clods.clear();
      for (const id of [...ground!.holes.keys()]) ground!.remove(id);
      under.clear();
      profile = m.profile; nameKeepers(); dressMe(); hud.setProfile(m.profile); touch.setBattery(m.profile.charge <= 0 && m.profile.batteries > 0);
      clockSkew = m.sky.now - Date.now(); weather = m.sky.weather;
      me.x = m.x; me.z = m.z; restCoil();
      if(!m.arena){void antiquity.wall(net);void hall.load(net);}
      void podium(month);
      for (const h of m.holes) showHole(h);
      hud.log.replaceChildren(); for (const e of m.log) hud.add(e, true);
      hud.setNet(null); hud.setTool(me.tool);
      const entering = !playing;
      if (entering) { draft.name = ''; start(); }
      if(m.first && profile?.career?.tutorial===0) hud.toast(t('firstHint'));
      if (entering) hud.toast(t('hello', { n: m.profile.name }));
      break;
    }
    case 'social':
      party=m.party;
      if(m.note && m.name) hud.toast(t(`social_${m.note}`,{n:m.name}));
      panels.refresh('social'); break;
    case 'shove': if (!drunk.stroll?.mine) drunk.k.knock(m.x, m.z); break;
    case 'honk': sound.horn(Math.max(0, 1 - Math.hypot(m.x - me.x, m.z - me.z) / 130) ** 2 * 0.9); break;
    case 'emote': {
      const f=m.player===profile?.id?figure:others.get(m.player)?.f;
      if(m.action==='wave') f?.wave(); else if(m.action==='cheer') f?.cheer(); else f?.sigh();
      break;
    }
    case 'players': syncPlayers(m.list, m.all); break;
    case 'place': me.x = m.x; me.z = m.z; drive.v = 0; wheels.reset(); if (drive.id === null) restCoil(); break;
    case 'caddies': {
      const fresh = m.all ? [] : m.list.filter((v) => !fleet.carts.has(v.id));
      syncCaddies(m.list, !!m.all); for (const v of fresh) { fleet.appear(v.id); puff(v.x, v.z); }
      break;
    }
    case 'caddyGone': fleet.remove(m.id); syncCaddies([], false); puff(m.x, m.z); if (m.town && Math.hypot(m.x - me.x, m.z - me.z) < 5) hud.toast(t(m.town === 'own' ? 'townOwn' : m.town === 'rent' ? 'townRent' : 'townFree')); break;
    case 'rental': hud.note(findArt(caddyKey(1)), t('rentTitle'), m.left ? t('rentSoon', { t: remains(m.left) }) : t('rentOver'), '', 9000); sound.click(); panels.refresh('rental'); break;
    case 'signal': playSignal(m.r); break;
    case 'pin': pinValue = m.v; break;
    case 'mag': fishing.sense(m.v, m.load); break;
    case 'hole': showHole(m.hole); watchDig(m.hole); break;
    case 'holeGone': ground!.remove(m.id); under.drop(m.id); for (const k of clods.get(m.id) ?? []) k.dispose(); clods.delete(m.id); break;
    case 'log': {
      const e = m.entry;
      hud.add(e, false, world.arena);
      if (e.kind === 'chat' && e.from !== undefined) speak(e.from, e.text);
      // la musica segue la notifica: piena per i propri ritrovamenti, più discreta per quelli degli altri
      if (e.kind === 'find' && isNotable(e.rarity) && (world.arena || !isCelebrated(e.rarity))) sound.celebrate(e.rarity, e.name === profile?.name ? 1 : 0.5);
      break;
    }
    case 'beam': if (m.rarity === 'unique' && !world.arena) void hall.load(net); launchBeam(m.x, m.z, m.rarity === 'unique'); hud.celebrate(m.name, m.type, m.rarity, settings.softFlash,m.serial); sound.celebrate(m.rarity); break;
    case 'profile': {
      const stage=m.profile.career?.tutorial;
      if (stage && stage!==profile?.career?.tutorial && !panels.current) hud.toast(t('firstSignal')+' · '+objective(stage));
      const low = m.profile.torch && m.profile.charge < 0.15;
      if (low && !warned) hud.toast(t('torchLow'));
      warned = low;
      if (profile?.torch && m.profile.torch && m.profile.batteries < profile.batteries && m.profile.charge > profile.charge) { sound.torch(); hud.toast(t('batterySwapped', { n: m.profile.batteries })); }
      // il consumo della torcia arriva ogni secondo: non deve ridisegnare le schermate
      const same = profile && JSON.stringify({ ...profile, charge: 0 }) === JSON.stringify({ ...m.profile, charge: 0 });
      profile = m.profile; nameKeepers(); dressMe(); hud.setProfile(m.profile); touch.setBattery(m.profile.charge <= 0 && m.profile.batteries > 0);
      if (!same) panels.refresh();
      break;
    }
    case 'ufo': ufo.call(m.at, m.x, m.z, heightAt(world, m.x, m.z)); break;
    case 'copper':
      // una tavola non entra nello zaino: l'annuncio dice dove ritrovarla
      launchBeam(m.x,m.z,true);hud.celebrate(m.by,'copper-tablet','lore',settings.softFlash,undefined,roman[m.n-1]);sound.celebrate('lore');
      hud.toast(m.by+' · '+(getLang()==='it'?'Tavola di rame ':'Copper tablet ')+roman[m.n-1]);
      void antiquity.wall(net);void hall.load(net);panels.refresh('museum');panels.refresh('lore');break;
    case 'sky': clockSkew = m.sky.now - Date.now(); weather = m.sky.weather; break;
    case 'club': panels.refresh(); break;
    case 'dungeon': if (m.note) { hud.toast(t(`n_${m.note}`, { n: m.club ?? '' })); if (m.note !== 'queueLeft') sound.click(); } panels.refresh('dungeon'); break;
    case 'match': {
      const over = m.match?.state === 'over' && matchHud.view?.state !== 'over';
      matchHud.set(m.match);
      // a gara finita il mouse serve per leggere il riepilogo e uscire
      if (over) { sound.quiet(); panels.close(); releaseMouse(); if (!m.match!.result?.void) sound.celebrate(m.match!.result?.winner === m.match!.mine ? 'exceptional' : 'uncommon'); }
      break;
    }
    case 'flag': plantMarker(m.x, m.z, m.name); sound.click(); break;
    case 'markers': flags.set(m.list, !!m.all); break;
    case 'markerGone': flags.remove(m.id); break;
    case 'litter': litter.set(m.list, !!m.all); break;
    case 'litterGone': litter.remove(m.id); break;
    case 'rescued': hud.note(findArt(m.type, m.serial), t('theMuseum'), t('rescued', { n: itemLabel(m.type, m.serial) }), '', 9000); break;
    case 'museumPay': hud.toast(t('museumPay', { n: m.coins })); sound.coins(); break;
    case 'achievement': hud.achievement(m.key); sound.coins(); panels.refresh(); break;
    case 'quest': { const q = QUEST.get(m.key); if (q) { hud.note(PINS.quests, t('questDone'), name(q.text), t('coinsXp', { n: q.coins, x: q.xp })); sound.coins(); } panels.refresh('quests'); break; }
    case 'maps': {
      maps = m.list; stakes.set(world, maps);
      if (m.note) { hud.note(PINS.map, t('treasureMaps'), t(`m_${m.note}`, { n: m.name ?? '' }), m.coins ? t('plusCoins', { n: m.coins }) : ''); sound.click(); }
      panels.refresh('quests');
      break;
    }
    case 'market':
      if (m.note) {
        hud.note(m.type ? findArt(m.type) : PINS.market, t('market'), t(`k_${m.note}`, { n: m.name ?? '', p: m.type ? name(findType(m.type).name) : '', c: m.n ?? 0 }));
        if (m.note === 'won' || m.note === 'sold' || m.note === 'accepted') sound.coins(); else sound.click();
      }
      panels.marketChanged(); break;
    case 'god': {
      const was = god.on; god.set(m.items, m.one);
      if (!m.one && was !== god.on) hud.toast(t(god.on ? 'godOn' : 'godOff', { n: god.items.size }));
      panels.refresh('map'); break;
    }
    case 'godGone': god.remove(m.id); break;
    case 'test': if (!m.test) hud.toast(m.erased ? t('testOff', { n: m.erased }) : t('testNone')); else if (!testing) hud.toast(t('testOn')); testing = !!m.test; hud.setTest(m.test); break;
    case 'reset': hud.add({ kind: 'chat', name: '\\reset', text: t('resetDone', { n: num(m.pieces), h: m.holes, s: m.seconds.toFixed(1), q: t(m.square ? 'squareSame' : 'squareOff') }), at: Date.now() }); break;
    case 'wiped': hud.add({ kind: 'chat', name: '\\hreset', text: t('wiped', { n: m.by }), at: Date.now() }); hud.toast(t('wiped', { n: m.by })); break;
    case 'left': left = m.n; if (panels.current === 'map') panels.refresh('map'); break;
    case 'bye': out(); showGate('wait', () => t('elsewhere')); break;
  }
}

/** Le letture arrivano a gruppi: si riproducono distanziate, così un tono breve resta breve. */
let signalTimers: number[] = [];
function playSignal(r: [number, number, number][]): void {
  const span = 50;
  signalTimers = signalTimers.slice(-24);
  r.forEach(([id, s, good], i) => signalTimers.push(window.setTimeout(() => { if (me.tool !== 'detector') return; sound.signal(id, s, good); hud.signal(id, s, good); }, (i / r.length) * span)));
}

/** I rottami non contano fra i pezzi da cercare. */


/** I caddy fermi sono ostacoli; il server dice chi guida. */
function syncCaddies(list: CaddyView[], all: boolean): void {
  fleet.set(world, list, all);
  trees.caddies.clear();
  for (const { view: v } of fleet.carts.values()) if (v.by === null) trees.caddies.set(v.id, v);
  const mine = [...fleet.carts.values()].find((c) => c.view.by === profile?.id || c.view.seats?.includes(profile?.id ?? -1))?.view;
  if (!mine) return getOff();
  drive.seat = mine.by === profile?.id ? 0 : mine.seats![0] === profile?.id ? 1 : 2;
  if (drive.id === mine.id) return;
  drive.id = mine.id; drive.v = 0; wheels.reset(); drive.looked = 0; holding = false;
  me.x = mine.x; me.z = mine.z; me.vx = me.vz = 0; me.yaw = me.body = mine.yaw; me.pitch = 0.3;
  sound.quiet(); sound.click(); hud.ride(0);
}
/** Nuvolette e botto, più piano da lontano. */
function puff(x: number, z: number): void { const d = Math.hypot(x - me.x, z - me.z); if (d > 120) return; clouds.puff(x, floorAt(world, x, z), z); sound.puff(Math.max(0, 1 - d / 60) ** 2); }
function callCaddy(): void { if (!playing || world.arena) return; if (!profile?.caddies && !fleet.mine(profile?.id ?? 0)) return hud.toast(t('e_noCaddy')); if (inTown() && !fleet.mine(profile?.id ?? 0)) return hud.toast(t('e_caddyTown')); void act('callCaddy'); }
const inTown = (): boolean => inVillage(world, me.x, me.z);
/** Di chi è un caddy privato, e quanto manca alla fine del proprio noleggio. */
const cartTags = new Map<number, HTMLElement>();
function tagCaddies(): void {
  const seen = new Set<number>();
  if (playing) for (const { view: v } of fleet.carts.values()) {
    if (v.owner === undefined || v.by !== null || Math.hypot(v.x - me.x, v.z - me.z) > 14) continue;
    const s = project(v.x, floorAt(world, v.x, v.z) + 2.15, v.z); if (!s) continue;
    seen.add(v.id); let e = cartTags.get(v.id); if (!e) { cartTags.set(v.id, (e = el('div', { class: `tagname flag${v.owner === profile?.id ? ' mine' : ''}` }))); labels.append(e); }
    const text = t('caddyOf', { n: v.name ?? '' }) + (v.until && v.owner === profile?.id ? ` · ${remains(v.until - host.now(), Infinity)}` : ''); if (e.textContent !== text) e.textContent = text;
    e.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
  }
  for (const [id, e] of cartTags) if (!seen.has(id)) { e.remove(); cartTags.delete(id); }
}
function getOff(): void {
  if (drive.id === null) return;
  drive.id = null; me.vx = me.vz = 0; me.speed = 0;
  sound.drive(null); sound.skid(0); hud.ride(null); hud.setTool(me.tool); restCoil();
}

/** La scritta che esce dalla testa di chi parla nei dintorni; un nuovo messaggio prende il posto del vecchio. */
function speak(id: number, text: string): void {
  const own = id === profile?.id, o = others.get(id), label = own ? mouth : o?.label;
  if (!label) return;
  label.querySelector('.say')?.remove();
  const say = el('div', { class: 'say' }, text);
  label.prepend(say); if (o) o.say = say;
  setTimeout(() => { say.remove(); if (o?.say === say) o.say = undefined; }, Math.min(9000, 3500 + text.length * 55));
}
/** Passeggeri di prova: siedono nei posti liberi del caddy che si guida e li vede solo chi li chiama. */
const crew: { on: boolean; list: Figure[] } = { on: false, list: [] };
const CREW: { body: Body; outfit: Outfit }[] = [
  { body: { sex: 'female', skin: 1, build: 0, hair: 4 }, outfit: { ...DEFAULT_OUTFIT, top: { key: 'tee', color: 3 } } },
  { body: { sex: 'male', skin: 2, build: 2, hair: 5 }, outfit: { ...DEFAULT_OUTFIT, top: { key: 'tee', color: 1 } } },
];
function extras(dt: number): void {
  const id = crew.on && playing && drive.id !== null && !drive.seat && !world.arena ? drive.id : null, taken = id === null ? undefined : fleet.carts.get(id)?.view.seats;
  fleet.extras = id !== null && taken?.[0] == null ? id : null;
  if (id !== null && !crew.list.length) crew.list = CREW.map((c) => { const f = new Figure(scene, figureMat, (m, caster) => { if (caster) env.cast(m); }, true); f.dress(c.body, c.outfit, TOOLS.detector[0].key, TOOLS.digger[0].key, TOOLS.pinpointer[0].key, TOOLS.magnet[0].key); f.close = true; return f; });
  crew.list.forEach((f, i) => { if (id === null || taken?.[i] != null) f.hide(); else seat(f, dt, id, i + 1, 'none'); });
}
function forget(id: number): void { const o = others.get(id); if (o) { o.f.dispose(); o.label.remove(); others.delete(id); } }
function syncPlayers(list: PlayerView[], all: boolean): void {
  const seen = new Set<number>();
  for (const v of list) {
    if (v.id === profile?.id) continue;
    seen.add(v.id);
    let o = others.get(v.id);
    if (!o) { o = { f: new Figure(scene, figureMat, (m, caster) => { if (caster) env.cast(m); }, true), label: el('div', { class: 'tagname' }), view: v, x: v.x, z: v.z, yaw: v.yaw, speed: 0, coil: null, hop: grounded(), up: false }; o.f.hop = o.hop; others.set(v.id, o); spills(o.f); labels.append(o.label); }
    o.view = v;
    o.f.levels = v.boosts ?? {};
    o.f.dress(v.body, v.outfit, v.detector, v.digger, v.pinpointer, v.magnet);
    // sopra il nome il rango del formato mostrato; durante una guerra quello del Club
    const mate=party.includes(v.id);
    const rank = v.clubRank ?? v.badge?.rank ?? null, k = JSON.stringify([mate,v.title,v.name, v.level, v.club, v.badge, v.clubRank, v.side]);
    if (o.label.dataset.k === k) continue;
    o.label.dataset.k = k;
    o.label.className = `tagname${v.side === undefined ? '' : v.side === matchHud.view?.mine ? ' ally' : ' rival'}`;
    o.label.replaceChildren(...(v.title||mate?[el('small',{class:'over'}, mate?'◆ '+t('party')+' · ':'',name(titles[v.title??0]))]:[]),...(v.clubRank || v.badge ? [el('div', { class: 'over' }, icon(rankSvg(rank)), rankName(rank), el('small', {}, v.clubRank ? t('club') : t(v.badge!.mode === 'r1' ? 'm1' : 'm5')))] : []), el('div', {}, `Lv ${v.level} ${v.name}`, v.club && el('span', { class: 'club' }, ` [${v.club}]`)));
    if (o.say) o.label.prepend(o.say);
  }
  if (all) for (const id of [...others.keys()]) if (!seen.has(id)) forget(id);
}

// ---------------------------------------------------------------- pesca con il magnete

const fishing: Fishing = new Fishing(scene, figureMat, {
  figure, sound, me, world: () => world, floor: (x, z) => ground!.height(x, z), magnet: () => lure(), act, send: (m) => net.send(m), toast: (k) => hud.toast(t(k)),
  caught(h) {
    const f = findType(h.type!);
    if (isNotable(f.rarity)) figure.cheer(); else { if (f.rarity === 'junk') figure.sigh(); sound.celebrate(f.rarity); }
    hud.toast(`${name(f.name)}${h.serial ? ` ${h.serial}` : ''}`);
  },
});

// ---------------------------------------------------------------- comandi

const touch: Touch = new Touch(canvas, {
  look: (dx, dy) => { look(dx * 2.2, dy * 2.2); },
  cast: () => { if (steady() && drive.id === null && !fishing.out) throwMagnet(); },
  coil: (dx, dy) => { if (me.tool === 'magnet' && fishing.out) fishing.pull(dx * 2.2, dy * 2.2); else if (me.tool === 'detector') guide(dx * 3.4, dy * 3.4); else look(dx * 1.1, dy * 1.1); },
  hold: (on) => { holding = on && drive.id === null && me.tool === 'detector' && playing; },
  dig: () => { if (steady()) void dig(); }, marker: () => { if (steady() && drive.id === null) mark(); }, menu: () => openPanel('menu'), chat: () => (hud.chat.hidden ? openChat() : hud.openChat(false)),
  torch: toggleTorch, battery: changeBattery, zoom: () => { zooming = !zooming && steady(); }, jump,
});
hud.root.append(touch.root);
/** Il giocatore ha il controllo del personaggio: nessuna schermata aperta. */
const steady = () => playing && !panels.current && hud.chat.hidden;
/** Si sta passando la piastra a mano, col mouse: mai in paese né con il detector in spalla. */
const searching = () => holding && !touch.on && drive.id === null && me.tool === 'detector' && !figure.shouldered && !hop.up && steady();

/** Pinpointer in uso: in ginocchio. Muovendosi, o con il tasto destro, la vista torna alle spalle. */
const probing = () => me.tool === 'pinpointer' && !touch.on && !orbiting && drive.id === null && !hop.up && steady() && figure.kneeling > (peer ? 0.5 : 0.93);
/** Scavo in prima persona: comincia al primo clic e dura fino al tasto destro, o finché non si cambia strumento. */
const spading = () => me.tool === 'digger' && !touch.on && drive.id === null && !hop.up && steady() && delving;
/** Pesca in prima persona: dal primo lancio fino al tasto destro. */
const angling = () => me.tool === 'magnet' && !touch.on && drive.id === null && !hop.up && steady() && delving;
/** Magnete equipaggiato, con i potenziamenti (nelle gare no). */
const lure = () => { const key = kit()?.magnet; return boosted(MAGNETS.find((m) => m.key === key) ?? MAGNETS[0], world.arena ? 0 : profile?.upgrades[key ?? ''] ?? 0); };
/** Uno strumento guidato a mano in prima persona: il mouse lo sposta, il puntatore non c'è. */
const handling = () => probing() || spading() || angling();

const pointer={x:0,y:0};
let orbiting=false, range=4.8, delving=false;
/** Punta dello strumento guidato a mano rispetto al giocatore: angolo dalla direzione dello sguardo e distanza. */
const tip={on:false,w:0,r:0.6};
function releaseMouse() {
  holding=orbiting=false;
  document.body.classList.remove('orbiting');
}
function track(e:MouseEvent) {
  const rect=canvas.getBoundingClientRect();
  pointer.x=(2*(e.clientX-rect.left)/rect.width-1)*rect.width/rect.height;
  pointer.y=1-2*(e.clientY-rect.top)/rect.height;
}
canvas.addEventListener('wheel',e=>{
  if(!steady()||touch.on)return;
  e.preventDefault();
  range=clamp(range*Math.exp(clamp(e.deltaY*(e.deltaMode?0.038:0.0013),-0.4,0.4)),1.6,10);
},{passive:false});
const tint=()=>{hud.chat.className=`chat ch-${channel.value||'global'}`;};
channel.addEventListener('change',tint);
function openChat(id?:number,n?:string): void {
  if(id && n) {peerId=id; peerName=n;}
  const old=channel.value, options:Channel[]=['global','local','club','party'];
  if(peerId) options.push('private');
  channel.replaceChildren(...options.map(c=>el('option',{value:c},t(c)+(c==='private'?' · '+peerName:''))));
  channel.value=id?'private':old||'global'; tint();
  keys.clear(); releaseMouse(); hud.openChat(true);
}
function openPanel(id: Parameters<Panels['open']>[0]): void { keys.clear(); holding = false; releaseMouse(); panels.open(id); }

canvas.addEventListener('pointerdown', () => { if (!hud.chat.hidden) hud.openChat(false); });
canvas.addEventListener('pointerdown', (e) => {
  if (!playing || touch.on || e.pointerType==='touch') return;
  sound.start();
  if(!steady()) return;
  if(!document.pointerLockElement)canvas.setPointerCapture(e.pointerId);
  track(e);
  if(e.button===2 || (e.ctrlKey && e.button===0)){
    orbiting=true; delving=false; fishing.drop(); document.body.classList.add('orbiting');return;
  }
  if(e.button===0 && drive.id===null){
    holding=true; still={x:e.clientX,y:e.clientY};
    if(me.tool==='digger' || (me.tool==='magnet' && (fishing.out || throwMagnet()))){
      if(me.tool==='digger')strike();
      delving=true;
      // il mouse non si ferma al bordo dello schermo mentre si guida lo strumento
      if(!document.pointerLockElement)void Promise.resolve(canvas.requestPointerLock?.()).catch(()=>{});
    }
  }
});
canvas.addEventListener('pointercancel',releaseMouse);
addEventListener('pointerup',e=>{if(!e.buttons)releaseMouse();else if(e.button===0)holding=false;else if(e.button===2){orbiting=false;document.body.classList.remove('orbiting');}});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function look(dx: number, dy: number): void { drive.looked = performance.now(); const k = 0.0022 * settings.sensitivity * (camera.fov / wide); me.yaw += dx * k; me.pitch = clamp(me.pitch + dy * k, -0.5, 1.35); }
/** La piastra segue la mano; la vista resta ferma. */
function guide(mx: number, my: number): void {
  const k = 0.0022 * 0.9 * settings.sensitivity, c = Math.cos(me.yaw), s = Math.sin(me.yaw), dx = mx * k, dz = -my * k;
  moveCoil(coil.x + dx * c + dz * s, coil.z - dx * s + dz * c);
}
addEventListener('pointermove', (e) => {
  if(e.pointerType==='touch')return;
  if(!steady()||touch.on)return;
  track(e);
  if(still && Math.hypot(e.clientX-still.x,e.clientY-still.y)>3)still=null;
  if(orbiting)look(e.movementX*1.6,e.movementY*1.6); else if(me.tool==='magnet' && fishing.out){if(holding)fishing.pull(e.movementX,e.movementY);} else if(tip.on)moveTip(e.movementX,e.movementY);
});
function toggleTorch(): void { void act('torch', { on: !profile?.torch }).then((r) => { if (r.ok) sound.torch(); }); }
function changeBattery(): void { if (profile?.charge) return hud.toast(t('e_charged')); void act('battery').then((r) => { if (r.ok) sound.click(); }); }
addEventListener('keydown', (e) => {
  if (!playing || !hud.chat.hidden) return;
  if(e.code==='KeyJ' && !e.repeat && panels.current==='quests'){panels.close();return;}
  if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && (!panels.current || panels.current === 'map')) {
    if (panels.current) panels.close(); else openPanel('map');
    return;
  }
  if (e.code === 'Escape' && panels.current) { panels.close(); return; }
  if (e.code === 'Tab') { e.preventDefault(); if (panels.current) panels.close(); else openPanel('menu'); return; }
  if (panels.current || e.repeat || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Space') { e.preventDefault(); if (drive.id !== null) keys.add('Space'); else jump(); return; }
  keys.add(e.code);
  if (e.code === 'Digit1') setTool('detector'); if (e.code === 'Digit2') setTool('digger'); if (e.code === 'Digit3') setTool('pinpointer'); if (e.code === 'Digit4') setTool('magnet');
  if (e.code === 'KeyF') toggleTorch(); if (e.code === 'KeyB') changeBattery(); if (e.code === 'KeyQ' && drive.id === null) e.shiftKey ? moveMarker() : mark();
  if (e.code === 'KeyZ') zooming = true;
  if (e.code === 'KeyE') void interact(); if (e.code === 'KeyX') void pickUp();
  if (e.code === 'KeyR') void coverHole(); if (e.code === 'KeyH') honk(); if (e.code === 'KeyC' && !e.altKey) callCaddy();
  if (e.code === 'KeyG') openPanel('guide'); if (e.code === 'KeyP') openPanel('profile'); if (e.code === 'KeyI') openPanel('inventory'); if (e.code === 'KeyJ') openPanel('quests');
  if (e.code === 'Enter') { e.preventDefault(); openChat(); }
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyZ') zooming = false; });
addEventListener('blur', () => { keys.clear(); releaseMouse(); zooming=false; });
addEventListener('resize', resize);

/** Ripremere lo strumento che si ha in mano lo ripone. */
function setTool(k: Tool): void { if (drive.id !== null) return; delving = false; fishing.drop(); if (me.tool === k) k = 'none'; me.tool = k; touch.setTool(k); sound.quiet(); pinValue = 0; hud.setTool(k); sound.click(); if (k === 'detector') restCoil(); }

/** Lancia dove si punta; se lì non c'è acqua lo dice e basta. */
function throwMagnet(): boolean { if (!matchHud.live(Date.now() + clockSkew)) return false; updateAim(); return fishing.cast(aim.x, aim.z); }

let digging = false;
/** Dove affonda la vanga: finché lavora la lama resta lì, anche se la mano si sposta. */
let bite: Vector3 | null = null, again = false;
/** Un clic, una scavata; quello dato mentre la vanga lavora parte appena è pronta. */
function strike(): void {
  if (digging) { again = true; return; }
  updateAim(); bite = aim.clone(); void dig();
}
function keepSpade(): void {
  if (bite && (!digging || me.tool !== 'digger' || !steady() || Math.hypot(bite.x - me.x, bite.z - me.z) > 2.4)) bite = null;
  if (bite) aim.copyFrom(bite);
}
async function dig(): Promise<boolean> {
  // in città la vanga resta ferma, senza spiegazioni
  if (inTown() || inVillage(world, aim.x, aim.z)) return false;
  if (digging || drive.id !== null || !matchHud.live(Date.now() + clockSkew)) return false;
  const start = performance.now(), { x, z } = aim, rest = () => Math.max(0, DIG_COOLDOWN - (performance.now() - start));
  digging = true; figure.dig(); hud.cool(DIG_COOLDOWN);
  // la buca si apre quando la pala affonda, non quando si alza
  await new Promise((ok) => setTimeout(ok, 300));
  sound.dig();
  const r = await act('dig', { x, z });
  setTimeout(() => { digging = false; bite = null; const more = again; again = false; if (more && spading()) strike(); }, r.ok ? rest() : 330);
  return r.ok;
}
function nearHole(): HoleView | null {
  let best: HoleView | null = null, d = 1.9;
  for (const h of ground?.holes.values() ?? []) if (h.open) { const k = Math.min(Math.hypot(h.x - aim.x, h.z - aim.z), Math.hypot(h.clod.x - aim.x, h.clod.z - aim.z)) + Math.hypot(h.x - me.x, h.z - me.z) * 0.3; if (k < d && Math.hypot(h.x - me.x, h.z - me.z) < 2.6) { d = k; best = h; } }
  return best;
}
function nearPlace(): PlaceId | null { for (const p of Object.keys(PLACES) as PlaceId[]) if (host.at(p) && (p !== 'ledger' || Math.hypot(PLACES[p].x - me.x, PLACES[p].z - me.z) < 1.6)) return p; return null; }
async function interact(): Promise<void> {
  if (matchHud.view?.state === 'over') { void act('matchQuit'); return; }
  if (drive.id !== null) { void act('park'); return; }
  const p = nearPlace();
  if (p) return openPanel(panelOf(p));
  const h = nearHole();
  if (!h && fallen()) return pickUp();
  if (!h) { const c = nearCaddy(); if (!world.arena && atKiosk(me)) openPanel('rental'); else if (c) await act('ride', { caddy: c.id }); return; }
  if (h.seen.length) {
    const r = await act('take', { item: h.seen[0].id, month });
    if(r.ok&&r.data.mark)hud.toast(describe(r.data.mark));
    if (r.ok) { const f = findType(r.data.type); if (isNotable(f.rarity)) figure.cheer(); else if (f.rarity === 'junk') figure.sigh(); if (r.data.match) hud.toast(name(f.name) + ' ' + r.data.serial); if (!isNotable(f.rarity)) sound.celebrate(f.rarity); if (f.rarity === 'junk') hud.add({ kind: 'find', at: host.now(), name: profile!.name, type: f.key, rarity: f.rarity }); }
  } else { const r = await act('sift', { hole: h.id }); if (r.ok) { sound.cover(); hud.toast(t(r.data.found ? 'clodFound' : 'emptyClod')); } }
}
/** Oggetto a terra a portata di mano. */
const fallen = () => (world.arena || drive.id !== null ? null : litter.near(me.x, me.z));
async function pickUp(): Promise<void> { const o = fallen(); if (o && (await act('pick', { id: o.id })).ok) { sound.cover(); hud.toast(t('picked', { n: litterName(o) })); } }
const nearCaddy = (): CaddyView | null => (world.arena ? null : fleet.near(me.x, me.z, profile?.id ?? 0));
/** Che posto tocca a chi sale. */
const boarding = (c: CaddyView): 'rideOn' | 'hopOn' | 'hopRoof' => c.by === null ? 'rideOn' : c.seats?.[0] != null ? 'hopRoof' : 'hopOn';
async function coverHole(): Promise<void> { if (drive.id !== null) return; const h = nearHole(); if (h && (await act('cover', { hole: h.id })).ok) sound.cover(); }

// ---------------------------------------------------------------- ciclo

function plateAt(x:number,z:number,actor:Figure){
  const q=coilPlane(x,z,(a,b)=>ground!.ride(a,b));
  actor.slopeX=q.sx;actor.slopeZ=q.sz;
  return new Vector3(x,q.y,z);
}
function moveCoil(x: number, z: number): void {
  let dx = x - me.x, dz = z - me.z;
  if(Math.hypot(dx,dz)<0.001){dx=Math.sin(me.yaw);dz=Math.cos(me.yaw);}
  // impugnata più lontano, rientra scorrendo invece di saltare
  const limit=holding?clamp(Math.hypot(coil.x-me.x,coil.z-me.z),1,1.15):1.15;
  const d=Math.hypot(dx,dz),r=clamp(d,0.45,limit);
  dx *= r / d; dz *= r / d;
  const to = { x: me.x + dx, z: me.z + dz };
  let p = slideCoil(world, trees, coil, to);
  // rimasta oltre un muro o un tronco mentre si cammina: riparte dal giocatore
  if (Math.hypot(p.x - me.x, p.z - me.z) > limit+0.001 || !clearLine(world, trees, me, p)) p = slideCoil(world, trees, me, to);
  const gap=Math.hypot(p.x-me.x,p.z-me.z);
  if(gap>limit)p=slideCoil(world,trees,me,{x:me.x+(p.x-me.x)*limit/gap,z:me.z+(p.z-me.z)*limit/gap});
  if(Math.hypot(p.x-me.x,p.z-me.z)>limit)p=slideCoil(world,trees,me,{x:me.x+dx*0.94,z:me.z+dz*0.94});
  coil.x = p.x; coil.z = p.z;
}
/** Tasto sinistro premuto: la piastra scorre ad arco fino al punto indicato dal cursore, alla velocità di un braccio. */
function sweep(dt: number, mx: number, mz: number): void {
  let x = coil.x + mx - me.x, z = coil.z + mz - me.z;
  // mentre la vista scende o risale il punto sotto il cursore scorre da solo: la piastra aspetta
  if (!touch.on && !orbiting && !still && peer > 0.9 && steady()) {
    const a = Math.atan2(x, z), r = Math.hypot(x, z), gx = aim.x - me.x, gz = aim.z - me.z, k = 1 - Math.exp(-dt * 13), most = 3 * dt;
    // davanti a sé, un po' oltre le spalle: con il cursore dietro i piedi il personaggio non si volta verso la visuale
    const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v)), now = wrap(a - me.yaw), to = wrap(Math.atan2(gx, gz) - me.yaw);
    const goal = Math.hypot(gx, gz) < 0.42 ? clamp(now, -1.35, 1.35) : clamp(Math.abs(to) > 2.5 ? Math.abs(to) * Math.sign(now || 1) : to, -1.35, 1.35), turn = goal - now, da = clamp(turn * k, -most, most), dr = clamp((clamp(Math.hypot(gx, gz), 0.45, 1) - r) * k, -most, most);
    x = Math.sin(a + da) * (r + dr); z = Math.cos(a + da) * (r + dr);
  }
  moveCoil(me.x + x, me.z + z);
}
/** Piastra appena impugnata, davanti al giocatore. */
function restCoil(): void {
  const p = slideCoil(world, trees, me, { x: me.x + Math.sin(me.yaw) * 1.1, z: me.z + Math.cos(me.yaw) * 1.1 });
  coil.x = coil.lastX = p.x; coil.z = coil.lastZ = p.z;
}

/** Posizione degli altri fra un messaggio e l'altro, una volta per fotogramma. */
function glide(o: Other, dt: number): void {
  if (o.beat === beat) return; o.beat = beat;
  const v = o.view, k = 1 - Math.exp(-dt * 9), ox = o.x, oz = o.z;
  o.x += (v.x - o.x) * k; o.z += (v.z - o.z) * k; o.yaw += Math.atan2(Math.sin(v.yaw - o.yaw), Math.cos(v.yaw - o.yaw)) * k;
  o.speed += ((dt > 0 ? Math.hypot(o.x - ox, o.z - oz) / dt : 0) - o.speed) * 0.2;
}
let beat = 0;
/** Passeggero: si va dove porta chi guida; fermo se alla guida non c'è nessuno. */
function carryMe(dt: number): void {
  const v = fleet.carts.get(drive.id!)?.view; if (!v) return;
  const o = v.by === null ? undefined : others.get(v.by), before = me.body; if (o) glide(o, dt);
  me.x = o?.x ?? v.x; me.z = o?.z ?? v.z; me.body = o?.yaw ?? v.yaw; me.speed = o?.speed ?? 0; me.vx = me.vz = 0; drive.v = me.speed;
  me.yaw += Math.atan2(Math.sin(me.body - before), Math.cos(me.body - before)) * 0.8;
  if (performance.now() - drive.looked > 900 && me.speed > 1) me.yaw += Math.atan2(Math.sin(me.body - me.yaw), Math.cos(me.body - me.yaw)) * (1 - Math.exp(-dt * 2.6));
  sound.drive(me.speed / CADDY.top); hud.ride(Math.round(me.speed * 3.6));
}
/** Guida: gas, freno e sterzo; la visuale segue il muso, salvo mentre ci si guarda attorno. */
function driveMe(dt: number, gas: number, steer: number): void {
  const before = me.body, now = performance.now(), hand = keys.has('Space') || touch.run, wet = trial.preview?.kind === 'snow' || air.snow > 0.25 ? 0.5 : weather === 'rain' ? 0.76 : 1;
  wheels.step(world, trees, me, dt, { gas, steer, hand, grip: wet });
  if (wheels.hit > 1.2 && now - drive.bumped > 350) { drive.bumped = now; sound.bump(Math.min(1.3, wheels.hit / 5)); }
  drive.v = wheels.along(me.body); me.yaw += (me.body - before) * 0.8;
  // la visuale guarda un po' verso dove si sta andando davvero: in derapata si vede l'uscita della curva
  if (now - drive.looked > 900 && wheels.speed > 1) { const drift = drive.v > 1 ? Math.atan2(wheels.vx * Math.cos(me.body) - wheels.vz * Math.sin(me.body), drive.v) * 0.4 : 0, to = me.body + clamp(drift, -0.4, 0.4); me.yaw += Math.atan2(Math.sin(to - me.yaw), Math.cos(to - me.yaw)) * (1 - Math.exp(-dt * 2.6)); }
  const rub = Math.min(1, wheels.skid / 4); sound.skid(rub);
  if (rub > 0.12 && wheels.speed > 1) {
    tracks.skid(me.x, me.z, me.body, Math.atan2(wheels.vx, wheels.vz));
    if ((drive.dust -= dt) < 0) { drive.dust = 0.07; const e = Math.random() < 0.5 ? -0.5 : 0.5, x = me.x + Math.cos(me.body) * e - Math.sin(me.body) * 0.7, z = me.z - Math.sin(me.body) * e - Math.cos(me.body) * 0.7, y = floorAt(world, x, z); dirt.burst(new Vector3(x, y, z), y, 1 + Math.round(rub * 2), new Vector3(wheels.vx * 0.35, 0.3 * rub, wheels.vz * 0.35)); }
  }
  me.speed = wheels.speed;
  sound.drive(me.speed / CADDY.top); { const v = fleet.carts.get(drive.id!)?.view; hud.ride(Math.round(me.speed * 3.6), v?.until ? remains(v.until - host.now(), Infinity) : ''); }
}

/** Fiasco è solido: camminando ci si ferma contro, di corsa lo si manda a terra. Da sdraiato si scavalca saltando. */
function bumpDrunk(p: { x: number; z: number }): { x: number; z: number } {
  const { k } = drunk, R = 0.5; let { x, z } = p, hit = false;
  if (world.arena || !k.shown || (k.low && hop.y > 0.25)) return p;
  for (const b of k.solid) {
    const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) || 1e-6; if (d >= R) continue;
    const into = -(me.vx * dx + me.vz * dz) / d; hit = true;
    if (into > 2.8) shoveDrunk(-dx, -dz); else if (into > 0.7 && !k.low && performance.now() - drunk.bumped > 2500) { drunk.bumped = performance.now(); k.nudge(); }
    x = b.x + (dx / d) * R; z = b.z + (dz / d) * R;
  }
  return hit ? collide(world, trees, x, z) : p;
}
function shoveDrunk(x: number, z: number, far?: number): void {
  if (!drunk.k.knock(x, z, far)) return;
  sound.bump(0.7); drunkSays('drunkOuch'); if (!drunk.stroll?.mine) net.send({ t: 'shove', x, z });
}
function drunkSays(key: 'drunkOuch' | 'drunkSlip' | 'drunkToast' | 'drunkWake'): void {
  drunk.label.querySelector('.say')?.remove(); const say = el('div', { class: 'say' }, t(key)); drunk.label.prepend(say); setTimeout(() => say.remove(), 3500);
}
function updateMe(dt: number): void {
  // prima del via e a tempo scaduto si resta fermi al proprio posto
  const free = steady() && matchHud.live(Date.now() + clockSkew);
  let fx = 0, fz = 0;
  if (free && !fishing.out) { if (keys.has('KeyW') || keys.has('ArrowUp')) fz++; if (keys.has('KeyS') || keys.has('ArrowDown')) fz--; if (keys.has('KeyD') || keys.has('ArrowRight')) fx++; if (keys.has('KeyA') || keys.has('ArrowLeft')) fx--; }
  if (free && touch.on && !fishing.out && (touch.x || touch.y)) { fx = touch.x; fz = touch.y; }
  if (drive.id !== null && drive.seat) return carryMe(dt);
  if (drive.id !== null) return driveMe(dt, clamp(fz, -1, 1), clamp(fx, -1, 1));
  const run = touch.run || keys.has('ShiftLeft') || keys.has('ShiftRight'), l = Math.max(1, Math.hypot(fx, fz));
  // con il detector in mano si cammina piano: la piastra deve coprire il terreno
  const max = run ? 4.6 : holding && me.tool === 'detector' ? 0.85 : delving && !run ? 1.3 : me.tool === 'detector' && !inVillage(world, me.x, me.z) ? 1.15 : 2.4;
  const c = Math.cos(me.yaw), s = Math.sin(me.yaw), tx = ((fx * c + fz * s) / l) * max, tz = ((-fx * s + fz * c) / l) * max, k = 1 - Math.exp(-dt * 10);
  me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k;
  const px = me.x, pz = me.z, p = collide(world, trees, me.x + me.vx * dt, me.z + me.vz * dt);
  const q = bumpDrunk(p); me.x = q.x; me.z = q.z;
  me.speed = dt > 0 ? Math.hypot(me.x - px, me.z - pz) / dt : 0;
  const moving = me.speed > 0.15;
  // il corpo si gira verso dove si va e cammina sempre dritto; solo guidando la piastra in prima persona si può andare di lato
  const side=Math.atan2(coil.x-me.x,coil.z-me.z), ahead=moving?me.yaw:me.body, twist=Math.atan2(Math.sin(side-ahead),Math.cos(side-ahead));
  // con la piastra in mano il busto resta fermo e accompagna solo le passate larghe
  const face=holding && me.tool==='detector' && !figure.shouldered?side-clamp(twist,-0.75,0.75)
    :bite?Math.atan2(bite.x-me.x,bite.z-me.z)
    :fishing.spot?Math.atan2(fishing.spot.x-me.x,fishing.spot.z-me.z)
    :delving&&(spading()||angling())?me.yaw+tip.w
    :moving?Math.atan2(me.vx,me.vz)
    :me.tool!=='detector'&&me.tool!=='none'&&!orbiting?Math.atan2(aim.x-me.x,aim.z-me.z):me.body;
  me.body += Math.atan2(Math.sin(face - me.body), Math.cos(face - me.body)) * (1 - Math.exp(-dt * 11));

  if (me.tool !== 'detector') return;
  if (holding) sweep(dt, me.x - px, me.z - pz);
  else if (moving && !run) {
    coil.phase += (dt * Math.PI * 2) / 1.5;
    // girandosi la piastra fa il giro attorno al corpo, senza passarci attraverso
    const now = Math.atan2(coil.x - me.x, coil.z - me.z), to = me.body + Math.sin(coil.phase) * 0.72 - now, q = 1 - Math.exp(-dt * 16), a = now + Math.atan2(Math.sin(to), Math.cos(to)) * q, r = Math.hypot(coil.x - me.x, coil.z - me.z);
    moveCoil(me.x + Math.sin(a) * (r + (1.15 - r) * q), me.z + Math.cos(a) * (r + (1.15 - r) * q));
  } else {
    // da fermi la piastra resta dov'è, ma torna davanti se ci si gira
    const off = Math.atan2(coil.x - me.x, coil.z - me.z) - me.body, d = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(d) > 1.1 || run) moveCoil(me.x + Math.sin(me.body + clamp(d, -1, 1)) * 1.1, me.z + Math.cos(me.body + clamp(d, -1, 1)) * 1.1);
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
  net.send({ t: 'coil', p,manual:holding && Math.hypot(coil.x-me.x,coil.z-me.z)<1.03 });
}

const pivot = new Vector3(), want = new Vector3(), ray = new Vector3();
let dist = 4.8;
function updateCamera(dt: number): void {
  const y = floorAt(world, me.x, me.z);
  const pin = probing(), spade = spading(), rod = angling(), near = pin || spade || rod || searching();
  if (drive.id !== null) delving = false;
  guideTip(dt, near && !searching() && !(rod && fishing.out));
  // con la corda in acqua lo sguardo la segue
  const spot = rod ? fishing.spot : null;
  if (spot) { const a = Math.atan2(spot.x - me.x, spot.z - me.z) - me.yaw; me.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 6)); }
  if (document.pointerLockElement && !spade && !rod) document.exitPointerLock();
  if (near) {
    const [f, h, p, turn] = pin ? [0.26, 1.08, 1.06, 0] : spade ? [0.3, 1.12, 1.08, 0] : rod ? [0.16, 1.36, fishing.out && !spot ? 0.12 : clamp(Math.atan2(1.4, Math.hypot((spot ?? aim).x - me.x, (spot ?? aim).z - me.z)) + 0.06, 0.24, 0.8), 0] : [0.2, 1.18, 1.06, 0], k = peer ? 1 - Math.exp(-dt * 10) : 1;
    eye.f += (f - eye.f) * k; eye.h += (h - eye.h) * k; eye.p += (p - eye.p) * k; eye.a += (turn - eye.a) * k;
  }
  // in prima persona la mano guida l'asta: il puntatore sparisce
  document.body.classList.toggle('steering', near);
  if (!steady() || near) zooming = false;
  peer = clamp(peer + (near ? dt : -dt) / 0.32, 0, 1);
  zoom += ((zooming ? 1 : 0) - zoom) * (1 - Math.exp(-dt * 9));
  const lean = peer * peer * (3 - 2 * peer);
  camera.fov = (wide + (Math.max(wide, 1.18) - wide) * lean) * (1 - 0.63 * zoom);
  const c = Math.cos(me.yaw), s = Math.sin(me.yaw), cp = Math.cos(me.pitch), sp = Math.sin(me.pitch);
  // sullo schermo in verticale il personaggio resta più al centro
  let side=0, goal=drive.id!==null?Math.max(4,range+1):range, high=drive.id!==null?(drive.seat===2?2.3:1.55):0.84+zoom*0.44;
  // con lo zoom la vista passa agli occhi del personaggio, che così non copre nulla
  side *= 1 - zoom;
  dist += ((zooming ? 0.2 : goal) - dist) * (1 - Math.exp(-dt * (zooming ? 11 : 7)));
  pivot.set(me.x + c * side, y + high + hop.y * 0.7, me.z - s * side);
  ray.set(s * cp, -sp, c * cp);
  let d = dist;
  for (let k = 0.15; k <= dist; k += 0.1) {
    const x = pivot.x - ray.x * k, z = pivot.z - ray.z * k, h = pivot.y - ray.y * k;
    const wall = trees.boxes(x, z).some((b) => b.x1 - b.x0 + b.z1 - b.z0 > 4.5 && x > b.x0 - 0.12 && x < b.x1 + 0.12 && z > b.z0 - 0.12 && z < b.z1 + 0.12 && h < y + 3.4);
    const roof = !world.arena && x > -9 && x < 9 && z > 8 && z < 18 && h > 2.95 && me.z > 8;
    // la gronda della stazione non deve coprire la vista di chi guida
    const eave = drive.id !== null && x > -10 && x < 10 && z > 6.4 && z < 19.6 && h > 2.8;
    // sotto la tettoia dei caddy la vista resta sotto le travi
    const under = (b: { x: number; z: number }) => b.x > CANOPY.x0 && b.x < CANOPY.x1 && b.z > CANOPY.z0 && b.z < CANOPY.z1, canopy = !world.arena && h > 2.95 && under({ x, z }) && under(me);
    // dentro il magazzino e la Hall of Fame la vista resta sotto il soffitto e non attraversa la facciata
    const indoors = !world.arena && z < -6.8 && HALLS.some((b) => x > b.x0 - 0.1 && x < b.x1 + 0.1 && z > b.z0 && z < b.z1 + 0.1 && (h > (b === WAREHOUSE ? 3 : 3.9) || (z > b.z1 - 0.4 && (h > (b === WAREHOUSE ? 2.4 : 3) || Math.abs(x - (b.x0 + b.x1) / 2) > doorOf(b) - 0.1))));
    // il muro fra le due sale: si passa con lo sguardo solo dall'arco
    const between = !world.arena && x > MUSEUM.x1 - 0.42 && x < MUSEUM.x1 + 0.42 && z > MUSEUM.z0 && z < WING.z1 && h < 5 && (h > ARCH.h - 0.12 || Math.abs(z - ARCH.z) > ARCH.half - 0.1);
    const statue=!world.arena && Math.hypot(x,z)<0.9 && h<3.1;
    if (wall || indoors || between || roof || eave || canopy || statue || h < heightAt(world, x, z) + 0.12) { d = Math.max(0.15, k - 0.12); break; }
  }
  camera.position.set(pivot.x - ray.x * d, pivot.y - ray.y * d, pivot.z - ray.z * d);
  camera.rotation.set(me.pitch, me.yaw, 0);
  if (!lean) return;
  // dagli occhi, chini in avanti: in basso i piedi, al centro la piastra; nel tragitto si passa sopra la testa
  want.set(me.x + Math.sin(me.yaw + eye.a) * eye.f, y + eye.h, me.z + Math.cos(me.yaw + eye.a) * eye.f);
  Vector3.LerpToRef(camera.position, want, lean, camera.position);
  camera.position.y += Math.sin(lean * Math.PI) * 0.45;
  camera.rotation.x = me.pitch + (eye.p - me.pitch) * lean; camera.rotation.y = me.yaw + eye.a * lean;
}

/** Quanto si può spostare di lato lo strumento prima che si giri anche lo sguardo, e fin dove arriva il braccio. */
const bounds = () => me.tool === 'pinpointer' ? { w: 0.85, near: 0.3, far: 1.3 } : me.tool === 'magnet' ? { w: 0.4, near: 1.3, far: lure().rope } : { w: 0.45, near: 0.45, far: 1.1 };
/** La punta segue la mano. */
function moveTip(mx: number, my: number): void {
  const k = (me.tool === 'magnet' ? 0.0085 : 0.0019) * settings.sensitivity, b = bounds(), x = Math.sin(tip.w) * tip.r + mx * k, z = Math.max(0.15, Math.cos(tip.w) * tip.r - my * k);
  tip.w = clamp(Math.atan2(x, z), -1.2, 1.2); tip.r = clamp(Math.hypot(x, z), b.near, b.far);
}
/** Entra ed esce dalla guida a mano; oltre il limite laterale si gira lo sguardo, e la punta resta dov'è nel mondo. */
function guideTip(dt: number, on: boolean): void {
  const b = bounds();
  if (on && !tip.on) { const a = Math.atan2(aim.x - me.x, aim.z - me.z) - me.yaw; tip.w = Math.atan2(Math.sin(a), Math.cos(a)); tip.r = clamp(Math.hypot(aim.x - me.x, aim.z - me.z), b.near, b.far); }
  tip.on = on;
  if (!on) return;
  // senza il blocco del mouse il puntatore nascosto può arrivare al bordo dello schermo: lì si continua a girare
  const wide = innerWidth / innerHeight, side = Math.abs(pointer.x) > wide * 0.95 ? Math.sign(pointer.x) : 0;
  if (side && !bite && !document.pointerLockElement && tip.w * side > b.w * 0.9) tip.w += side * dt * 1.6;
  const over = (tip.w - clamp(tip.w, -b.w, b.w)) * (1 - Math.exp(-dt * 9));
  me.yaw += over; tip.w -= over;
}

/** Terreno, oppure pelo dell'acqua per chi lancia il magnete. */
const surface = (x: number, z: number): number => { const y = ground!.height(x, z); return me.tool === 'magnet' ? Math.max(y, waterAt(world, x, z) ?? -99) : y; };
/** Punto del suolo sotto il mirino, dentro la portata del braccio. */
function updateAim(): void {
  if (tip.on) {
    aim.set(me.x + Math.sin(me.yaw + tip.w) * tip.r, 0, me.z + Math.cos(me.yaw + tip.w) * tip.r); aim.y = surface(aim.x, aim.z); onClod = false;
    if (me.tool === 'pinpointer') for (const h of ground!.holes.values()) if (h.open && Math.hypot(h.clod.x - aim.x, h.clod.z - aim.z) < 0.24) { onClod = true; aim.y = heightAt(world, aim.x, aim.z) + 0.1; }
    return;
  }
  const p=camera.position,cp=Math.cos(camera.rotation.x),sp=Math.sin(camera.rotation.x),s=Math.sin(me.yaw),c=Math.cos(me.yaw);
  const lens=touch.on||orbiting?0:Math.tan(camera.fov/2),right=pointer.x*lens,up=pointer.y*lens;
  const dx=s*(cp+up*sp)+right*c, dz=c*(cp+up*sp)-right*s, dy=-sp+up*cp;
  let hit = false; onClod = false;
  const cast = me.tool === 'magnet';
  for (let k = 0.5; k < dist+(cast?16:4); k += cast?0.06:0.025) {
    const x = p.x + dx * k, y = p.y + dy * k, z = p.z + dz * k;
    if (me.tool === 'pinpointer') for (const h of ground!.holes.values()) if (h.open && Math.hypot(h.clod.x - x, h.clod.z - z) < 0.24 && y < heightAt(world, x, z) + 0.16) onClod = true;
    if (onClod || y <= surface(x, z)) { aim.set(x, y, z); hit = true; break; }
  }
  if (!hit) aim.set(me.x + Math.sin(me.yaw) * 1.6, 0, me.z + Math.cos(me.yaw) * 1.6);
  let ax = aim.x - me.x, az = aim.z - me.z, d = Math.hypot(ax, az);
  if (me.tool === 'pinpointer' && peer) {
    // in ginocchio si tasta davanti a sé: con il cursore sui piedi o più indietro il personaggio non si volta
    const to = Math.atan2(ax, az) - me.yaw, w = Math.atan2(Math.sin(to), Math.cos(to)), a = me.yaw + (d < 0.2 ? 0 : clamp(Math.abs(w) > 2.5 ? 0 : w, -1.1, 1.1));
    if (d < 0.2 || Math.abs(w) > 1.1) { d = Math.max(d, 0.001); ax = Math.sin(a) * d; az = Math.cos(a) * d; aim.x = me.x + ax; aim.z = me.z + az; hit = false; }
  }
  // camminando il pinpointer sta davanti al corpo
  if (me.tool === 'pinpointer' && me.speed > 0.35) { d = 0.6; ax = Math.sin(me.body) * d; az = Math.cos(me.body) * d; aim.x = me.x + ax; aim.z = me.z + az; hit = false; }
  const r = clamp(d, 0.4, me.tool === 'pinpointer' ? 0.66 : me.tool === 'digger' ? 1.1 : cast ? lure().rope : 2.2);
  if (Math.abs(d - r) > 0.001) { aim.x = me.x + (ax / (d || 1)) * r; aim.z = me.z + (az / (d || 1)) * r; hit = false; }
  if (!hit) aim.y = surface(aim.x, aim.z);
}

/** Promemoria a schermo: le due mappe più vicine. */
function goals(): Goal[] {
  const out: Goal[] = [], to = (p: { x: number; z: number; r: number }) => { const dx = p.x - me.x, dz = p.z - me.z; return { d: Math.max(0, Math.round(Math.hypot(dx, dz) - p.r)), turn: Math.atan2(dx, dz) - me.yaw }; };
  for (const { m, d, turn } of maps.map((m) => ({ m, ...to(m) })).sort((a, b) => a.d - b.d).slice(0, 2))
    out.push({ turn: d ? turn : null, text: m.step === 2 && !d ? t('g_mapHere') : t('g_map', { s: m.step + 1, d }) });
  return out;
}

const ring = (() => { const g = new Geo(1); g.jit = 0; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, b = ((i + 0.6) / 20) * 6.283; g.beam([Math.cos(a), 0, Math.sin(a)], [Math.cos(b), 0, Math.sin(b)], 0.07, 0xffe9b0, 0.03); } const m = new StandardMaterial('ring', scene); m.disableLighting = true; m.emissiveColor.set(1, 0.92, 0.7); const r = g.build('ring', scene, m); r.setEnabled(false); return r; })();

let last = performance.now(), lastMove = 0, lastProbe = 0, stepAt = 0;
function frame(): void {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now; film.time = (now / 1000) % 1000;
  if (!graphics.busy && sharpness.frame(dt)) sharpen();
  // le gare si giocano sempre di giorno e con il sereno
  if (trial.demo >= 0) {
    const elapsed = now - trial.demo, stage = Math.floor(elapsed / 15000);
    if (stage !== trial.stage) {
      trial.stage = stage;
      const preview = demoStage(elapsed);
      if (!preview) trial.demo = -1;
      previewWeather(preview);
    }
  }
  const serverNow = Date.now() + clockSkew, hour = world.arena && area ? 11 : gameHour(serverNow + trial.shift), sky: Weather = world.arena ? 'sun' : trial.preview?.kind ?? weather;
  const thunder = env.storm.update(serverNow, sky, trial.preview?.rate ?? 0, world.half, camera.position, camera.rotation.y, settings.softFlash);
  if (thunder && playing) sound.thunder(thunder.distance, thunder.delay, thunder.pan, thunder.power, sheltered(me.x, me.z));
  if (!ground) { if (month === '') { camera.rotation.y += dt * 0.02; } env.update(dt, hour, sky, camera.position, camera.position, 0, () => false); scene.render(); return; }
  beat++;
  if (playing){updateMe(dt);antiquity.update(net,world,trees,me,sky==='snow'||air.snow>.3)}
  if (drive.id !== null) { hop.y = hop.v = 0; hop.up = false; } else if (hop.up) { fly(hop, dt); if (!hop.up) sound.step(); }
  updateCamera(dt);
  if (!playing) { me.yaw += dt * 0.06; me.pitch = 0.12; }
  updateAim();
  keepSpade();

  ground.update(me.x, me.z);
  const riding = drive.id !== null, y = riding ? fleet.place(world, drive.id!, { x: me.x, z: me.z, yaw: me.body }, dt || 0.001, drive.seat ? undefined : { steer: wheels.wheel, locked: wheels.braking > 0.65 && wheels.skid > 0, vx: wheels.vx, vz: wheels.vz }) : floorAt(world, me.x, me.z), target = !playing || (riding) ? null : me.tool === 'detector' ? plateAt(coil.x,coil.z,figure) : me.tool === 'digger' && me.speed > 0.35 && !bite && !digging && !tip.on ? new Vector3(me.x + Math.sin(me.body) * 0.9, heightAt(world, me.x + Math.sin(me.body) * 0.9, me.z + Math.cos(me.body) * 0.9), me.z + Math.cos(me.body) * 0.9) : aim;
  const levels = profile && !world.arena ? profile.upgrades : {};
  const held = kit();
  gleam.t = (gleam.t + dt) % 6283;
  figure.levels = held ? { detector: levels[held.detector], digger: levels[held.digger], pinpointer: levels[held.pinpointer], magnet: levels[held.magnet] } : {};
  figure.town = playing && inVillage(world, me.x, me.z);
  figure.eyes = peer > 0.45; figure.bare = figure.eyes && me.tool === 'pinpointer' && probing();
  figure.torch = !!profile?.torch && !world.arena && !riding; figure.gaze = figure.torch ? gaze() : null;
  extras(dt);
  if (riding) seat(figure, dt, drive.id!, drive.seat, me.tool); else figure.pose(dt, me.x, y, me.z, me.body, me.speed, me.tool, target, false, hop.y);
  fleet.update(camera.position.x, camera.position.z, 1 - env.day, dt); clouds.update(dt); tagCaddies(); hud.setCart(world.arena ? 0 : profile?.caddies ?? 0, !!fleet.mine(profile?.id ?? 0));
  if (fishing.out && (!steady() || riding || me.tool !== 'magnet') && !panels.current) fishing.drop();
  fishing.update(dt, me.yaw);
  { const feet = playing && hop.y < 0.1 ? [new Vector3(me.x, y, me.z)] : []; if (figure.probe.live) feet.push(figure.probe.tip); if (me.tool === 'digger' && tip.on) feet.push(aim); under.update(dt, me.x, me.z, crawl, feet); }
  figure.setVisible(playing && (peer > 0 || Vector3.Distance(camera.position, pivot) > 0.7));
  // l'inventario ha un personaggio suo: quello nel mondo resta com'è
  const box = panels.stage?.isConnected ? panels.stage.getBoundingClientRect() : null, gear = kit();
  if (framed !== panels.current) { framed = panels.current; portrait.zoom = REST_ZOOM; portrait.turn = behind && framed === 'wear' ? BEHIND : 0; }
  if (panels.current !== 'inventory' && panels.current !== 'wear') portrait.hide(); else if (box?.width && profile && gear) portrait.show(dt, box, { body: profile.body, outfit: tryOutfit ?? profile.outfit, kit: gear, levels: figure.levels }, sharpness.ratio);
  const digger = kit()?.digger;
  const wetAim = me.tool === 'magnet' && !fishing.out && fishable(world, aim.x, aim.z);
  ring.setEnabled(playing && !riding && (me.tool === 'digger' || wetAim));
  if (ring.isEnabled()) { ring.position.set(aim.x, surface(aim.x, aim.z) + (wetAim ? 0.05 : 0.025), aim.z); const r = (DIGGERS.find((d) => d.key === digger) ?? DIGGERS[0]).radius; const radius = wetAim ? 0.3 + 0.03 * Math.sin(now / 260) : r * (1 + 0.025 * (levels[digger ?? ""] ?? 0)); ring.scaling.set(radius, 1, radius); }

  if (playing) {
    if (now - lastMove > 66) { lastMove = now; net.send({ t: 'move', x: +me.x.toFixed(3), z: +me.z.toFixed(3), yaw: +me.body.toFixed(3), tool: me.tool, ...(hop.up ? { up: true } : {}) }); }
    if (riding) sound.quiet(); else if (me.tool === 'detector' && (figure.shouldered || hop.up)) { sound.quiet(); coil.lastX = coil.x; coil.lastZ = coil.z; } else if (me.tool === 'detector' && !panels.current) sendCoil(now); else if (me.tool === 'detector') sound.quiet();
    if (!riding && me.tool === 'pinpointer' && now - lastProbe > 66 && !panels.current) { lastProbe = now; const p = figure.probe.live ? figure.probe.tip : aim; net.send({ t: 'probe', x: p.x, y: p.y - heightAt(world, p.x, p.z), z: p.z }); }
    if (!riding && me.tool === 'pinpointer' && !panels.current) hud.pin(pinValue, sound.pin(pinValue));
    if (me.tool === 'magnet') { const g = fishing.meter; hud.gauge(g.hooked ? t('gaugePull') : 'MAG', g.hooked); hud.pin(g.v, !g.hooked && fishing.wet && sound.pin(g.v)); }
    if (!riding && !hop.up && me.speed > 0.3 && figure.steps !== stepAt) { stepAt = figure.steps; sound.step(); }
    shortcuts.hidden = journal.hidden = mapButton.hidden = !!panels.current || !hud.chat.hidden;
    if (!mapButton.hidden && now - lastMap > 100) {
      drawMap(mini, host, world.arena ? 0 : 85, true,miniQuest);
      lastMap = now;
    }
    hud.drawTrace();
    hud.setGoals(goals());

    matchHud.update(serverNow);
    const place = nearPlace(), h = nearHole(), list: Prompt[] = [];
    const go = () => void interact();
    if (matchHud.view?.state === 'over') list.push({ key: 'E', label: t('backToTown'), run: go });
    else if (riding && drive.seat) list.push({ key: 'E', label: t('rideOff'), icon: ICONS.caddy, run: go });
    else if (riding) list.push({ key: 'E', label: t('rideOff'), icon: ICONS.caddy, run: go }, { key: 'H', label: t('horn'), run: honk }, { key: getLang() === 'it' ? 'Spazio' : 'Space', label: t('handbrake') });
    else if (place) list.push({ key: 'E', label: `${t('enter')}: ${t(panelOf(place) as 'tools')}`, run: go });
    else if (h) { list.push({ key: 'E', label: t(h.seen.length ? 'take' : 'sift'), run: go }); list.push({ key: 'R', label: t('cover'), icon: ICONS.cover, run: () => void coverHole() }); }
    else if (!world.arena && atKiosk(me)) list.push({ key: 'E', label: t('rentHere', { n: KEEPER_LOOKS.caddy.name }), icon: ICONS.caddy, run: go });
    else if (nearCaddy()) list.push({ key: 'E', label: t(boarding(nearCaddy()!)), icon: ICONS.caddy, run: go });
    const thing = riding ? null : fallen(); if (thing) list.push({ key: 'X', label: t('pickUp', { n: litterName(thing) }), run: () => void pickUp() });
    if (!riding && myFlag()) list.push({ key: '⇧Q', label: t('moveMarker'), icon: ICONS.flag, run: moveMarker }, { key: 'Q', label: t('unplant'), icon: ICONS.flag, run: mark });
    if (!riding && me.tool === 'digger' && !touch.on && !inVillage(world, aim.x, aim.z)) list.push({ key: getLang() === 'it' ? 'Clic' : 'Click', label: t('dig'), icon: ICONS.dig });
    if (!riding && me.tool === 'magnet' && !touch.on) {
      const click = getLang() === 'it' ? 'Clic' : 'Click';
      if (!fishing.out) { if (wetAim) list.push({ key: click, label: t('cast'), icon: ICONS.magnet }); }
      else if (fishing.wet) { list.push({ key: click, label: t('dragIt'), icon: ICONS.magnet }); list.push({ key: getLang() === 'it' ? 'Destro' : 'Right', label: t('reelIn') }); }
    }
    hud.setPrompts(panels.current ? [] : list);
  }

  // altri giocatori: moto continuo fra un aggiornamento e l'altro
  const lips = mouth.firstChild && playing && peer < 0.5 && zoom < 0.5 ? project(me.x, y + hop.y + (riding ? 2.05 : 1.58), me.z) : null;
  mouth.style.display = lips ? '' : 'none';
  if (lips) mouth.style.transform = `translate(${lips.x}px, ${lips.y}px) translate(-50%, -100%)`;
  if (!world.arena) { flags.update(world, Date.now() + clockSkew, profile?.id ?? 0, me.x, me.z, playing, project); litter.update(world, Date.now() + clockSkew, me.x, me.z, playing, project); }
  god.update(world, me.x, me.z, false, project);
  const vp = scene.getTransformMatrix(), W = canvas.clientWidth, H = canvas.clientHeight, view = camera.viewport.toGlobal(W, H);
  // i pezzi fini solo per i pochi più vicini
  const gap = (o: { x: number; z: number; f: Figure }) => Math.hypot(o.x - camera.position.x, o.z - camera.position.z) * (o.f.close ? 0.85 : 1), row = [...others.values()].map((o) => ({ f: o.f, d: gap(o) })).sort((a, b) => a.d - b.d);
  row.forEach(({ f, d }, i) => { f.close = d < 8 && i < 6; f.sparkle = d < 25; if (d > 30) f.lighten(); });
  // prima chi guida, poi i passeggeri: così siedono sul caddy già spostato
  for (const o of [...others.values()].sort((a, b) => (a.view.seat ?? 0) - (b.view.seat ?? 0))) {
    const v = o.view, k = 1 - Math.exp(-dt * 9); glide(o, dt);
    const cart = v.ride === undefined ? undefined : fleet.carts.get(v.ride);
    if (cart && v.seat) { const p = cart.root.position; o.x = p.x; o.z = p.z; o.yaw = cart.root.rotation.y; }
    const oy = floorAt(world, o.x, o.z);
    if (v.up && !o.up) leap(o.hop); o.up = !!v.up; fly(o.hop, dt);
    if (v.coil) { const c = plateAt(v.coil[0],v.coil[1],o.f); o.coil = o.coil ? Vector3.Lerp(o.coil, c, k) : c; } else o.coil = null;
    o.f.town = inVillage(world, o.x, o.z);
    if (v.ride !== undefined && cart) {
      if (!v.seat && v.ride !== drive.id) fleet.place(world, v.ride, { x: o.x, z: o.z, yaw: o.yaw }, dt || 0.001);
      seat(o.f, dt, v.ride, v.seat ?? 0, v.tool);
    } else if (Math.hypot(o.x - camera.position.x, o.z - camera.position.z) > 130) o.f.hide();
    else o.f.torch = v.torch, o.f.cord = lineOf(o), o.f.pose(dt, o.x, oy, o.z, o.yaw, o.speed, v.tool, (v.tool === 'detector' && o.coil) || ahead(o, v.tool === 'detector' ? 1.1 : 0.8), false, o.hop.y);
    const side = v.ride === undefined || v.seat === 2 ? 0 : v.seat ? 0.3 : -0.3;
    const s = Vector3.Project(new Vector3(o.x + side * Math.cos(o.yaw), oy + o.hop.y + (v.ride === undefined ? 1.55 : v.seat === 2 ? 2.95 : 2.1), o.z - side * Math.sin(o.yaw)), Matrix.IdentityReadOnly, vp, view), far = Math.hypot(o.x - camera.position.x, o.z - camera.position.z);
    const on = playing && s.z > 0 && s.z < 1 && far < 60;
    o.label.style.display = on ? '' : 'none';
    if (on) { o.label.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`; o.label.style.opacity = String(clamp(1.3 - far / 50, 0.25, 1)); }
  }

  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i]; b.t += dt;
    b.mat.alpha = Math.min(1, b.t * 3) * Math.max(0, 1 - Math.max(0, b.t - 5) / 3) * (settings.softFlash ? 0.16 : 0.42) * clamp(Math.hypot(b.m.position.x - me.x, b.m.position.z - me.z) / 9, 0.3, 1);
    if (b.t > 8) { b.m.dispose(); b.mat.dispose(); beams.splice(i, 1); }
  }

  // alla guida la luce è quella dei fari, accesi da soli con il buio
  const charge = profile?.charge ?? 0, lit = playing && (riding ? env.day < 0.45 : !!profile?.torch && !world.arena);
  // batteria agli sgoccioli: la luce cala e ogni tanto vacilla
  const weak = riding || charge > 0.08 ? 1 : (0.6 + (charge / 0.08) * 0.4) * (Math.sin(now / 90) * Math.sin(now / 371) > 0.72 ? 0.45 : 1);
  lamp.level += ((lit ? weak : 0) - lamp.level) * (1 - Math.exp(-dt * 26));
  if (lamp.level < 0.005) lamp.level = 0;
  // la torcia sta in mano e punta dove si guarda, vicino o lontano
  if (riding) env.torch.position.set(me.x + Math.sin(me.body) * 1.1, y + 0.75, me.z + Math.cos(me.body) * 1.1); else if (figure.lens) env.torch.position.copyFrom(figure.lens); else env.torch.position.set(me.x + Math.cos(me.yaw) * 0.22 + Math.sin(me.yaw) * 0.32, y + 1.05, me.z - Math.sin(me.yaw) * 0.22 + Math.cos(me.yaw) * 0.32);
  const look = riding ? new Vector3(me.x + Math.sin(me.body) * 9, y + 0.1, me.z + Math.cos(me.body) * 9)  : gaze();
  lamp.to.copyFrom(look).subtractInPlace(env.torch.position).normalize();
  Vector3.LerpToRef(lamp.dir, lamp.to, lamp.level > 0.05 ? 1 - Math.exp(-dt * 16) : 1, lamp.dir); lamp.dir.normalize();
  env.torch.direction.copyFrom(lamp.dir);
  rove(dt); otherTorches();
  env.update(dt, hour, sky, camera.position, new Vector3(me.x, y, me.z), lamp.level, (x, z) => { for (const h of ground!.holes.values()) if (Math.hypot(h.x - x, h.z - z) < 0.75 || Math.hypot(h.clod.x - x, h.clod.z - z) < 0.4) return true; return false; });
  // luce e fuoco dell'edificio in cui ci si trova
  const hearth = hearthAt(Date.now() + clockSkew + trial.shift), town = !world.arena && Math.hypot(me.x, me.z) < 75;
  fire.update(dt, hearth.lit, { x: Math.sin(env.weather.windDir) * env.weather.wind, z: Math.cos(env.weather.windDir) * env.weather.wind }, env.day, town);
  // un solo falò, che sta nel campeggio più vicino
  let camp: World['sites'][number] | null = null, near = 90;
  for (const s of world.sites) if (s.kind === 'camp') { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < near) { near = d; camp = s; } }
  if (camp) { const a = (camp.turn * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); bonfire.move([camp.x + PIT.x * c + PIT.z * s, camp.y + PIT.y, camp.z - PIT.x * s + PIT.z * c]); }
  bonfire.update(dt, true, { x: Math.sin(env.weather.windDir) * env.weather.wind, z: Math.cos(env.weather.windDir) * env.weather.wind }, env.day, !!camp);
  film.adapt(dt, env.day, air.snow, !world.arena && sheltered(me.x, me.z));
  env.indoor(me.x, me.z, fire.glow, camp && near < 40 ? { at: bonfire.place, glow: bonfire.glow } : null);
  // orme di chi si muove a terra
  if (playing && tracks.on) {
    if (riding && drive.seat) { /* i segni li lascia chi guida */ } else if (riding) tracks.drive('me', me.x, me.z, me.body); else if (hop.y < 0.03) tracks.walk('me', me.x, me.z, me.speed);
    for (const [id, o] of others) if (Math.hypot(o.x - me.x, o.z - me.z) < 70) { if (o.view.seat) continue; else if (o.view.ride !== undefined) tracks.drive(`p${id}`, o.x, o.z, o.yaw); else if (o.hop.y < 0.03) tracks.walk(`p${id}`, o.x, o.z, o.speed); }
    if (town) { for (const { k } of keepers) tracks.walk(k.id, k.x, k.z, 0.8); tracks.walk('drunk', drunk.k.x, drunk.k.z, 0.7); }
    wildlife.each((id, x, z) => tracks.walk(id, x, z, 3, 'paw'));
  }
  tracks.update(dt); dirt.update(dt);
  if (town) village.update(env.day);
  hall.update(net, me, world.arena, playing ? dt : 0);
  wildlife.update(world, trees, me.x, me.z, me.yaw, dt);
  for(const {statue,tag,rank} of champions) {
    const {x,z,h}=PODIUM[rank-1],near=town && Math.hypot(me.x-x,me.z-z)<16;
    statue.setVisible(near); if (near) { statue.close = Math.hypot(me.x-x,me.z-z)<8; statue.settle(); }
    const point=near && playing && me.z<-10.5 ? project(x,h+1.85,z) : null;
    tag.hidden=!point;
    if(point) tag.style.transform=`translate(${point.x}px,${point.y}px) translate(-50%,-100%)`;
  }
  for (const { k, label } of keepers) {
    const far = Math.hypot(me.x - k.x, me.z - k.z), here = !world.arena && far < 75, errand = k.id === 'dungeon' ? patrolAt(Date.now() + clockSkew) : hearth.errand?.who === k.id ? hearth.errand : null, floor = here ? floorAt(world, k.x, k.z) : 0;
    if (here) { k.update(dt, floor, far < 6 ? me : null, errand); k.near(far < 10); } else k.hide();
    const p = here && far < 14 && playing ? project(k.x, floor + k.top, k.z) : null;
    label.style.display = p ? '' : 'none';
    if (p) label.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }
  hud.setClock(hour, sky, env.day > 0.4);
  if (ufo.update(Date.now() + clockSkew, me.x, me.z, env.day, !world.arena)) sound.switchOff();
  const { wind, precip, precipType } = env.weather;
  sound.ambience({ wind, rain: precipType === 'rain' ? precip : 0, snow: precipType === 'snow', day: env.day, water: () => bankAt(me.x, me.z) }, hudTalking());
  graphics.draw(() => scene.render(), dt);
}
/** Metri dallo stagno o dal ruscello più vicino. */
function bankAt(x: number, z: number): number {
  let d = Infinity;
  for (const p of world.ponds) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - p.r);
  for (const s of world.streams) for (const p of s.pts) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - p.w);
  return Math.max(0, d);
}
/** Punto a terra davanti a un altro giocatore, dove tiene lo strumento. */
function ahead(o: Other, d: number): Vector3 { const x = o.x + Math.sin(o.yaw) * d, z = o.z + Math.cos(o.yaw) * d; return new Vector3(x, heightAt(world, x, z), z); }
/** Punto guardato, anche lontano: lì arriva il fascio della torcia. Se la visuale gira attorno al personaggio, il fascio resta davanti a lui. */
function gaze(): Vector3 {
  const off = Math.atan2(Math.sin(me.yaw - me.body), Math.cos(me.yaw - me.body)), wide = Math.abs(off);
  if (wide > 0.7) {
    const a = me.body + Math.sign(off) * Math.max(0, 1.4 - wide), x = me.x + Math.sin(a) * 6, z = me.z + Math.cos(a) * 6;
    return new Vector3(x, heightAt(world, x, z), z);
  }
  const cp = Math.cos(camera.rotation.x), dx = Math.sin(me.yaw) * cp, dy = -Math.sin(camera.rotation.x), dz = Math.cos(me.yaw) * cp, p = camera.position;
  let k = dist * (1 - peer) + 0.6;
  for (; k < 90; k += 0.08 + k * 0.02) if (p.y + dy * k <= heightAt(world, p.x + dx * k, p.z + dz * k)) break;
  return new Vector3(p.x + dx * k, p.y + dy * k, p.z + dz * k);
}
/** Fuori da muri e caddy; se va addosso a qualcuno fermo gli gira attorno. Chi guida lo travolge. */
function clearOfPeople(x: number, z: number): { x: number; z: number } {
  const out = (p: { x: number; z: number }, r: number): boolean => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1e-6; if (d >= r) return false; x = p.x + (dx / d) * r; z = p.z + (dz / d) * r; return true; };
  if (drive.id !== null && !drive.seat) { for (const e of caddyEnds({ x: me.x, z: me.z, yaw: me.body })) if (out(e, CADDY.r + 0.26) && me.speed > 1.5) shoveDrunk(Math.sin(me.body), Math.cos(me.body), 1.6); }
  else if (!drunk.k.low) out(me, 0.47);
  if (!drunk.k.low) for (const o of others.values()) if (o.view.ride === undefined) out(o, 0.47);
  return collide(world, trees, x, z, 0.25);
}
/** L'ubriacone in giro: con il buio accende la torcia e, passando accanto a un caddy, lo aggira. */
function rove(dt: number): void {
  const { k, label } = drunk;
  if (!world.arena && drunk.map !== world) { drunk.map = world; drunk.stroll = new Stroll(world); }
  const at = !world.arena && Math.hypot(me.x, me.z) < ROAM + 90 ? drunk.stroll!.where(Date.now() + clockSkew - k.lag * 1000) : null, far = at ? Math.hypot(at.x - me.x, at.z - me.z) : Infinity;
  if (at && far < 110) {
    k.torch = k.torch ? env.day < 0.5 : env.day < 0.4;
    k.update(dt, at, (x, z) => floorAt(world, x, z), far < 6 ? me : null, clearOfPeople); k.near(far < 10);
    // le battute vanno con le mosse del giro
    const line = at.act === 'fallF' && at.q > 1.4 ? 'drunkSlip' : at.act === 'toast' && at.q > 0.6 ? 'drunkToast' : at.act === 'doze' && at.q > 9.2 ? 'drunkWake' : '';
    if (line !== drunk.said) { drunk.said = line; if (line && far < 14) drunkSays(line); }
  } else { k.hide(); k.torch = false; }
  const p = far < 14 && playing ? project(k.x, floorAt(world, k.x, k.z) + k.tall, k.z) : null;
  label.style.display = p ? '' : 'none';
  if (p) label.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
}
/** Le torce e i fari dei tre più vicini, ubriacone compreso. */
function otherTorches(): void {
  const night = 1 - env.day, away = (p: { x: number; z: number }) => Math.hypot(p.x - me.x, p.z - me.z);
  const near = [...others.values()].filter((o) => o.view.ride !== undefined ? env.day < 0.45 && !o.view.seat && o.view.ride !== drive.id : o.view.torch).map((o) => ({ x: o.x, z: o.z, yaw: o.yaw, front: o.view.ride !== undefined ? 1.1 : 0.32, lens: () => o.f.lens, way: null as Vector3 | null }));
  if (drunk.k.torch) near.push({ x: drunk.k.x, z: drunk.k.z, yaw: drunk.k.yaw, front: 0.32, lens: () => drunk.k.lens, way: drunk.k.way });
  const shown = near.filter((o) => away(o) < 120).sort((a, b) => away(a) - away(b));
  torches.slice(1).forEach((b, i) => {
    const o = shown[i];
    if (!o) { b.p.w = 0; return; }
    const s = Math.sin(o.yaw), c = Math.cos(o.yaw), at = o.lens();
    if (at) b.p.set(at.x, at.y, at.z, night); else b.p.set(o.x + s * o.front, floorAt(world, o.x, o.z) + 1, o.z + c * o.front, night); if (o.way) b.d.set(o.way.x, o.way.y, o.way.z, 0); else b.d.set(s * 0.97, -0.2, c * 0.97, 0);
    holdBack(o, b.p);
  });
}
/** Personaggio seduto al volante. */
function seat(f: Figure, dt: number, id: number, at: number, tool: Tool): void { const c = fleet.seat(id, at); if (c) f.drive(dt, c.at, c.rider, SEATS[at], at, tool); }
/** Posizione sullo schermo di un punto del mondo; null se è alle spalle. */
function project(x: number, y: number, z: number): { x: number; y: number } | null {
  const p = Vector3.Project(new Vector3(x, y, z), Matrix.IdentityReadOnly, scene.getTransformMatrix(), camera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight));
  return p.z > 0 && p.z < 1 ? p : null;
}
const hudTalking = () => (pinValue > 0 && me.tool === 'pinpointer') || fishing.wet;
/** Magnete in acqua di un altro giocatore: si muove liscio fra un aggiornamento e l'altro. */
function lineOf(o: Other): Vector3 | null {
  const l = o.view.line;
  if (!l || o.view.tool !== 'magnet') { o.line = null; return null; }
  if (!o.line) o.f.cast();
  const to = new Vector3(l[0], ground!.height(l[0], l[1]) + 0.13, l[1]);
  return (o.line = o.line ? Vector3.Lerp(o.line, to, 0.12) : to);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.quiet(); keys.clear(); } });
engine.runRenderLoop(frame);
net.connect();

// solo per le prove automatiche nel browser: assente nella versione pubblicata
if (import.meta.env.VITE_DEBUG) Object.assign(window, { dc: { clouds, puff, callCaddy, flags, drunk, hall, sendChat, graphics, tracks, air, fishing, figure, me, coil, aim, god, touch, matchHud, account, settings, env, net, engine, scene, frame, setTool, moveCoil, fleet, drive, keys, camera, lamp, set zooming(v: boolean) { zooming = v; }, act, others, openPanel, panels, dig, interact, sharpness, get ground() { return ground; }, get world() { return world; }, get profile() { return profile; }, set weather(w: Weather) { weather = w; }, set skew(ms: number) { clockSkew = ms; }, set playing(v: boolean) { playing = v; } } });
