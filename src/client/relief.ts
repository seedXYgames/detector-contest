// Verso del rilievo. Le nostre mappe hanno il verde verso l'alto, ma nella scena mancina Babylon le legge al contrario: i mattoni sembravano buche.
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { on, whenTurned } from './effects';

const mats = new Set<StandardMaterial>();
const face = (m: StandardMaterial): void => { m.invertNormalMapX = m.invertNormalMapY = on.relief > 0; };
/** Da chiamare su ogni materiale con una mappa di rilievo. */
export function embossed(m: StandardMaterial): void { mats.add(m); m.onDisposeObservable.addOnce(() => mats.delete(m)); face(m); }
whenTurned('relief', () => mats.forEach(face));
