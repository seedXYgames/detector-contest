// Archivio persistente: SQLite, con ogni transazione scritta su disco prima della conferma.
import { MAGNETS, MARKERS_START } from '../src/shared/catalog';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS lore (month TEXT PRIMARY KEY,story TEXT NOT NULL,land TEXT NOT NULL,closed INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS copper (month TEXT,n INTEGER,item TEXT UNIQUE,player INTEGER,byname TEXT,at INTEGER,PRIMARY KEY(month,n));
CREATE TABLE IF NOT EXISTS ballots(month TEXT,player INTEGER,choice INTEGER,badge INTEGER DEFAULT 0,PRIMARY KEY(month,player));
CREATE TABLE IF NOT EXISTS lore_reports(month TEXT,club INTEGER,byname TEXT,clubname TEXT,body TEXT,stamp TEXT,PRIMARY KEY(month,club));
CREATE TABLE IF NOT EXISTS journal(id INTEGER PRIMARY KEY,month TEXT,seed INTEGER,player INTEGER,club INTEGER,body TEXT,points TEXT,stamp TEXT);
CREATE INDEX IF NOT EXISTS journal_month ON journal(month,player);
CREATE TABLE IF NOT EXISTS impressions(item TEXT PRIMARY KEY,month TEXT,mark TEXT);
CREATE INDEX IF NOT EXISTS impressions_month ON impressions(month);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS friendships (sender INTEGER, recipient INTEGER, accepted INTEGER DEFAULT 0, PRIMARY KEY(sender,recipient));
CREATE INDEX IF NOT EXISTS friendships_to ON friendships(recipient);
CREATE TABLE IF NOT EXISTS career (player INTEGER PRIMARY KEY, tutorial INTEGER DEFAULT 0, milestone INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS podium (month TEXT, rank INTEGER, player INTEGER, name TEXT, points INTEGER, coins INTEGER, body TEXT, outfit TEXT, PRIMARY KEY(month,player), UNIQUE(month,rank));
CREATE INDEX IF NOT EXISTS medals ON podium(player,month);
CREATE TABLE IF NOT EXISTS club_scores (month TEXT, club INTEGER, name TEXT, points INTEGER, pieces INTEGER, PRIMARY KEY(month,club));
CREATE TABLE IF NOT EXISTS find_clubs (item TEXT PRIMARY KEY, club INTEGER);
CREATE TABLE IF NOT EXISTS worlds (
  month TEXT PRIMARY KEY, seed INTEGER NOT NULL, secret TEXT NOT NULL, generator INTEGER NOT NULL,
  prepared_at INTEGER NOT NULL, active_from INTEGER, closed_at INTEGER);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY, month TEXT NOT NULL, type TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, depth REAL NOT NULL,
  angle REAL NOT NULL, salt INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'buried' CHECK (state IN ('buried','wall','clod','seen','taken')),
  hole INTEGER, owner INTEGER, sold_at INTEGER);
CREATE INDEX IF NOT EXISTS items_month ON items (month, state);
CREATE INDEX IF NOT EXISTS items_owner ON items (owner, sold_at);
CREATE TABLE IF NOT EXISTS holes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, scoops TEXT NOT NULL,
  clod_x REAL NOT NULL, clod_z REAL NOT NULL, opened_by INTEGER NOT NULL, opened_at INTEGER NOT NULL,
  closed_at INTEGER, fade_until INTEGER, gone INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS caddies (
  month TEXT NOT NULL, id INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, yaw REAL NOT NULL,
  home_x REAL NOT NULL, home_z REAL NOT NULL, home_yaw REAL NOT NULL, PRIMARY KEY (month, id));
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT NOT NULL UNIQUE, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at INTEGER NOT NULL, body TEXT NOT NULL, money INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0,
  detector TEXT NOT NULL, digger TEXT NOT NULL, pinpointer TEXT NOT NULL,
  batteries INTEGER NOT NULL DEFAULT 0, charge REAL NOT NULL DEFAULT 1, torch INTEGER NOT NULL DEFAULT 0,
  outfit TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL);
