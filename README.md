# DETECTOR MANIA

<img src="public/logo.svg" alt="Detector Mania" width="420">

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

Con **M** apri e chiudi la mappa. A sud del monumento trovi il Magazzino a est e la Hall of Fame a ovest. Entra a piedi e premi **E**. Con **I** apri l’Inventario per gestire zaino ed equipaggiamento. Con **P** apri il Profilo per consultare le statistiche e ritirare i premi di carriera.

Trascina gli oggetti tra le caselle dello zaino. Il browser salva la disposizione di ogni scheda per personaggio. Trascina uno strumento equipaggiato su una riserva dello stesso tipo per scambiarli. Con **Q** pianti o togli un marker. Con **Maiusc + Q** sposti il tuo marker vicino nel punto mirato, senza rinnovarne la durata.

Nella chat del mondo libero scrivi `\meteo test` per vedere tre intensità di temporale e tre di neve, 15 secondi ciascuna. Con `\meteo temporale 3` o `\meteo neve 3` mantieni una singola intensità, da 1 a 3. Usa `\meteo auto` per tornare al meteo del server. La prova è locale. Per vedere il primo fulmine guarda verso il cielo davanti a te.

In chat `\help` elenca i comandi di prova, `\teleport` ti riporta in città fuori dalle gare e `\soldi` aggiunge 1.000.000.000 di monete.

Per le prove, in chat `\god` mostra tutti i pezzi sepolti, sul terreno e sulla mappa; `\gode` torna alla normalità. `\mappa` ti dà subito una mappa del tesoro. `\testaserver` fa entrare 100 giocatori simulati, senza grafica, che cercano, vendono, salgono di livello, fondano Club e si sfidano; `\testaservere` chiude la prova e toglie dal mondo ciò che hanno fatto. Funziona tutto da `localhost`; su un server online solo per i nomi in `GOD_PLAYERS`.
Per provare la League da soli bastano due finestre con personaggi diversi e `RANKED_MINUTES=1 npm start`.

## Hall of Fame

Due sale collegate da un arco, ciascuna con il proprio ingresso dalla piazza. Mostrano solo ciò che è successo davvero sul server.

- **Season attuale**: le venti tavole di rame alle pareti, una teca per ogni pezzo unico del mese (vuota, con il solo cuscino e la targhetta, finché nessuno lo trova), la classifica e i numeri della season.
- **Season passate**: podio e statistiche della season appena conclusa e una teca per ogni season con i suoi pezzi unici. Accanto alla season in corso si vede la prossima teca in allestimento.

## Cronache della valle

Ogni nuova mappa mensile conserva le tracce di tre popoli. La ricerca è facoltativa. Le venti tavole di rame sono condivise da tutto il server. Chi ne recupera una firma l’originale nella Hall of Fame e ottiene una replica nella collezione personale.

- In **Menu → Taccuino** filtra i tuoi ritrovamenti per cultura e tocca la carta per disegnare una rotta. Scegli se tenere la nota privata o condividerla con il Club.
- In **Hall of Fame → Season attuale** confronta i racconti e le figure. Le tavole scoperte si possono leggere in qualsiasi ordine. I tipi di reperto documentati dalla comunità rivelano il significato dei glifi.
- In **Calchi** scegli due impronte, ruotale e controlla il retro. Puoi copiare anche un pezzo esposto da un altro cercatore. Il presidente del Club può pubblicare una propria ipotesi e un calco senza divulgare i punti della carta.
- In **Mistero** deposita la risposta privata dalla Hall. Puoi cambiarla fino alla chiusura del mese. Solo se la comunità ha raccolto prove sufficienti vengono pubblicate la soluzione e la spiegazione, con un distintivo per chi ha risposto correttamente.

Il comando amministrativo `\reset` rigenera il terreno e archivia la mappa precedente. Conserva la storia del mese, le tavole scoperte e le risposte. Le annotazioni della vecchia carta restano separate. Le mappe create prima della versione 0.26.0 ricevono le cronache alla prima rigenerazione o al cambio di mese.

## Metterlo online

A differenza degli altri giochi SeedXY, **GitHub Pages non basta**: il mondo è tenuto da un programma sempre acceso, con un disco che conserva i dati.
Serve quindi un servizio che esegua un container (o Node.js) con un volume permanente. Un solo processo serve sia la pagina sia la partita.

```
docker build -t detector-mania .
docker run -p 8080:8080 -v detector-data:/data detector-mania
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
| `server/` | mondo condiviso: sepoltura, scavo, denaro, Club, League, account, classifiche, chat, archivio |
| `src/client/` | grafica, suoni, interfaccia, testi in italiano e in inglese |
| `src/main.ts` | ciclo di gioco e comandi |
| `tests/` | prove automatiche |

Dove sono sepolti i reperti lo sa solo il server: al browser arrivano il paesaggio e la risposta dello strumento, mai le posizioni.
