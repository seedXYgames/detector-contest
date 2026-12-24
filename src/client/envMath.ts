// Matematica pura dell'ambiente (colori del cielo, nebbia, calibrazione, chunk, LOD). Nessun Babylon:
// tutto qui è verificabile in node.
export interface WeatherState {
  cloud: number; // 0..1 copertura
  fog: number; // 0..1
  precip: number; // 0..1 intensità
  precipType: 'none' | 'rain' | 'snow';
  wind: number; // 0..1
  windDir: number; // radianti, direzione verso cui soffia
}
export interface SkyState {
  sunElevation: number; // radianti, negativa sotto l'orizzonte
  sunAzimuth: number;
  moonElevation: number;
  moonAzimuth: number;
  moonPhase: number; // 0..1 (0.5 piena)
  moonLight: number; // 0..1, già attenuata dalle nuvole
  starVisibility: number;
  ambient: number; // 0..1
  starSeed: number;
  tint: number;
}

export type RGB = [number, number, number];

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** Direzione unitaria da azimut (0 = +z nord, π/2 = +x est) ed elevazione. */
export function dirFromAzEl(az: number, el: number, out: RGB = [0, 0, 0]): RGB {
  const c = Math.cos(el);
  out[0] = Math.sin(az) * c;
  out[1] = Math.sin(el);
  out[2] = Math.cos(az) * c;
  return out;
}

// ---------------------------------------------------------------- cielo

export interface SkyPalette {
  zenith: RGB;
  horizon: RGB;
  /** Colore della nebbia di scena (legato all'orizzonte). */
  fog: RGB;
  cloud: RGB;
  cloudLit: RGB;
  sunGlow: RGB;
  sunGlowAmount: number;
  ambientColor: RGB;
  groundColor: RGB;
  ambientIntensity: number;
  /** Luce direzionale (luna oppure sole basso). */
  lightColor: RGB;
  lightIntensity: number;
  /** Direzione VERSO la sorgente. */
  lightDir: RGB;
  lightIsSun: boolean;
  /** 0 = giorno/crepuscolo, 1 = notte piena. */
  night: number;
}

export function makePalette(): SkyPalette {
  return {
    zenith: [0, 0, 0], horizon: [0, 0, 0], fog: [0, 0, 0], cloud: [0, 0, 0], cloudLit: [0, 0, 0], sunGlow: [0, 0, 0],
    sunGlowAmount: 0, ambientColor: [0, 0, 0], groundColor: [0, 0, 0], ambientIntensity: 0, lightColor: [0, 0, 0],
    lightIntensity: 0, lightDir: [0, 1, 0], lightIsSun: false, night: 1,
  };
}

// fermate per elevazione del sole (radianti): zenit, orizzonte
const STOPS: { e: number; z: RGB; h: RGB }[] = [
  { e: -0.34, z: [0.004, 0.006, 0.017], h: [0.011, 0.016, 0.032] },
  { e: -0.24, z: [0.010, 0.016, 0.046], h: [0.028, 0.042, 0.088] },
  { e: -0.15, z: [0.030, 0.050, 0.150], h: [0.120, 0.150, 0.300] },
  { e: -0.07, z: [0.090, 0.095, 0.290], h: [0.660, 0.300, 0.300] },
  { e: 0.02, z: [0.150, 0.210, 0.470], h: [0.960, 0.520, 0.230] },
  { e: 0.2, z: [0.200, 0.370, 0.680], h: [0.640, 0.730, 0.830] },
];

function lerp3(out: RGB, a: RGB, b: RGB, t: number): RGB {
  out[0] = mix(a[0], b[0], t); out[1] = mix(a[1], b[1], t); out[2] = mix(a[2], b[2], t);
  return out;
}
export const luma = (c: RGB) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

/** Intensità della luce emisferica a partire dalla luce ambientale naturale 0..1. */
export function ambientIntensity(ambient: number): number {
  return 0.03 + 0.92 * Math.pow(clamp01(ambient), 0.8);
}