CREATE TABLE IF NOT EXISTS upgrades (player INTEGER NOT NULL, key TEXT NOT NULL, level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 9), PRIMARY KEY(player,key));
CREATE TABLE IF NOT EXISTS stored_tools (player INTEGER NOT NULL, key TEXT NOT NULL, PRIMARY KEY (player, key));
CREATE TABLE IF NOT EXISTS owned (player INTEGER NOT NULL, key TEXT NOT NULL, PRIMARY KEY (player, key));
CREATE TABLE IF NOT EXISTS finds (
  item TEXT PRIMARY KEY, month TEXT NOT NULL, player INTEGER NOT NULL, type TEXT NOT NULL, at INTEGER NOT NULL,
  points INTEGER NOT NULL, xp INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS finds_player ON finds (player, at);
CREATE INDEX IF NOT EXISTS finds_month ON finds (month, at);
CREATE TABLE IF NOT EXISTS clubs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, open INTEGER NOT NULL, leader INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members (player INTEGER PRIMARY KEY, club INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS applications (player INTEGER PRIMARY KEY, club INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS requests (player INTEGER NOT NULL, id TEXT NOT NULL, response TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, id));
CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, month TEXT NOT NULL, player INTEGER, kind TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_kind ON events (kind, seq);
CREATE TABLE IF NOT EXISTS ratings (
  player INTEGER NOT NULL, mode TEXT NOT NULL CHECK (mode IN ('r1','r5')), mmr REAL NOT NULL, games INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (player, mode));
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('playing','done','cancelled')), at INTEGER NOT NULL,
  minutes REAL NOT NULL, seed INTEGER NOT NULL, war INTEGER, winner INTEGER, ended_at INTEGER);
CREATE TABLE IF NOT EXISTS match_players (
  match INTEGER NOT NULL, player INTEGER NOT NULL, side INTEGER NOT NULL, before REAL, after REAL, PRIMARY KEY (match, player));
CREATE INDEX IF NOT EXISTS match_players_player ON match_players (player, match);
CREATE TABLE IF NOT EXISTS match_finds (match INTEGER NOT NULL, item TEXT NOT NULL, player INTEGER NOT NULL, type TEXT NOT NULL, points INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (match, item));
CREATE TABLE IF NOT EXISTS wars (
  id INTEGER PRIMARY KEY AUTOINCREMENT, a INTEGER NOT NULL, b INTEGER NOT NULL, name_a TEXT NOT NULL, name_b TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('sent','refused','accepted','playing','done','off')), at INTEGER NOT NULL,
  line_a TEXT NOT NULL DEFAULT '[]', line_b TEXT NOT NULL DEFAULT '[]', ok_a INTEGER NOT NULL DEFAULT 0, ok_b INTEGER NOT NULL DEFAULT 0,
  match INTEGER, winner INTEGER, points_a INTEGER, points_b INTEGER, count_a INTEGER, count_b INTEGER, delta_a INTEGER, delta_b INTEGER, ended_at INTEGER);
