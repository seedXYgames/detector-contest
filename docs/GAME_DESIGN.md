# Detector Contest: stato del progetto

Cerchi con il metal detector su una mappa condivisa da tutti. Il primo del mese il paesaggio e i tesori cambiano, il villaggio resta.
Il documento di progetto completo è di Ivan; qui c'è ciò che la versione 0.1 realizza davvero.

## Cosa c'è (0.1)

- Mappa del mese di 240 × 240 m: 303 reperti e 260 rottami, un solo pezzo unico. Elenco pubblico nella stazione, posizioni segrete.
- Segnale simulato: ID da 0 a 99, tono di ferro e tono buono, profondità, terra rossa, orientamento del pezzo, ferro vicino, meteo.
- Scavo con buche vere, zolla, pinpointer, copertura; la chiazza scura svanisce in 5-10 minuti.
- Ogni pezzo può essere raccolto una volta sola, anche se due giocatori lo prendono insieme o la connessione cade.
- Villaggio con emporio, banco di prova, abiti con camerino, angolo Club, inventario del mese.
- Giorno e notte, sole, nuvole, vento, nebbia, pioggia, neve, torcia a batterie.
- Guida al segnale, zaino, ritrovamenti, Club, classifiche totale e mensile, chat, registro, celebrazione dei pezzi rari.

## Scelte da confermare

Punti lasciati aperti dal documento, decisi per poter provare il gioco. Quasi tutti sono numeri in `src/shared/catalog.ts`.

| Tema | Scelta attuale |
| --- | --- |
| Da dove viene il denaro | l'emporio compra i reperti |
| Punti | comune 5, non comune 12, raro 40, eccezionale 100, unico 250 |
| Metal detector | Grillo (iniziale), Tasso 180, Gufo 650 |
| Torcia | 15 minuti per batteria, 5 monete |
| Visuale | terza persona sopra la spalla; tasto sinistro premuto per guidare la piastra |
| Un giorno di gioco | 48 minuti reali |
| Cambio di mese | zaino, denaro, attrezzi e abiti restano |

## Cosa manca

- Dungeon: guerre tra Club, Ranked 1 contro 1 e 5 contro 5, rango. L'edificio c'è, il portone è chiuso.
- Mappa a grandezza piena, gradi nei Club, traguardi.
- Account SeedXY: oggi il personaggio è legato al browser (una chiave segreta salvata lì). Chi cancella i dati del browser lo perde.
- Comandi per telefono e tablet.
