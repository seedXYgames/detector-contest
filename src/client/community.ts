import { endurance, levelPrize, medal, prizeCoins, titles, type Contact, type Inspection, type SocialView, type Winner } from '../shared/career';
import { TOOLS, WEAR_BY_KEY, findType, UPGRADE_CHANCES, upgradePrice } from '../shared/catalog';
import { levelOf } from '../shared/clock';
import type { Frame } from './activities';
import { gearIcon, ICONS, QUICK } from './art';
import { el, button, icon } from './dom';
import { t, name, num, monthName, getLang } from './i18n';
import { money } from './bits';

const tool = (key:string) => name(Object.values(TOOLS).flat().find(x=>x.key===key)!.name);
const wear = (key:string) => name(WEAR_BY_KEY.get(key)!.name);
const text = (it:string,en:string) => getLang()==='it'?it:en;

function trophy(rank:number) {
  if(rank>3) return '#'+rank;
  const color=['','#ffc447','#c4d9e8','#d48750'][rank];
  return el('span',{class:'prizeCup',title:'#'+rank,html:`<svg width="30" height="32" viewBox="0 0 32 34" aria-label="#${rank}" role="img">
    <g fill="${color}" stroke="#153c43" stroke-width="1.7" stroke-linejoin="round">
      <path d="M8 6H2Q2 16 11 16M24 6H30Q30 16 21 16" fill="none" stroke-width="3"/>
      <path d="M6 3H26Q25 19 18 20V25L24 27V31H8V27L14 25V20Q7 19 6 3Z"/>
      <path d="M10 6L11 12" stroke="white" stroke-linecap="round"/>
    </g><text x="16" y="15" font-size="12" font-weight="900" text-anchor="middle" fill="#153c43">${rank}</text></svg>`});
}
function instructions() {
  const touch=document.body.classList.contains('touching');
  return [
    text('Parla con Ottone al banco di sinistra nella stazione.','Talk to Ottone at the left counter in the station.'),
    touch?text('Esci dal villaggio con il detector (1). Cammina piano e guida la piastra con il cerchio a destra.','Leave town with the detector (1). Walk slowly and sweep using the right pad.'):text('Esci dal villaggio. Cammina piano con il detector (1). Tieni premuto il tasto sinistro e muovi la piastra.','Leave town. Walk slowly with the detector (1). Hold the left mouse button to sweep the coil.'),
    text('Cerca un segnale e ripassa sul punto. Un numero stabile è un buon indizio.','Find a signal and sweep again. Look for a steady number.'),
    text('Prendi la pala (2), punta il terreno e scava sul segnale.','Select the shovel (2), aim at the ground and dig on the signal.'),
    touch?text('Usa il pinpointer (3) sulla zolla. Esamina e raccogli il pezzo con il pulsante in basso.','Use the pinpointer (3) on the clod. Check and collect with the action button below.'):text('Usa il pinpointer (3), esamina la zolla e raccogli il pezzo con E.','Use the pinpointer (3), examine the clod and collect your find with E.'),
    touch?text('Avvicinati alla buca e tocca Ricopri.','Approach the hole and tap Fill in.'):text('Avvicinati a una buca aperta e ricoprila con R.','Stand by an open hole and fill it in with R.'),
    text('Torna da Ottone e vendi un ritrovamento.','Go back to Ottone and sell a find.')
  ];
}
export function objective(stage:number) {
  return stage===7?t('returnOttone'):stage===8?t('completed'):instructions()[stage===9?5:stage];
}
export function tutorial(f:Frame, shop=false) {
  const stage=f.h.profile().career?.tutorial??0, done=stage===8, ready=stage===7, steps=instructions();
  const current=stage===9?5:stage;
  const action=ready?t('collectPrize'):t('accept');
  return el('section',{class:'lesson'},el('div',{class:'line'},el('b',{},'Ottone · '+t('firstSignal')),el('strong',{},done?'✓':ready?'!':stage===0?'?':current+'/6')),
    el('p',{},shop&&!stage?text('Vuoi imparare a cercare? Ti guido fino alla prima vendita.','Want to try detecting? I’ll guide you through your first sale.'):objective(stage)),
    !done && el('div',{class:'row'},money(50),wear('first-signal'),
      (ready||!stage) && f.h.at('tools') && button(action,async()=>{const r=await f.act('tutorial',{claim:ready}); if(r.ok && ready) f.h.sound.coins();},{class:'primary'})),
    !shop && !done && el('details',{},el('summary',{},t('guide')),el('ol',{},...steps.slice(1).map((s,i)=>el('li',{class:(i+1<current || (stage===9&&i===5))?'done':''},s)))));
}

