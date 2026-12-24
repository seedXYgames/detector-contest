# DETECTOR CONTEST

<img src="public/logo.svg" alt="Detector Contest" width="420">

<a href="https://seedxygames.github.io/"><img src="https://seedxygames.github.io/assets/images/seedxy-card.png" alt="SeedXY Games" width="360"></a>

Gioco online di metal detector per browser: una mappa condivisa, tesori nuovi ogni mese, ogni pezzo si trova una volta sola.
[Stato del progetto e regole](docs/GAME_DESIGN.md)

[Catalogo dei modelli](docs/reperti.png) · [Anteprima degli equipaggiamenti](docs/equipaggiamento.png)

Trascina col tasto destro per ruotare la visuale, usa la rotella per avvicinarti e il sinistro per guidare la piastra o scavare.

Per iniziare parla con Ottone alla stazione. Apri **Missioni** con J o con il pulsante a destra. Da Tab trovi **Comunità** per amici e gruppi, e **Classifiche** per albo d’oro ed economia.

Stack: TypeScript · Babylon.js · Vite · WebGL2 per il gioco; Node.js · SQLite · WebSocket per il server.

## Giocare sul proprio computer

1. Node.js 22.13 o superiore.
2. `npm install`
3. `npm run build`
4. `npm start`: la pagina `http://localhost:8080` si apre da sola nel browser. Per provare in più persone, apri la pagina anche da un altro browser o in incognito: ogni browser ha il suo personaggio.

Durante lo sviluppo servono due terminali: `npm run dev:server` e `npm run dev` (pagina su `http://localhost:5173`).
Prima di pubblicare: `npm test` e `npm run typecheck`.

Con **M** apri e chiudi la mappa. A sud della fontana trovi il Magazzino a est e la Hall of Fame a ovest. Entra a piedi e premi **E**. Con **I** puoi equipaggiare gli strumenti nello zaino.

In chat `\help` elenca i comandi di prova, `\teleport` ti riporta in città fuori dalle gare e `\soldi` aggiunge 1.000.000.000 di monete.

Per le prove, in chat `\god` mostra tutti i pezzi sepolti, sul terreno e sulla mappa; `\gode` torna alla normalità. `\mappa` ti dà subito una mappa del tesoro. `\testaserver` fa entrare 100 giocatori simulati, senza grafica, che cercano, vendono, salgono di livello, fondano Club e si sfidano; `\testaservere` chiude la prova e toglie dal mondo ciò che hanno fatto. Funziona tutto da `localhost`; su un server online solo per i nomi in `GOD_PLAYERS`.
Per provare il Dungeon da soli bastano due finestre con personaggi diversi e `RANKED_MINUTES=1 npm start`.

## Metterlo online

A differenza degli altri giochi SeedXY, **GitHub Pages non basta**: il mondo è tenuto da un programma sempre acceso, con un disco che conserva i dati.
Serve quindi un servizio che esegua un container (o Node.js) con un volume permanente. Un solo processo serve sia la pagina sia la partita.

```
docker build -t detector-contest .
docker run -p 8080:8080 -v detector-data:/data detector-contest
```

Va avviata **una sola copia** del server per mondo: il file del database è bloccato in esclusiva, così un reperto non può essere raccolto due volte.
Davanti serve HTTPS (di solito lo fornisce il servizio di hosting).

| Variabile | Predefinito | A cosa serve |
| --- | --- | --- |
| `PORT` | `8080` | porta |
| `DATA_DIR` | `./data` (`/data` nel container) | database e copie di sicurezza (una al giorno, si tengono le ultime 7) |
| `DIST_DIR` | `./dist` | pagina compilata |
| `ALLOWED_ORIGINS` | vuoto | altri siti da cui si può giocare, separati da virgola |
| `WORLD_TZ` | `Europe/Rome` | fuso che decide quando comincia il mese |
| `RANKED_MINUTES` | `8` | durata delle Ranked, da 1 a 60 |
| `WAR_MINUTES` | `15` | durata delle guerre tra Club, da 1 a 60 |
| `GOD_PLAYERS` | vuoto | nomi utente SeedXY che possono usare `\god`, `\mappa` e `\testaserver`, separati da virgola |

`/health` risponde con il mese attivo e i giocatori collegati. Se la pagina è ospitata altrove, si compila con `VITE_SERVER_URL=wss://indirizzo/ws`.

### Account SeedXY

La pagina usa lo stesso accesso del sito (`seedxy-auth.js`). Il server verifica da sé il gettone Firebase del progetto `seedxy-games` e lega il personaggio all'account; se il sito non risponde si gioca con il personaggio del browser.
Il dominio su cui gira il gioco va aggiunto in Firebase, in Authentication › Settings › Authorized domains.

## Struttura

| Percorso | Contenuto |
| --- | --- |
| `src/shared/` | regole comuni a gioco e server: mappa del mese e terreni di gara, segnale, buche, catalogo, rango, traguardi, messaggi |
| `server/` | mondo condiviso: sepoltura, scavo, denaro, Club, Dungeon, account, classifiche, chat, archivio |
| `src/client/` | grafica, suoni, interfaccia, testi in italiano e in inglese |
| `src/main.ts` | ciclo di gioco e comandi |
| `tests/` | prove automatiche |

Dove sono sepolti i reperti lo sa solo il server: al browser arrivano il paesaggio e la risposta dello strumento, mai le posizioni.
