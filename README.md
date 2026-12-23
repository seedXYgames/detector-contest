# DETECTOR CONTEST

<a href="https://seedxygames.github.io/"><img src="https://seedxygames.github.io/assets/images/seedxy-card.png" alt="SeedXY Games" width="360"></a>

Nuovo gioco di SeedXY Games per browser. In sviluppo: per ora c'è solo la base tecnica con la schermata del titolo.
L'idea di gioco va descritta in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

Stack: TypeScript · Babylon.js · Vite · WebGL2, come gli altri giochi SeedXY.

## Avvio

1. Node.js 20 o superiore.
2. Nella cartella del progetto: `npm install`
3. `npm run dev` e apri `http://localhost:5173`
4. Versione definitiva: `npm run build`, poi `npm run preview` (`http://localhost:4173`).

## Struttura

| Cartella | Contenuto |
| --- | --- |
| `src/main.ts` | punto d'ingresso |
| `src/core/` | logica pura, senza DOM |
| `src/i18n/` | testi in italiano e in inglese |
| `src/ui/` | interfaccia e stile |
| `tests/` | test (`npm test`) |

## Pubblicazione

`npm run build` crea la cartella `dist/`, con percorsi relativi. Come per gli altri giochi, il suo contenuto va
nel branch `gh-pages`, che GitHub Pages serve su `https://seedxygames.github.io/detector-contest/`.
