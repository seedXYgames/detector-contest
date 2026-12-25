import { levelOf } from '../src/shared/clock';
import { levelPrize, medal, prizeCoins, titleOf, type Career, type Winner } from '../src/shared/career';
import { refuse } from './field';
import type { Game, Session } from './game';

export class Careers {
  constructor(private g: Game) {}
  private get db() { return this.g.db; }
  view(player:number, xp:number): Career {
    const row = this.db.get('SELECT tutorial,milestone FROM career WHERE player=?',player);
    const medals = this.db.all('SELECT month,rank,coins FROM podium WHERE player=? ORDER BY month DESC',player) as Career['medals'];
    return {tutorial: row?.tutorial ?? 0, milestone: row?.milestone ?? 0, medals, title:titleOf(levelOf(xp),medals.some(x=>x.rank===1))};
  }
  advance(s:Session, from:number, to=from+1): boolean {
    if (s.area.match || s.tutorial !== from) return false;
    this.db.run('INSERT INTO career(player,tutorial) VALUES (?,?) ON CONFLICT(player) DO UPDATE SET tutorial=excluded.tutorial',s.player,to);
    s.tutorial = to;
    return true;
  }
  tutorial(s:Session, claim:boolean) {
    if (!this.advance(s,claim ? 7 : 0)) return refuse('bad');
    if (claim) {
      this.db.run('UPDATE players SET money=money+50 WHERE id=?',s.player);
      this.unlock(s.player,'first-signal');
      this.g.log('tutorial',s.player,{coins:50});
    }
  }
  private unlock(player:number,key:string) {
    this.db.run('INSERT OR IGNORE INTO owned VALUES (?,?)',player,key);
  }
  claim(s:Session) {
    const player=s.player, r=this.db.get('SELECT xp FROM players WHERE id=?',player)!;
    const level=this.view(player,r.xp).milestone+5;
    if (level>levelOf(r.xp)) return refuse('bad');
    const coins=level*20, key=levelPrize(level);
    this.db.run('INSERT INTO career(player,milestone) VALUES (?,?) ON CONFLICT(player) DO UPDATE SET milestone=excluded.milestone', player,level);
    this.db.run('UPDATE players SET money=money+? WHERE id=?',coins,player);
    if (key) this.unlock(player,key);
    this.g.log('milestone',player,{level,coins});
    return {level,coins};
  }
  clubs(month:string) {
    if (month!==this.g.month) return this.db.all('SELECT name,points,pieces FROM club_scores WHERE month=? ORDER BY points DESC,pieces DESC,name',month);
    return this.db.all(`SELECT c.id,c.name,sum(f.points) points,count(*) pieces FROM finds f
      JOIN players p ON p.id=f.player AND p.bot=0 LEFT JOIN find_clubs fc ON fc.item=f.item LEFT JOIN members m ON m.player=f.player
      JOIN clubs c ON c.id=CASE WHEN fc.item IS NULL THEN m.club ELSE fc.club END
      WHERE f.month=? AND f.points>0 GROUP BY c.id ORDER BY points DESC,pieces DESC,c.name`,month);
  }
  finish(month:string) {
    if (!month) return;
    const list=this.db.all(`SELECT p.id,p.name,p.body,p.outfit,sum(f.points) points FROM finds f JOIN players p ON p.id=f.player
      WHERE f.month=? AND p.bot=0 AND p.gone IS NULL AND f.points>0 GROUP BY p.id ORDER BY points DESC,max(f.at),p.id LIMIT 100`,month);
    list.forEach((p,i)=>{
      const rank=i+1, coins=prizeCoins(rank);
      if (!this.db.run('INSERT OR IGNORE INTO podium VALUES (?,?,?,?,?,?,?,?)',month,rank,p.id,p.name,p.points,coins,p.body,p.outfit).changes) return;
      this.db.run('UPDATE players SET money=money+? WHERE id=?',coins,p.id);
      this.unlock(p.id,medal(rank));
      this.g.log('seasonPrize',p.id,{rank,coins},month);
    });
    for (const c of this.clubs(month)) this.db.run('INSERT OR IGNORE INTO club_scores VALUES (?,?,?,?,?)',month,c.id,c.name,c.points,c.pieces);
  }
  economy() {
    const month=this.g.month;
    const flow=this.db.get(`SELECT coalesce(sum(CASE WHEN kind='sell' THEN json_extract(data,'$.total') ELSE json_extract(data,'$.coins') END),0) income,
      coalesce(sum(CASE WHEN kind='buyWear' THEN json_extract(data,'$.total') ELSE json_extract(data,'$.price') END),0) spent
      FROM events e JOIN players p ON p.id=e.player WHERE e.month=? AND p.bot=0 AND kind IN ('sell','buy','upgrade','buyWear','quest','series','achievement','tutorial','milestone','seasonPrize')`,month)!;
    const sales=this.db.all(`WITH transactions AS (
      SELECT i.type, e.player seller, json_extract(e.data,'$.to') buyer, json_extract(e.data,'$.price') price
        FROM events e JOIN items i ON i.id=json_extract(e.data,'$.item') WHERE kind='auctionSold' AND e.month=?
      UNION ALL
      SELECT i.type, e.player, json_extract(e.data,'$.with'), abs(json_extract(e.data,'$.pay')-json_extract(e.data,'$.ask'))
        FROM events e JOIN items i ON i.id=json_extract(e.data,'$.items[0]') WHERE kind='trade' AND e.month=? AND json_array_length(e.data,'$.items')=1)
      SELECT type,round(avg(price)) price,count(*) n FROM transactions JOIN players p ON p.id=seller JOIN players q ON q.id=buyer
      WHERE p.bot=0 AND q.bot=0 AND price>0 GROUP BY type ORDER BY price DESC`,month,month);
    const times=this.db.all(`SELECT json_extract(e.data,'$.key') tool,round(avg(e.at-p.created_at)/60000) minutes FROM events e JOIN players p ON p.id=e.player
      WHERE e.kind='buy' AND p.bot=0 AND json_extract(e.data,'$.key') IN ('gufo','tasso') GROUP BY tool`);
    const maxed=this.db.get(`SELECT round(avg(elapsed)/60000) minutes FROM (
      SELECT min(e.at)-p.created_at elapsed FROM events e JOIN players p ON p.id=e.player
      WHERE e.kind='upgrade' AND p.bot=0 AND json_extract(e.data,'$.level')=9 GROUP BY p.id)`)!;
    return {...flow,sales,times,firstMax:maxed.minutes};
  }
  history(requested:unknown,podium=false) {
    const months=this.db.all('SELECT DISTINCT month FROM podium ORDER BY month DESC').map(x=>x.month as string);
    const month=typeof requested==='string' && months.includes(requested) ? requested : months[0];
    const winners: Winner[] = month ? this.db.all('SELECT * FROM podium WHERE month=? ORDER BY rank LIMIT ?',month,podium?3:100)
      .map(r=>({name:r.name,rank:r.rank,points:r.points,coins:r.coins,month,body:JSON.parse(r.body),outfit:JSON.parse(r.outfit)})) : [];
    return {months,month,winners,clubs:month&&!podium?this.clubs(month):[]};
  }
}