export function career(f:Frame) {
  const p=f.h.profile(), c=p.career, level=levelOf(p.xp), next=c.milestone+5, gift=levelPrize(next);
  return el('section',{class:'lesson'},el('div',{class:'line'},el('b',{},name(titles[c.title])),t('battery')+' +'+endurance(level)+'%'),
    el('div',{class:'row'},t('lv',{n:next}),money(next*20),gift && wear(gift),level>=next && button(t('collectPrize'),()=>void f.act('milestone'),{class:'primary'})),
    ...c.medals.map(m=>el('div',{class:'line'},trophy(m.rank),el('strong',{},monthName(m.month)),wear(medal(m.rank)),money(m.coins))));
}

export class Community {
  private tab:'online'|'friends'|'party'='online';
  private selected=0;
  private month?:string;
  constructor(private f:Frame) {}
  private query = '';
  async social(): Promise<Node[]> {
    const { h } = this.f;
    if (this.selected) {
      const d = (await h.net.request('inspect', { target: this.selected })).data as Inspection;
      const back = button('← ' + t('back'), () => { this.selected = 0; this.f.redraw(); }, { class: 'small' });
      if (!d) return [back, el('p', {}, t('offlineNow'))];
      return [
        el('div', { class: 'socialBar' }, back, el('strong', {}, d.name), el('b', {}, t('lv', { n: d.level }))),
        el('h3', {}, t('equipment')),
        el('div', { class: 'contactTools' }, ...d.tools.map(x => el('article', {}, icon(gearIcon(x.key), 'pic'), el('b', {}, tool(x.key)), el('small', {}, '+' + x.level)))),
        el('h3', {}, t('wear')),
        el('div', { class: 'contactWear' }, ...Object.values(d.outfit).flatMap(x => x ? [el('span', {}, wear(x.key), x.plus ? ' +' + x.plus : '')] : [])),
      ];
    }
    const d = (await h.net.request('contacts')).data as SocialView;
    if (!d) return [el('p', {}, t('offlineNow'))];
    const act = (action: string, target?: number) => void this.f.act('social', { action, target });
    const groups = {
      online: d.people.filter(x => x.online),
      friends: d.people.filter(x => x.friend !== 'none'),
      party: d.people.filter(x => x.together || x.invited || x.sent),
    };
    const tabs = this.f.tabs([['online', 'Online · ' + groups.online.length], ['friends', t('friends') + ' · ' + groups.friends.length], ['party', t('party') + ' · ' + groups.party.length]], this.tab, v => {
      this.tab = v; this.query = '';
    });
    const priority = (x: Contact) => x.invited || x.friend === 'received' ? 0 : x.together ? 1 : x.online ? 2 : 3;
    const people = groups[this.tab].sort((a, b) => priority(a) - priority(b));
    const row = (x: Contact) => {
      const link = (label: string, action: string, primary = false) => button(label, () => act(action, x.id), { class: primary ? 'small primary' : 'small' });
      const invite = x.invited || x.friend === 'received';
      const inspect = () => { this.selected = x.id; this.f.redraw(); };
      return el('li', { class: invite ? 'hasInvite' : '' },
        el('div', { class: 'contactHead' },
          el('span', { class: 'monogram' + (x.online ? ' active' : '') }, Array.from(x.name)[0]?.toUpperCase()),
          el('div', { class: 'contactName' }, el('b', {}, x.name), el('small', {}, [t('lv', { n: x.level }), x.club, t(x.online ? 'online' : 'offlineNow')].filter(Boolean).join(' · '))),
          x.together && el('strong', {}, t('party')),
          (x.online || x.friend === 'friends') && button(t('inspect'), inspect, { class: 'small' }),
          x.online && button(el('span', {}, icon(ICONS.chat), ' ', t('private')), () => h.whisper(x.id, x.name), { class: 'small direct' })),
        el('div', { class: 'contactActions' },
          x.friend === 'none' && link('+ ' + t('addFriend'), 'friend'),
          x.friend === 'received' && link(t('acceptFriend'), 'accept', true),
          x.friend !== 'none' && link(x.friend === 'friends' ? t('unfriend') : x.friend === 'sent' ? t('withdraw') : text('Rifiuta amicizia','Decline friend request'), 'remove'),
          x.invited && link(t('joinParty'), 'join', true),
          x.invited && link(text('Rifiuta invito','Decline invite'), 'decline'),
          !x.together && (x.sent ? el('small', {}, t('pending')) : !x.invited && x.online && link(t('inviteParty'), 'invite'))));
    };
    const results = el('ul', { class: 'contactList' });
    const empty = el('div', { class: 'contactEmpty' }, icon(QUICK.social), el('b'));
    const draw = () => {
      const q = this.query.trim().toLocaleLowerCase();
      const hits = people.filter(x => (x.name + ' ' + (x.club ?? '')).toLocaleLowerCase().includes(q));
      results.replaceChildren(...hits.map(row));
      empty.hidden = hits.length > 0;
      empty.lastElementChild!.textContent = q ? text('Nessun risultato', 'No results') : this.tab === 'online' ? text('Nessun altro giocatore online', 'No other players online') : this.tab === 'friends' ? text('Aggiungi amici dalla scheda Online', 'Add friends from the Online tab') : text('Invita un giocatore online nel gruppo', 'Invite an online player to your party');
    };
    draw();
    const label = text('Cerca per nome o club', 'Search by name or club');
    const search = el('input', { class: 'contactSearch', type: 'search', name: 'contactSearch', autocomplete: 'off', value: this.query, placeholder: label, 'aria-label': label });
    search.addEventListener('input', () => { this.query = search.value; draw(); });
    search.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
    return [
      el('div', { class: 'socialBar' }, icon(QUICK.social), el('strong', {}, text('Gesti', 'Gestures')),
        ...(['wave','cheer','sad'] as const).map(action => button(t(action), () => void h.gesture(action), { class: 'small' })),
        d.party.length > 0 && button(t('leaveParty'), () => act('leave'), { class: 'small leave' })),
      tabs, search, results, empty,
    ];
  }
  async history():Promise<Node[]> {
    const d=(await this.f.h.net.request('seasons',{month:this.month})).data as {months:string[];month:string;winners:Winner[];clubs:{name:string;points:number}[]};
    const prizes=el('details',{open:!d?.months.length},el('summary',{},t('monthPrizes')),el('ul',{class:'list'},...[1,2,3,10,100].map(n=>el('li',{},el('b',{},n<4?trophy(n):n===10?'4–10':'11–100'),wear(medal(n)),n===1&&' · '+name(titles[5]),money(prizeCoins(n))))));
    if(!d?.months.length) return [prizes,el('p',{},text('Il primo podio verrà assegnato a fine mese.','The first podium will be awarded at month end.'))];
    return [prizes,el('select',{'aria-label':t('seasons'),on:{change:(e)=>{this.month=e.target.value;this.f.redraw();}}},...d.months.map(m=>el('option',{value:m,selected:m===d.month},monthName(m)))),
      el('ol',{class:'board'},...d.winners.map(w=>el('li',{},el('b',{},trophy(w.rank)),el('span',{},w.name,' · ',wear(medal(w.rank))),num(w.points)))),
      el('h3',{},t('clubFinds')),el('ol',{class:'board'},...d.clubs.map((x,i)=>el('li',{},el('b',{},i+1),x.name,num(x.points))))];
  }
  async economy():Promise<Node[]> {
    const d=(await this.f.h.net.request('economy')).data as {income:number;spent:number;firstMax:number|null;times:{tool:string;minutes:number}[];sales:{type:string;price:number;n:number}[]};
    if (!d) return [];
    let cost=0, step=0;
    for(const [i,p] of UPGRADE_CHANCES.entries()) {step=(upgradePrice(i)+(1-p/100)*step)/(p/100);cost+=step;}
    return [el('h3',{},monthName(this.f.h.month())),el('div',{class:'row'},text('Vendite e premi','Sales and rewards'),money(d.income),text('Acquisti e potenziamenti','Purchases and upgrades'),money(d.spent)),
      el('p',{},text('Costo medio teorico da +0 a +9','Expected cost from +0 to +9'),' · ',money(Math.round(cost))),
      el('p',{},text('Tempo medio dalla registrazione al primo +9','Average time from signup to first +9'),' · ',d.firstMax==null?'—':num(d.firstMax)+' min'),
      ...d.times.map(x=>el('p',{},tool(x.tool)+' · '+text('Tempo medio dalla registrazione','Average time since signup')+' · '+num(x.minutes)+' min')),
      el('h3',{},text('Prezzi medi · aste e scambi di un solo reperto','Average prices · auctions and single-item trades')),
      d.sales.length?el('ul',{class:'list'},...d.sales.map(x=>el('li',{},name(findType(x.type).name),' ×'+x.n,money(x.price)))):el('p',{class:'empty'},'—')];
  }
}
