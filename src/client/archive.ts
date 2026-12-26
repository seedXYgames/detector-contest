import type { Frame } from './activities';
import { button, el, sureButton } from './dom';
import { monthName, name, t } from './i18n';
import { describe, emblem, label, lang as L, marks, relief, stamp } from './engraving';
import { families, meanings, peoples, roman, symbols, tablet, type Chronicle, type Page, type Print } from '../shared/lore';
import { when } from './bits';
import { terrain } from './mapView';
import type { Vec2 } from '../shared/world';
import './archive.css';

const small = { class: 'small' };
const line = (...children: (Node | string | false | null | undefined)[]) => el('div', { class: 'row' }, ...children);
export class Archive {
  private mode: 'pages' | 'map' | 'prints' | 'vote' = 'pages';
  private month = '';
  private selected = 0;
  private group = -1;
  private draft = '';
  private path: Vec2[] = [];
  private paper: Print[] = [];
  private serial = '';
  private reverse = false;
  private rotation = 0;
  private owner = 0;
  private terrainSeed = 0;
  private page = 0;
  private lastHall?: boolean;
  constructor(private f: Frame) {}
  private redraw() {
    this.f.redraw();
  }
  /** Mese da leggere, senza ridisegnare. */
  turnTo(month: string) {
    if (this.month !== month) this.selected = 0;
    this.month = month;
  }
  open(month: string, n: number) {
    this.month = month;
    this.lastHall = true;
    this.selected = n;
    this.mode = 'pages';
    this.redraw();
  }
  copy(serial: string) {
    this.serial = serial;
    this.mode = 'prints';
    this.lastHall = true;
    this.redraw();
  }
  private add(p: Print) {
    this.paper = [p, ...this.paper.filter((x) => x.serial !== p.serial)].slice(0, 2);
    this.mode = 'prints';
    this.rotation = 0;
    this.reverse = false;
    this.redraw();
  }
  async show(hall: boolean): Promise<Node[]> {
    const h = this.f.h;
    if (this.owner !== h.profile().id) {
      this.owner = h.profile().id;
      this.group = -1;
      this.page = 0;
      this.lastHall = undefined;
      this.paper = [];
      this.draft = '';
      this.month = '';
      this.path = [];
      this.selected = 0;
    }
    if (this.terrainSeed !== h.world().seed) {
      this.terrainSeed = h.world().seed;
      this.path = [];
      this.month = '';
    }
    if (this.lastHall !== hall) {
      this.mode = hall ? 'pages' : 'map';
      this.lastHall = hall;
    }
    if (this.serial) {
      this.mode = 'prints';
      const s = this.serial;
      this.serial = '';
      const p = await h.net.request('lorePrint', { serial: s });
      if (p.ok) this.paper = [p.data, ...this.paper.filter((x) => x.serial !== s)].slice(0, 2);
    }
    const d = (await h.net.request('lore', { month: this.month })).data as Chronicle | null;
    if (!d) return [el('p', {}, L('Le cronache inizieranno con la prossima mappa.', 'Chronicles begin with the next map.'))];
    for (const p of d.finds) marks.set(p.serial, p);
    const choose = el(
      'select',
      {
        'aria-label': t('seasons'),
        on: {
          change: () => {
            this.month = choose.value;
            this.selected = 0;
            this.page = 0;
            this.path = [];
            this.draft = '';
            this.redraw();
          },
        },
      },
      ...d.months.map((m) => el('option', { value: m, selected: m === d.month }, monthName(m))),
    );
    const head = el(
      'div',
      { class: 'chron-head' },
      el(
        'div',
        {},
        el('small', {}, L('CRONACHE DELLA VALLE', 'VALLEY CHRONICLES') + '   ·   ' + d.pages.length + '/20'),
        el('h3', {}, name(d.title)),
      ),
      choose,
    );
    const tabs = this.f.tabs(
      [
        ['pages', L('Tavole', 'Tablets')],
        ['map', t('lore')],
        ['prints', L('Calchi', 'Rubbings')],
        ['vote', L('Mistero', 'Mystery')],
      ],
      this.mode,
      (v) => {
        this.mode = v;
      },
    );
    return [
      el(
        'section',
        { class: 'chron' },
        head,
        tabs,
        this.mode === 'pages'
          ? this.pages(d)
          : this.mode === 'vote'
            ? this.vote(d)
            : this.mode === 'prints'
              ? this.prints(d)
              : this.notes(d),
      ),
    ];
  }
  private pages(d: Chronicle) {
    const current = d.pages.find((p) => p.n === this.selected);
    const wall = (k: number) =>
      el(
        'section',
        {},
        el('h3', {}, k ? L('Figure', 'Reliefs') : L('Lo storico', 'The historian')),
        el(
          'div',
          { class: 'chron-wall' },
          ...roman.slice(k, k + 10).map((text, j) => {
            const n = k + j + 1,
              p = d.pages.find((x) => x.n === n);
            return button(
              el('span', {}, text),
              () => {
                this.selected = this.selected === n ? 0 : n;
                this.redraw();
              },
              { disabled: !p, class: p ? 'patina' : '', title: p ? name(p.title) : text, 'aria-pressed': String(current?.n === n) },
            );
          }),
        ),
      );
    const article = el('article', { class: 'chron-read' });
    if (current) {
      requestAnimationFrame(() => {
        if (article.isConnected) article.scrollIntoView({ block: 'nearest' });
      });
      const p = current,
        fig = el('div', { class: 'patina engraving', html: relief(p, d.people), role: 'img', 'aria-label': name(p.body) });
      const i = [13, 16, 18].includes(p.n) ? 2 : p.n % 2;
      const motif = d.glyphs[i] >= 3 ? [L('Conio', 'Mint'), L('Guado', 'Ford'), name(meanings[p.motif])][i] : '…';
      article.append(
        line(
          el('h3', {}, roman[p.n - 1] + ' · ' + name(p.title)),
          button(
            '×',
            () => {
              this.selected = 0;
              this.redraw();
            },
            { ...small, 'aria-label': t('close') },
          ),
        ),
        fig,
        el('p', {}, name(p.body)),
        el('small', {}, p.by + ' · ' + when(p.at)),
        el('p', { class: 'chron-hint' }, name(p.hint)),
        line(
          el('b', {}, ['◈', '≋', symbols[p.motif]][i] + '  ' + motif),
          button(
            L('Prendi il calco', 'Take rubbing'),
            () =>
              this.add({
                serial: d.month + ' · ' + roman[p.n - 1],
                type: tablet,
                month: d.month,
                people: p.figure < 0 ? d.people[i] : p.figure,
                variant: i === 2 ? 'seal' : 'plain',
                motif: p.motif,
              }),
            small,
          ),
        ),
      );
    }
    return el(
      'div',
      {},
      el('div', { class: 'chron-walls' }, wall(0), wall(10)),
      current
        ? article
        : el(
            'p',
            { class: 'dim' },
            d.closed
              ? L('Le lacune restano nell’archivio.', 'The gaps remain in the archive.')
              : L(
                  'Cerca il rame lungo antichi passaggi e rive. I ritrovamenti di tutti riempiono queste pareti.',
                  'Search for copper near old crossings and banks. Everyone’s finds fill these walls.',
                ),
          ),
      el(
        'div',
        { class: 'chron-key' },
        ...d.people.map((id, i) =>
          el(
            'div',
            {},
            el('span', {
              html:
                '<svg viewBox="-23 -23 46 46" fill="none" stroke="' +
                peoples[id][2] +
                '" stroke-width="2.6">' +
                emblem(id, 0, 0) +
                '</svg>',
            }),
            el('b', {}, peoples[id][0]),
            el('small', {}, name(families[i])),
            el(
              'small',
              {},
              L('Segni distinti', 'Distinct marks') +
                ' ' +
                Math.min(d.glyphs[i], 3) +
                '/3 · ' +
                (d.glyphs[i] >= 3
                  ? [L('Conio', 'Mint'), L('Guado', 'Ford'), d.pages.length ? name(meanings[d.pages[0].motif]) : '…'][i]
                  : '…'),
            ),
          ),
        ),
      ),
      el(
        'p',
        { class: 'dim' },
        L(
          'Tre tipi diversi recuperati dalla comunità per una stirpe rivelano il significato di un glifo.',
          'Three different types found by the community for a lineage reveal a glyph.',
        ),
      ),
    );
  }
  private async report(d: Chronicle, opts: { id: number } | { remove: true }) {
    if ((await this.f.h.act('loreReport', { ...opts, month: d.month })).ok) {
      this.mode = 'vote';
      this.redraw();
    }
  }
  private vote(d: Chronicle) {
    const can = !d.closed && this.f.h.at('museum');
    return el(
      'article',
      { class: 'chron-read' },
      el('h3', {}, name(d.question)),
      ...d.answers.map((a, i) =>
        button(
          (d.vote === i ? '✓ ' : '') + name(a),
          async () => {
            if ((await this.f.h.act('loreVote', { month: d.month, choice: i })).ok) this.redraw();
          },
          { disabled: !can, class: d.vote === i ? 'primary' : '' },
        ),
      ),
      d.closed
        ? el(
            'p',
            {},
            d.solution === undefined
              ? L('Prove insufficienti. Il caso resta aperto.', 'Insufficient evidence. The case remains open.')
              : name(d.answers[d.solution]) + ' · ' + name(d.reason!),
          )
        : el(
            'p',
            { class: 'dim' },
            can
              ? L('Risposta privata, modificabile fino alla fine del mese.', 'Private answer, editable until month end.')
              : L('Per rispondere entra nella Hall of Fame.', 'Enter the Hall of Fame to answer.'),
          ),
      d.badge && el('strong', { class: 'chron-badge' }, L('✦ Interprete della valle', '✦ Interpreter of the valley')),
      d.reports.length > 0 && el('h3', {}, L('Ricostruzioni dei Club', 'Club theories')),
      ...d.reports.map((r) =>
        el(
          'article',
          { class: 'chron-read' },
          el('b', {}, r.clubname + ' · ' + r.byname),
          el('p', {}, r.body),
          r.stamp && button(r.stamp.serial, () => this.add(r.stamp!), small),
          !d.closed &&
            r.clubname === this.f.h.profile().club?.name &&
            this.f.h.profile().club?.leader &&
            button(L('Ritira', 'Withdraw'), () => this.report(d, { remove: true }), small),
        ),
      ),
    );
  }
  private prints(d: Chronicle) {
    const [a, b] = this.paper;
    const overlay = (p: Print, angle: number, opacity: number) =>
      '<g opacity="' + opacity + '" transform="rotate(' + angle + ')">' + stamp(p, this.reverse || p.type === tablet) + '</g>';
    const view = el('div', { class: 'paper', role: 'img', 'aria-label': this.paper.map((p) => describe(p)).join(' · ') });
    const paint = () => {
      view.innerHTML =
        '<svg viewBox="-36 -36 72 72">' + (a ? overlay(a, 0, b ? 0.72 : 1) : '') + (b ? overlay(b, this.rotation, 0.58) : '') + '</svg>';
    };
    paint();
    const angle = el('input', {
      type: 'range',
      min: -180,
      max: 180,
      value: this.rotation,
      'aria-label': L('Rotazione', 'Rotation'),
      on: {
        input: () => {
          this.rotation = +angle.value;
          paint();
        },
      },
    });
    return el(
      'section',
      {},
      a &&
        el(
          'div',
          { class: 'chron-read' },
          view,
          ...this.paper.map((p) =>
            line(
              el(
                'b',
                {},
                p.serial +
                  ' · ' +
                  describe(p) +
                  (p.variant === 'seal' && (p.type === tablet || this.reverse) ? ' · ' + symbols[p.motif ?? 0] : ''),
              ),
              button(
                '×',
                () => {
                  this.paper = this.paper.filter((x) => x !== p);
                  this.redraw();
                },
                small,
              ),
            ),
          ),
          line(
            button(
              this.reverse ? L('Dritto', 'Front') : L('Rovescio', 'Reverse'),
              () => {
                this.reverse = !this.reverse;
                this.redraw();
              },
              small,
            ),
            b && angle,
          ),
        ),
      el(
        'p',
        { class: 'dim' },
        L(
          'Scegli due impronte da sovrapporre. Puoi copiarle anche dalle tavole e dalle collezioni in mostra.',
          'Pick two rubbings to overlay. You can also copy tablets and museum exhibits.',
        ),
      ),
      this.filter(d),
      this.list(d),
    );
  }
  private filter(d: Chronicle) {
    return this.f.tabs(
      [[-1, L('Tutti', 'All')], ...d.people.map((id, i) => [i, peoples[id][0]] as [number, string])].map(
        ([i, v]) => [String(i), String(v)] as [string, string],
      ),
      String(this.group),
      (v) => {
        this.group = +v;
        this.page = 0;
      },
    );
  }
  private list(d: Chronicle) {
    const list = d.finds.filter((p) => this.group < 0 || p.people === d.people[this.group]);
    const start = this.page * 16;
    return el(
      'div',
      {},
      line(
        start > 0 &&
          button(
            '‹',
            () => {
              this.page--;
              this.redraw();
            },
            small,
          ),
        el('b', {}, String(list.length) + ' ' + t('finds')),
        list.length > start + 16 &&
          button(
            '›',
            () => {
              this.page++;
              this.redraw();
            },
            small,
          ),
      ),
      ...list
        .slice(start, start + 16)
        .map((p) =>
          button(
            el(
              'span',
              {},
              p.serial + ' · ' + label(p.type, p.serial) + ' · ' + describe(p) + (p.old ? ' · ' + L('Archivio', 'Archive') : ''),
            ),
            () => this.add(p),
            small,
          ),
        ),
    );
  }
  private notes(d: Chronicle) {
    const w = this.f.h.world(),
      size = 600,
      half = w.half,
      canvas = el('canvas', { width: size, height: size, class: 'chron-map' });
    const g = canvas.getContext('2d')!,
      k = size / 2 / half;
    const base = d.closed ? null : terrain(w, 0, 0, half, size, size);
    const draw = () => {
      if (!base) return;
      g.drawImage(base, 0, 0);
      const X = (x: number) => size / 2 + x * k,
        Y = (z: number) => size / 2 - z * k;
      const route = (path: Vec2[], color: string) => {
        g.strokeStyle = g.fillStyle = color;
        g.lineWidth = 3;
        g.beginPath();
        path.forEach((p) => {
          g.lineTo(X(p.x), Y(p.z));
          g.fillRect(X(p.x) - 3, Y(p.z) - 3, 6, 6);
        });
        g.stroke();
      };
      for (const p of d.finds)
        if (!p.old && (this.group < 0 || p.people === d.people[this.group])) {
          g.fillStyle = peoples[p.people][2];
          g.strokeStyle = 'white';
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(X(p.x), Y(p.z), 4, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      for (const n of d.notes) if (!n.old) route(n.points, n.shared ? '#f7d365' : '#472923');
      route(this.path, '#fcedba');
      route([this.f.h.me()], '#fff');
    };
    draw();
    canvas.onclick = (e) => {
      const b = canvas.getBoundingClientRect();
      if (this.path.length < 64)
        this.path.push({ x: (((e.clientX - b.left) / b.width) * 2 - 1) * half, z: (1 - ((e.clientY - b.top) / b.height) * 2) * half });
      draw();
    };
    const input = el('input', {
      name: 'lore-note',
      maxlength: 350,
      value: this.draft,
      placeholder: L('La mia ipotesi…', 'My theory…'),
      on: { input: () => (this.draft = input.value) },
    });
    const attach = el('input', { type: 'checkbox' }),
      copy = this.paper.find((p) => p.type !== tablet);
    const save = async (share: boolean) => {
      if (!this.draft.trim() && !this.path.length && !attach.checked) return;
      const res = await this.f.h.act('loreNote', {
        month: d.month,
        seed: w.seed,
        points: this.path,
        text: this.draft,
        share,
        serial: attach.checked ? copy?.serial : undefined,
      });
      if (res.ok) {
        this.path = [];
        this.draft = '';
        this.redraw();
      }
    };
    return el(
      'section',
      {},
      this.filter(d),
      !d.closed &&
        el(
          'div',
          { class: 'chron-notes' },
          canvas,
          el(
            'div',
            {},
            el(
              'p',
              {},
              L(
                'Tocca la carta per tracciare una rotta. Il quadrato bianco indica dove sei.',
                'Tap the map to plot a route. The white square marks your location.',
              ),
            ),
            button(
              L('Annulla punto', 'Undo point'),
              () => {
                this.path.pop();
                draw();
              },
              small,
            ),
            input,
            copy && el('label', {}, attach, L('Allega calco', 'Attach rubbing') + ' ' + copy.serial),
            line(
              button(L('Privato', 'Private'), () => save(false), small),
              d.club && button(L('Condividi col Club', 'Share with Club'), () => save(true), small),
            ),
          ),
        ),
      ...d.notes.map((n) =>
        el(
          'article',
          { class: 'chron-read' },
          line(
            el('b', {}, n.by),
            n.shared ? 'Club' : L('Privato', 'Private'),
            n.old && L('Carta precedente', 'Previous map'),
            n.mine &&
              !d.closed &&
              button(
                '×',
                async () => {
                  await this.f.h.act('loreNote', { remove: n.id, month: d.month, seed: w.seed });
                  this.redraw();
                },
                small,
              ),
          ),
          el('p', {}, n.text),
          n.mine &&
            !d.closed &&
            n.text &&
            this.f.h.profile().club?.leader &&
            sureButton(
              L('Pubblica per il Club', 'Publish for Club'),
              L('Pubblicare testo e calco per tutti?', 'Publish text and rubbing to everyone?'),
              () => this.report(d, { id: n.id }),
              small,
            ),
          n.old && n.points.length > 0 && el('small', {}, n.points.map((p) => Math.round(p.x) + ', ' + Math.round(p.z)).join(' → ')),
          n.print && button(n.print.serial, () => this.add(n.print!), small),
        ),
      ),
      this.list(d),
    );
  }
}
