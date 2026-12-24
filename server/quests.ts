// Missioni del giorno e della settimana: il server conta e paga da solo, appena l'obiettivo è raggiunto.
import { localTime, midnight, weekOf } from '../src/shared/clock';
import type { QuestsView, QuestView } from '../src/shared/protocol';
import { questsOf, type QuestWhat } from '../src/shared/quests';
import type { Game } from './game';

export class Quests {
  constructor(private g: Game) {}
  private periods(): [string, string] { const { day } = localTime(this.g.time(), this.g.tz); return [day, weekOf(day)]; }

  /** Fa avanzare le missioni aperte, nella transazione in corso. */
  hit(player: number, got: Partial<Record<QuestWhat, number>>, after: (() => void)[]): void {
    const { db } = this.g;
    let any = false;
    for (const period of this.periods())
      for (const q of questsOf(period)) {
        const n = got[q.what];
        if (!n) continue;
        db.run('INSERT INTO quests (player, period, key, have) VALUES (?, ?, ?, ?) ON CONFLICT (player, period, key) DO UPDATE SET have = have + excluded.have', player, period, q.key, n);
        if (!db.run('UPDATE quests SET done_at = ? WHERE player = ? AND period = ? AND key = ? AND done_at IS NULL AND have >= ?', this.g.time(), player, period, q.key, q.goal).changes) continue;
        this.g.give(player, q.coins, q.xp, after);
        this.g.log('quest', player, { key: q.key, period, coins: q.coins, xp: q.xp });
        after.push(() => this.g.sessionOf(player)?.send({ t: 'quest', key: q.key }));
        any = true;
      }
    if (any) this.g.award(player, after);
  }
  view(player: number): QuestsView {
    const [day, week] = this.periods(), t = this.g.time(), tz = this.g.tz, dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
    const list = (period: string): QuestView[] => questsOf(period).map((q) => {
      const r = this.g.db.get('SELECT have, done_at FROM quests WHERE player = ? AND period = ? AND key = ?', player, period, q.key);
      return { key: q.key, have: Math.min(q.goal, r?.have ?? 0), done: !!r?.done_at };
    });
    return { day: list(day), week: list(week), dayEnds: midnight(t, tz), weekEnds: midnight(t, tz, 7 - dow) };
  }
}