CREATE INDEX IF NOT EXISTS wars_state ON wars (state);
CREATE TABLE IF NOT EXISTS series (player INTEGER NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, key));
CREATE TABLE IF NOT EXISTS quests (player INTEGER NOT NULL, period TEXT NOT NULL, key TEXT NOT NULL, have INTEGER NOT NULL, done_at INTEGER, PRIMARY KEY (player, period, key));
CREATE TABLE IF NOT EXISTS treasures (
  id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, owner INTEGER NOT NULL, club INTEGER, x REAL NOT NULL, z REAL NOT NULL, rings TEXT NOT NULL, clue TEXT NOT NULL,
  type TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','done','lost')), at INTEGER NOT NULL, finder INTEGER);
CREATE INDEX IF NOT EXISTS treasures_state ON treasures (state, month);
CREATE TABLE IF NOT EXISTS auctions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, item TEXT NOT NULL, type TEXT NOT NULL, seller INTEGER NOT NULL, min INTEGER NOT NULL, buyout INTEGER,
  bid INTEGER, bidder INTEGER, at INTEGER NOT NULL, ends_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','sold','unsold')));
CREATE INDEX IF NOT EXISTS auctions_state ON auctions (state, ends_at);
CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, a INTEGER NOT NULL, b INTEGER NOT NULL, give TEXT NOT NULL, want TEXT NOT NULL, pay INTEGER NOT NULL, ask INTEGER NOT NULL,
  at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','done','refused','off')));
CREATE INDEX IF NOT EXISTS offers_state ON offers (state);
CREATE TABLE IF NOT EXISTS markers (id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, player INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS markers_month ON markers (month, player);
CREATE TABLE IF NOT EXISTS ground (id INTEGER PRIMARY KEY AUTOINCREMENT, item TEXT UNIQUE, key TEXT NOT NULL, level INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, at INTEGER NOT NULL, by INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rentals (player INTEGER PRIMARY KEY, until INTEGER NOT NULL, color INTEGER NOT NULL, month TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, yaw REAL NOT NULL);
CREATE TABLE IF NOT EXISTS achievements (player INTEGER NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, key));
`;
/** Colonne aggiunte dopo la versione 0.1: gli archivi già esistenti si aggiornano da soli all'avvio. */
const COLUMNS: [string, string, string][] = [
  ['players', 'uid', 'TEXT'], ['players', 'shown', "TEXT NOT NULL DEFAULT 'r1'"], ['players', 'earned', 'INTEGER NOT NULL DEFAULT 0'], ['players', 'bot', 'INTEGER NOT NULL DEFAULT 0'],
  // slot: posto fra i personaggi del profilo. gone: quando è stato cancellato; la riga resta perché i suoi ritrovamenti sono storia del mondo
  ['players', 'slot', 'INTEGER NOT NULL DEFAULT 0'], ['players', 'gone', 'INTEGER'],
  // marker di scorta: anche chi giocava già parte con tre
  ['players', 'markers', `INTEGER NOT NULL DEFAULT ${MARKERS_START}`],
  // rendita della collezione: fino a quando è già contata e la frazione di moneta che avanza
  ['players', 'museum_at', 'INTEGER'], ['players', 'museum_due', 'REAL NOT NULL DEFAULT 0'],
  // caddy da far apparire con il pulsante
  ['players', 'caddy', 'TEXT'],
  ['clubs', 'rating', 'REAL NOT NULL DEFAULT 1000'], ['clubs', 'wars', 'INTEGER NOT NULL DEFAULT 0'],
  ['members', 'vice', 'INTEGER NOT NULL DEFAULT 0'],
  ['players', 'magnet', `TEXT NOT NULL DEFAULT '${MAGNETS[0].key}'`],
  // place: zaino, collezione o asta. src: sepolto da una mappa del tesoro («t5»)
  ['items', 'depth0', 'REAL'], ['items', 'place', "TEXT NOT NULL DEFAULT 'bag'"], ['items', 'src', 'TEXT'],
  ['finds', 'night', 'INTEGER NOT NULL DEFAULT 0'], ['finds', 'depth', 'REAL NOT NULL DEFAULT 0'],
  // exhibited: già esposto una volta nella collezione
  ['finds', 'exhibited', 'INTEGER NOT NULL DEFAULT 0'],
];

export type Row = Record<string, any>;

export class Db {
  private sql: DatabaseSync;
  private cache = new Map<string, ReturnType<DatabaseSync['prepare']>>();
  private depth = 0;

  constructor(readonly path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.sql = new DatabaseSync(path);
    // blocco esclusivo: un solo processo alla volta può confermare i recuperi
    this.sql.exec('PRAGMA locking_mode = EXCLUSIVE; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;');
    this.sql.exec(SCHEMA);
    for (const [table, column, type] of COLUMNS)
      if (!this.sql.prepare(`SELECT 1 FROM pragma_table_info('${table}') WHERE name = ?`).get(column)) this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    this.sql.exec('DROP INDEX IF EXISTS players_uid; CREATE UNIQUE INDEX IF NOT EXISTS players_slot ON players (uid, slot) WHERE uid IS NOT NULL');
    this.sql.exec('CREATE INDEX IF NOT EXISTS items_src ON items (src) WHERE src IS NOT NULL;');
    this.tx(() => {
      this.registerObjects();
      // chi giocava prima del magnete riceve quello di serie
      this.run('INSERT OR IGNORE INTO owned (player, key) SELECT id, ? FROM players', MAGNETS[0].key);
    });
  }
  private registerObjects(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS object_ids (
        serial INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT UNIQUE, batteryOwner INTEGER,
        CHECK ((ref IS NULL) <> (batteryOwner IS NULL)));
      CREATE INDEX IF NOT EXISTS spare_ids ON object_ids(batteryOwner) WHERE batteryOwner IS NOT NULL;
      CREATE TRIGGER IF NOT EXISTS retired_item AFTER DELETE ON items BEGIN
        DELETE FROM object_ids WHERE ref='item:'||OLD.id;
      END;
      CREATE TRIGGER IF NOT EXISTS new_batteries AFTER UPDATE OF batteries ON players WHEN NEW.batteries > OLD.batteries BEGIN
        INSERT INTO object_ids(batteryOwner)
          WITH RECURSIVE n(i) AS (SELECT NEW.batteries - OLD.batteries UNION ALL SELECT i-1 FROM n WHERE i>1)
          SELECT NEW.id FROM n;
      END;
      CREATE TRIGGER IF NOT EXISTS used_batteries AFTER UPDATE OF batteries ON players WHEN NEW.batteries < OLD.batteries BEGIN
        DELETE FROM object_ids WHERE serial IN (SELECT serial FROM object_ids WHERE batteryOwner=NEW.id ORDER BY serial LIMIT OLD.batteries - NEW.batteries);
      END;
      CREATE TRIGGER IF NOT EXISTS initial_batteries AFTER INSERT ON players BEGIN
        INSERT INTO object_ids(batteryOwner)
          WITH RECURSIVE n(i) AS (SELECT NEW.batteries UNION ALL SELECT i-1 FROM n WHERE i>0)
          SELECT NEW.id FROM n;
      END;
    `);
    // la torcia è personale: non è un oggetto con matricola
    this.sql.exec("DROP TRIGGER IF EXISTS serial_players; DELETE FROM object_ids WHERE ref GLOB 'torch:*'");
    const migrate = !this.meta('objectIds');
    const refs = {
      items: "'item:' || @id",
      owned: "'owned:' || @player || ':' || @key",
      caddies: "'caddy:' || @month || ':' || @id",
      treasures: "'map:' || @id",
    };
    for (const [table, ref] of Object.entries(refs)) {
      this.sql.exec(`CREATE TRIGGER IF NOT EXISTS serial_${table} AFTER INSERT ON ${table} BEGIN
        INSERT OR IGNORE INTO object_ids(ref) VALUES (${ref.replaceAll('@', 'NEW.')});
      END;`);
      if (migrate) this.sql.exec(`INSERT OR IGNORE INTO object_ids(ref) SELECT ${ref.replaceAll('@', '')} FROM ${table}`);
    }
    if (migrate) {
      this.sql.exec(`
        INSERT OR IGNORE INTO object_ids(ref) SELECT 'item:' || item FROM match_finds;
        INSERT INTO object_ids(batteryOwner)
          WITH RECURSIVE cells(owner,n) AS (SELECT id,batteries FROM players UNION ALL SELECT owner,n-1 FROM cells WHERE n>0)
          SELECT owner FROM cells;
        UPDATE players SET body=json_set(body,'$.sex','male') WHERE json_extract(body,'$.sex') IS NULL;
      `);
      this.setMeta('objectIds', '1');
    }
  }

  serial(ref: string): string {
    return this.get("SELECT printf('#%06d', serial) AS code FROM object_ids WHERE ref=?", ref)!.code;
  }

  private st(q: string) {
    let s = this.cache.get(q);
    if (!s) this.cache.set(q, (s = this.sql.prepare(q)));
    return s;
  }
  run(q: string, ...a: any[]): { changes: number; id: number } {
    const r = this.st(q).run(...a);
    return { changes: Number(r.changes), id: Number(r.lastInsertRowid) };
  }
  get(q: string, ...a: any[]): Row | undefined { return this.st(q).get(...a) as Row | undefined; }
  all(q: string, ...a: any[]): Row[] { return this.st(q).all(...a) as Row[]; }

  tx<T>(fn: () => T): T {
    if (this.depth) return fn();
    this.sql.exec('BEGIN IMMEDIATE');
    this.depth = 1;
    try {
      const r = fn();
      this.sql.exec('COMMIT');
      return r;
    } catch (e) {
      this.sql.exec('ROLLBACK');
      throw e;
    } finally {
      this.depth = 0;
    }
  }
  meta(key: string): string | undefined { return this.get('SELECT value FROM meta WHERE key = ?', key)?.value; }
  setMeta(key: string, value: string): void { this.run('INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value); }

  /** Copia di sicurezza coerente; conserva le ultime `keep` giornaliere, e tutte quelle fatte prima di un cambio di mappa. */
  backup(stamp: string, keep = 7): void {
    if (this.path === ':memory:') return;
    const dir = join(dirname(this.path), 'backup');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${stamp}.db`);
    if (existsSync(file)) return;
    this.st('VACUUM INTO ?').run(file);
    for (const f of readdirSync(dir).filter((n) => /^\d{4}-\d\d-\d\d\.db$/.test(n)).sort().slice(0, -keep)) rmSync(join(dir, f));
  }
  close(): void { this.sql.close(); }
}
