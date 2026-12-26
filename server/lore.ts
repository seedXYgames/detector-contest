import type { Game, Session } from './game';
import type { Row } from './db';
import { refuse } from './field';
import { clan, tablet, type Chronicle, type Print, type Mark } from '../src/shared/lore';
import { generateWorld, type Vec2 } from '../src/shared/world';
import { createStory, proven, type Story } from './chronicles';
import { generateValley, withStones, type Valley } from './valley';
import type { Stock } from './bury';

export class Lore {
  private land?: Valley;
  private active?: Story;
  constructor(private g: Game) {}
  private get db() {
    return this.g.db;
  }
  generate(month: string, seed: number, secret: string, prefix: string, stock?: Stock) {
    const row = this.db.get('SELECT story FROM lore WHERE month=?', month);
    const count = this.db.get('SELECT count(*) n FROM lore WHERE month<?', month)!.n;
    const previous = this.db.get('SELECT story FROM lore WHERE month<? ORDER BY month DESC LIMIT 1', month);
    const story: Story = row
      ? JSON.parse(row.story)
      : createStory(count, secret, count === 0, previous ? JSON.parse(previous.story).people : undefined);
    const found = new Set(this.db.all('SELECT n FROM copper WHERE month=? AND player IS NOT NULL', month).map((x) => x.n));
    const missing = Array.from({ length: 20 }, (_, i) => i + 1).filter((n) => !found.has(n));
    const v = generateValley(generateWorld(seed), secret, prefix, story.people, story.plot, missing, stock, !stock);
    this.db.run(
      'INSERT INTO lore(month,story,land) VALUES(?,?,?) ON CONFLICT(month) DO UPDATE SET land=excluded.land',
      month,
      JSON.stringify(story),
      JSON.stringify(v.land),
    );
    this.db.run(
      'DELETE FROM impressions WHERE month=? AND NOT EXISTS(SELECT 1 FROM items WHERE id=impressions.item AND state=?)',
      month,
      'taken',
    );
    this.db.run('DELETE FROM copper WHERE month=? AND player IS NULL', month);
    for (const [item, n] of v.numbers) this.db.run('INSERT INTO copper(month,n,item) VALUES(?,?,?)', month, n, item);
    for (const [item, mark] of v.marked) this.db.run('INSERT OR REPLACE INTO impressions VALUES(?,?,?)', item, month, JSON.stringify(mark));
    return v.items;
  }
  load(month: string, seed: number) {
    const row = this.db.get('SELECT story,land FROM lore WHERE month=?', month);
    this.active = row && JSON.parse(row.story);
    this.land = row && JSON.parse(row.land);
    const w = generateWorld(seed);
    return this.land ? withStones(w, this.land.stones) : w;
  }
  nearby(s: Session) {
    if (s.area.match || !this.land) return [];
    return this.land.stones.filter((p) => Math.hypot(s.view.x - p.x, s.view.z - p.z) < 88);
  }
  visible(item: string, key: string): Mark | undefined {
    const group = clan(key);
    if (!this.active || group < 0) return;
    return this.mark(item) ?? { people: this.active.people[group], variant: 'plain' };
  }
  record(item: string, key: string) {
    const i = clan(key);
    if (!this.active || i < 0) return;
    const mark: Mark = {
      people: this.active.people[i],
      variant: key === 'three-swallows' && this.active.plot === 0 ? 'seal' : 'plain',
      motif: this.active.plot,
    };
    this.db.run('INSERT OR IGNORE INTO impressions VALUES(?,?,?)', item, this.g.month, JSON.stringify(mark));
    return JSON.parse(this.db.get('SELECT mark FROM impressions WHERE item=?', item)!.mark) as Mark;
  }
  mark(item: string): Mark | undefined {
    const row = this.db.get('SELECT mark FROM impressions WHERE item=?', item);
    if (row) return JSON.parse(row.mark);
  }
  claim(s: Session, item: string) {
    const month = this.g.month,
      at = this.g.time();
    if (this.db.get('SELECT bot FROM players WHERE id=?', s.player)?.bot) refuse('bad');
    if (
      !this.db.run("UPDATE items SET state='taken',place='archive',hole=NULL WHERE id=? AND month=? AND state<>'taken'", item, month)
        .changes
    )
      refuse('taken');
    if (
      !this.db.run(
        'UPDATE copper SET player=?,byname=?,at=? WHERE month=? AND item=? AND player IS NULL',
        s.player,
        s.view.name,
        at,
        month,
        item,
      ).changes
    )
      refuse('taken');
    const n = this.db.get('SELECT n FROM copper WHERE item=?', item)!.n;
    this.g.log('tablet', s.player, { n });
    return { n, serial: this.db.serial('item:' + item), type: tablet, xp: 0, points: 0 };
  }
  display() {
    const a = this.active;
    if (!a) return null;
    return {
      people: a.people,
      pages: this.wall().map(({ n, byname }) => ({
        n,
        by: byname,
        figure: a.people[[0, 1, 2, 0, 1, 2, 0, 2, 1, 2][n - 11] ?? 0],
        motif: a.plot,
      })),
    };
  }
  wall(month = this.g.month) {
    return this.db.all('SELECT n,byname,at,player FROM copper WHERE month=? AND player IS NOT NULL ORDER BY n', month);
  }
  finish(month: string) {
    const row = this.db.get('SELECT story FROM lore WHERE month=? AND closed=0', month);
    if (!row) return;
    const ok = proven(new Set(this.wall(month).map((p) => p.n)));
    this.db.run('UPDATE lore SET closed=? WHERE month=?', ok ? 2 : 1, month);
    if (ok) this.db.run('UPDATE ballots SET badge=1 WHERE month=? AND choice=?', month, JSON.parse(row.story).solution);
  }
  vote(s: Session, a: Row) {
    if (!this.active || a.month !== this.g.month || !Number.isInteger(a.choice) || a.choice < 0 || a.choice > 2) refuse('bad');
    this.db.run(
      'INSERT INTO ballots(month,player,choice) VALUES(?,?,?) ON CONFLICT(month,player) DO UPDATE SET choice=excluded.choice',
      this.g.month,
      s.player,
      a.choice,
    );
  }
  print(player: number, serial: string): Print {
    if (!/^#\d{6,12}$/.test(serial)) return refuse('bad');
    const row =
      this.db.get(
        `SELECT m.mark,m.month,i.type FROM object_ids o JOIN items i ON o.ref='item:'||i.id JOIN impressions m ON m.item=i.id LEFT JOIN finds f ON i.id=f.item
     WHERE o.serial=? AND i.state='taken' AND (f.player=? OR i.owner=? OR i.place IN ('museum','sale'))`,
        Number(serial.slice(1)),
        player,
        player,
      ) ?? refuse('notYours');
    return { ...JSON.parse(row.mark), type: row.type, month: row.month, serial };
  }
  report(s: Session, a: Row) {
    const club = this.g.clubOf(s.player);
    if (!this.active || a.month !== this.g.month || !club || club.leader !== s.player) return refuse('bad');
    if (a.remove === true) {
      this.db.run('DELETE FROM lore_reports WHERE month=? AND club=?', this.g.month, club.id);
      return;
    }
    if (!Number.isSafeInteger(a.id)) return refuse('bad');
    const note =
      this.db.get('SELECT body,stamp FROM journal WHERE id=? AND player=? AND month=?', a.id, s.player, this.g.month) ?? refuse('bad');
    if (!note.body.trim()) return refuse('bad');
    this.db.run(
      'INSERT OR REPLACE INTO lore_reports VALUES(?,?,?,?,?,?)',
      this.g.month,
      club.id,
      s.view.name,
      club.name,
      note.body,
      note.stamp,
    );
  }
  write(s: Session, a: Row) {
    const player = s.player,
      month = this.g.month,
      club = a.share === true ? this.g.clubOf(player)?.id : null;
    if (!this.active || a.month !== month || a.seed !== this.g.world.seed || (a.share && !club)) refuse('bad');
    if (a.remove !== undefined) {
      if (
        !Number.isSafeInteger(a.remove) ||
        !this.db.run('DELETE FROM journal WHERE id=? AND player=? AND month=?', a.remove, player, month).changes
      )
        refuse('notYours');
      return;
    }
    const points = a.points;
    if (
      !Array.isArray(points) ||
      points.length > 64 ||
      !points.every(
        (p) => p && Number.isFinite(p.x) && Number.isFinite(p.z) && Math.max(Math.abs(p.x), Math.abs(p.z)) <= this.g.world.half,
      ) ||
      typeof a.text !== 'string' ||
      a.text.length > 350 ||
      (!a.text.trim() && !points.length && !a.serial)
    )
      refuse('bad');
    if (this.db.get('SELECT count(*) n FROM journal WHERE player=? AND month=?', player, month)!.n >= 120) refuse('bad');
    const stamp = a.serial ? this.print(player, String(a.serial)) : null;
    this.db.run(
      'INSERT INTO journal(month,seed,player,club,body,points,stamp) VALUES(?,?,?,?,?,?,?)',
      month,
      a.seed,
      player,
      club,
      a.text.trim(),
      JSON.stringify(points.map(({ x, z }: Vec2) => ({ x, z }))),
      stamp ? JSON.stringify(stamp) : null,
    );
  }
  view(s: Session, requested: unknown): Chronicle | null {
    const player = s.player,
      club = this.g.clubOf(player)?.id ?? null,
      months = this.db.all('SELECT month FROM lore WHERE month<=? ORDER BY month DESC', this.g.month).map((r) => r.month);
    const month = typeof requested === 'string' && months.includes(requested) ? requested : this.g.month;
    const row = this.db.get('SELECT * FROM lore WHERE month=?', month);
    if (!row) return null;
    const story: Story = JSON.parse(row.story),
      land: Valley = JSON.parse(row.land);
    const ballot = this.db.get('SELECT * FROM ballots WHERE month=? AND player=?', month, player);
    const pages = this.wall(month).map(({ n, byname, at, player: id }) => ({
      n,
      by: byname,
      at,
      mine: player === id,
      title: story.rows[n - 1][0],
      body: story.rows[n - 1][1],
      figure: n > 10 ? story.people[[0, 1, 2, 0, 1, 2, 0, 2, 1, 2][n - 11]] : -1,
      motif: story.plot,
      hint: land.hints[(n + 6) % 20],
    }));
    const glyphs = [0, 0, 0];
    for (const r of this.db.all(
      `SELECT DISTINCT i.type FROM impressions m JOIN items i ON i.id=m.item JOIN finds f ON f.item=i.id JOIN players p ON p.id=f.player WHERE m.month=? AND p.bot=0`,
      month,
    ))
      glyphs[clan(r.type)]++;
    const finds = this.db
      .all(
        `SELECT i.type,i.x,i.z,i.month terrain,m.mark,printf('#%06d',o.serial) serial FROM finds f JOIN items i ON i.id=f.item JOIN impressions m ON m.item=i.id JOIN object_ids o ON o.ref='item:'||i.id WHERE f.player=? AND m.month=? ORDER BY f.at DESC`,
        player,
        month,
      )
      .map((i) => ({ ...JSON.parse(i.mark), month, type: i.type, x: i.x, z: i.z, old: i.terrain !== this.g.month, serial: i.serial }));
    const notes = this.db
      .all(
        'SELECT j.*,p.name FROM journal j JOIN players p ON p.id=j.player WHERE j.month=? AND (j.player=? OR j.club=?) ORDER BY j.id DESC',
        month,
        player,
        club,
      )
      .map((r) => ({
        id: r.id,
        by: r.name,
        text: r.body,
        points: JSON.parse(r.points),
        old: r.seed !== this.g.world.seed,
        shared: r.club != null,
        mine: r.player === player,
        print: r.stamp ? JSON.parse(r.stamp) : undefined,
      }));
    const replicas = this.db.all('SELECT month,n FROM copper WHERE player=? ORDER BY month DESC,n', player) as {
      month: string;
      n: number;
    }[];
    const reports = this.db
      .all('SELECT byname,clubname,body,stamp FROM lore_reports WHERE month=? ORDER BY club', month)
      .map((r) => ({ byname: r.byname, clubname: r.clubname, body: r.body, stamp: r.stamp ? JSON.parse(r.stamp) : undefined }));
    return {
      reports,
      month,
      months,
      people: story.people,
      title: story.title,
      question: story.question,
      answers: story.answers,
      pages,
      vote: ballot?.choice,
      closed: !!row.closed,
      badge: !!ballot?.badge,
      glyphs,
      finds,
      notes,
      club: club !== null,
      replicas,
      ...(row.closed === 2 ? { solution: story.solution, reason: story.reason } : {}),
    };
  }
}