export function skyColors(sky: SkyState, weather: WeatherState, out: SkyPalette = makePalette()): SkyPalette {
  const e = sky.sunElevation;
  let i = 0;
  while (i < STOPS.length - 2 && e > STOPS[i + 1].e) i++;
  const t = clamp01((e - STOPS[i].e) / (STOPS[i + 1].e - STOPS[i].e));
  lerp3(out.zenith, STOPS[i].z, STOPS[i + 1].z, t);
  lerp3(out.horizon, STOPS[i].h, STOPS[i + 1].h, t);
  const night = 1 - sstep(-0.3, -0.08, e);
  out.night = night;
  // tinta del seed: sposta leggermente il crepuscolo tra arancio e viola
  const tw = sstep(-0.2, -0.05, e) * (1 - sstep(0.05, 0.2, e));
  const tint = (sky.tint - 0.5) * 2;
  out.horizon[0] *= 1 + 0.12 * tint * tw; out.horizon[2] *= 1 - 0.25 * tint * tw;
  out.zenith[0] *= 1 - 0.2 * tint * tw; out.zenith[2] *= 1 + 0.1 * tint * tw;
  // chiaro di luna nel cielo notturno
  const moonUp = sstep(-0.03, 0.1, sky.moonElevation);
  const ml = sky.moonLight * moonUp * night;
  out.zenith[0] += 0.006 * ml; out.zenith[1] += 0.011 * ml; out.zenith[2] += 0.026 * ml;
  out.horizon[0] += 0.014 * ml; out.horizon[1] += 0.022 * ml; out.horizon[2] += 0.042 * ml;

  const cl = clamp01(weather.cloud);
  // nuvole: grigio legato alla luminosità del cielo, appena rischiarate dalla luna
  const skyL = luma(out.horizon) * 0.55 + luma(out.zenith) * 0.45;
  const cb = skyL * mix(0.9, 0.42, cl) + 0.004;
  out.cloud[0] = cb * 0.95 + 0.004 * ml; out.cloud[1] = cb * 0.98 + 0.006 * ml; out.cloud[2] = cb * 1.12 + 0.01 * ml;
  // bordi illuminati: dal sole al crepuscolo, dalla luna di notte
  const glowK = sstep(-0.2, -0.03, e) * (1 - sstep(0.1, 0.3, e));
  out.sunGlow[0] = 1.0; out.sunGlow[1] = mix(0.34, 0.62, sstep(-0.1, 0.1, e)); out.sunGlow[2] = mix(0.22, 0.3, sstep(-0.1, 0.1, e));
  out.sunGlowAmount = glowK * (1 - 0.8 * cl);
  out.cloudLit[0] = out.cloud[0] + 0.55 * glowK * (1 - 0.6 * cl) + 0.035 * ml;
  out.cloudLit[1] = out.cloud[1] + 0.26 * glowK * (1 - 0.6 * cl) + 0.045 * ml;
  out.cloudLit[2] = out.cloud[2] + 0.2 * glowK * (1 - 0.6 * cl) + 0.06 * ml;

  // nebbia: orizzonte mescolato alle nuvole e attenuato dalla copertura
  const fg = clamp01(weather.fog);
  const dim = mix(1, 0.5, cl * (1 - 0.5 * (1 - night)));
  for (let k = 0; k < 3; k++) {
    const base = mix(mix(out.horizon[k], out.zenith[k], 0.45) * 0.8, out.cloud[k], cl * 0.8) * dim;
    const grey = luma(out.horizon) * dim * 0.9 + 0.006 * ml;
    out.fog[k] = mix(mix(base, grey, fg * 0.6), [0.115, 0.186, 0.225][k] * (1 - 0.28 * cl), night * 0.88);
  }
  // l'orizzonte visibile sotto la coltre tende al colore delle nuvole
  for (let k = 0; k < 3; k++) out.horizon[k] = mix(out.horizon[k], out.cloud[k] * 1.15, cl * cl * 0.85);

  // ambiente
  const ai = ambientIntensity(sky.ambient);
  out.ambientIntensity = ai;
  const az = luma(out.zenith) + 1e-4, ah = luma(out.horizon) + 1e-4;
  for (let k = 0; k < 3; k++) {
    const c = (out.zenith[k] / az) * 0.55 + (out.horizon[k] / ah) * 0.45; // tinta normalizzata
    out.ambientColor[k] = mix(c, 1, 0.35 + 0.4 * cl);
    out.groundColor[k] = out.ambientColor[k] * 0.45;
  }
  // luce direzionale: sole basso oppure luna
  const sunI = sstep(-0.09, 0.06, e) * (1 - 0.8 * cl) * 0.85;
  const moonI = sky.moonLight * moonUp * 0.42;
  if (sunI >= moonI) {
    out.lightIsSun = true; out.lightIntensity = sunI;
    dirFromAzEl(sky.sunAzimuth, Math.max(0.16, e), out.lightDir);
    out.lightColor[0] = 1; out.lightColor[1] = mix(0.5, 0.86, sstep(-0.05, 0.2, e)); out.lightColor[2] = mix(0.34, 0.7, sstep(-0.05, 0.2, e));
  } else {
    out.lightIsSun = false; out.lightIntensity = moonI;
    dirFromAzEl(sky.moonAzimuth, Math.max(0.2, sky.moonElevation), out.lightDir);
    out.lightColor[0] = 0.52; out.lightColor[1] = 0.76; out.lightColor[2] = 0.9;
  }
  return out;
}

// ---------------------------------------------------------------- nebbia

/** Densità exp2 dovuta solo al meteo e alla foschia notturna (senza il limite della distanza di disegno). */
export function weatherFogDensity(weather: WeatherState, sky: SkyState): number {
  const night = 1 - sstep(-0.3, -0.08, sky.sunElevation);
  const f = clamp01(weather.fog);
  let d = 0.0011 + 0.0007 * night + 0.034 * Math.pow(f, 1.6);
  if (weather.precipType === 'rain') d += 0.0055 * clamp01(weather.precip);
  else if (weather.precipType === 'snow') d += 0.011 * clamp01(weather.precip);
  return d;
}

/** Hash intero deterministico → [0,1). */
export function hash3(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
