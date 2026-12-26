import type { Contact, Inspection, SocialView } from '../src/shared/career';
import { worn } from '../src/shared/catalog';
import { levelOf } from '../src/shared/clock';
import { refuse } from './field';
import type { Game, Session } from './game';
type Later = (()=>void)[];

export class Social {
  private parties = new Map<number, Set<number>>();
  private invites = new Map<number, Map<number,number>>();
  constructor(private g:Game) {}
  private get db() { return this.g.db; }
  private update(id:number, note?:'friend'|'invite'|'joined'|'left', name?:string) {
    this.g.sessionOf(id)?.send({t:'social',note,name,party:[...(this.parties.get(id) ?? [])]});
  }
  clear() { this.parties.clear(); this.invites.clear(); }
  leave(id:number) {
    this.invites.delete(id);
    for (const list of this.invites.values()) list.delete(id);
    const team=this.parties.get(id);
    if (!team) return;
    this.parties.delete(id);
    team.delete(id);
    for (const member of team) {
      if (team.size<2) this.parties.delete(member);
      this.update(member,'left',this.g.sessionOf(id)?.view.name);
    }
    this.update(id);
  }
  private invited(to:number,from:number) { return (this.invites.get(to)?.get(from) ?? 0)>this.g.time(); }
  view(s:Session):SocialView {
    const id=s.player, team=this.parties.get(id);
    const rows=this.db.all(`SELECT p.id,p.name,p.xp,c.name club,f.sender,f.accepted FROM players p
      LEFT JOIN members m ON m.player=p.id LEFT JOIN clubs c ON c.id=m.club
      LEFT JOIN friendships f ON (f.sender=? AND f.recipient=p.id) OR (f.recipient=? AND f.sender=p.id)
      WHERE p.bot=0 AND p.id<>? AND (f.sender IS NOT NULL OR p.id IN (SELECT value FROM json_each(?))) ORDER BY p.name`,
      id,id,id,JSON.stringify([...this.g.sessions].map(o=>o.player)));
    const people=rows.map((r):Contact=>({id:r.id,name:r.name,online:!!this.g.sessionOf(r.id),level:levelOf(r.xp),club:r.club,
      friend:r.accepted?'friends':r.sender===id?'sent':r.sender?'received':'none',
      invited:this.invited(id,r.id),sent:this.invited(r.id,id),together:!!team?.has(r.id)}));
    return {people,party:[...(team??[])]};
  }
  inspect(s:Session,id:number):Inspection {
    if (!this.g.sessionOf(id) && !this.db.get('SELECT 1 FROM friendships WHERE accepted=1 AND ((sender=? AND recipient=?) OR (recipient=? AND sender=?))',id,s.player,id,s.player)) return refuse('away');
    const p=this.db.get('SELECT name,xp,outfit,detector,digger,pinpointer,magnet FROM players WHERE id=?',id) ?? refuse('away');
    const tools=[p.detector,p.digger,p.pinpointer,p.magnet].map(key=>({key,level:this.db.get('SELECT level FROM upgrades WHERE player=? AND key=?',id,key)?.level??0}));
    return {name:p.name,level:levelOf(p.xp),outfit:worn(JSON.parse(p.outfit),Object.fromEntries(this.db.all('SELECT key,level FROM upgrades WHERE player=?',id).map(u=>[u.key,u.level]))),tools};
  }
  action(s:Session,action:unknown,target:unknown,after:Later) {
    const id=s.player;
    if (action==='leave') { after.push(()=>this.leave(id)); return; }
    if (typeof target!=='number' || !Number.isSafeInteger(target) || target===id) return refuse('bad');
    const peer=this.g.sessionOf(target);
    const edge=this.db.get('SELECT * FROM friendships WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',id,target,target,id);
    if (action==='friend') {
      if (edge || !peer || this.db.get('SELECT bot FROM players WHERE id=?',target)?.bot) return refuse('away');
      this.db.run('INSERT INTO friendships(sender,recipient) VALUES (?,?)',id,target);
    } else if (action==='accept') {
      if (!this.db.run('UPDATE friendships SET accepted=1 WHERE sender=? AND recipient=? AND accepted=0',target,id).changes) refuse('bad');
    } else if (action==='remove' && edge) {
      this.db.run('DELETE FROM friendships WHERE sender=? AND recipient=?',edge.sender,edge.recipient);
    } else if (action==='decline') {
      after.push(()=>this.invites.get(id)?.delete(target));
    } else if (action==='invite') {
      if (!peer || this.parties.has(target) || this.invited(target,id) || (this.parties.get(id)?.size??1)>=5 || this.db.get('SELECT bot FROM players WHERE id=?',target)?.bot) return refuse('party');
      after.push(()=>{
        if (!this.invites.has(target)) this.invites.set(target,new Map());
        this.invites.get(target)!.set(id,this.g.time()+120000);
      });
    } else if (action==='join') {
      const team=this.parties.get(target) ?? new Set([target]);
      if (!peer || !this.invited(id,target) || this.parties.has(id) || team.size>=5) return refuse('party');
      after.push(()=>{
        this.invites.delete(id);
        team.add(id);
        for (const member of team) { this.parties.set(member,team); this.update(member,'joined',s.view.name); }
      });
      return;
    } else return refuse('bad');
    after.push(()=>{this.update(id); this.update(target,action==='friend'||action==='invite'?action:undefined,s.view.name);});
  }
  emote(s:Session,action:unknown,after:Later) {
    if (action!=='wave' && action!=='cheer' && action!=='sad') return refuse('bad');
    if (this.g.time()-(s.lastEmote??0)<1600) return refuse('slow');
    after.push(()=>{s.lastEmote=this.g.time(); this.g.say(s.area,{t:'emote',player:s.player,action});});
  }
  send(s:Session,text:string,channel:unknown,target:unknown,after:Later) {
    const team=this.parties.get(s.player), club=this.g.clubOf(s.player)?.id;
    const peer=typeof target==='number'?this.g.sessionOf(target):undefined;
    if (channel==='private') { if (!peer || peer===s) return refuse('away'); }
    else if (channel==='club') { if (!club) return refuse('noClub'); }
    else if (channel==='party') { if (!team) return refuse('party'); }
    else if (channel!=='local') return refuse('bad');
    const at=this.g.time();
    after.push(()=>{
      for(const o of this.g.sessions) {
        const receive=channel==='local'?o.area===s.area && Math.hypot(o.view.x-s.view.x,o.view.z-s.view.z)<=35
          :channel==='private'?o===peer || o===s :channel==='party'?team?.has(o.player):this.g.clubOf(o.player)?.id===club;
        if(receive) o.send({t:'log',entry:{kind:'chat',channel,at,name:s.view.name,text,from:channel==='local'?s.player:undefined,peer:channel==='private'?peer?.view.name:undefined}});
      }
    });
  }
}
