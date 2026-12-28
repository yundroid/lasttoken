import { LOOKS, PERKS, type Look, type LookId, type PerkId } from '../config/shop';
import { nextPrice, type Progress } from '../core/shop';
import { formatNumber, text } from '../i18n/strings';
import { h } from './dom';

export interface ShopActions {
  buyPerk(id: PerkId): void;
  chooseLook(id: LookId): void;
}

/** The workshop: spends points earned in runs on looks of the light dot and lasting features. */
export class ShopPanel {
  readonly element = h('section', 'shop');
  private readonly balance = h('div', 'balance');
  private readonly looks = h('div', 'looks');
  private readonly perks = h('div', 'perks');

  constructor(private readonly actions: ShopActions, close: () => void) {
    const done = h('button', 'primary', text('close'));
    done.addEventListener('click', close);
    this.element.append(
      h('div', 'shop-head', h('h2', '', text('shop')), this.balance, done),
      h('h3', '', text('features')), this.perks,
      h('h3', '', text('looks')), this.looks,
    );
  }

  update(p: Readonly<Progress>): void {
    this.balance.textContent = `${formatNumber(p.points)} ${text('points')}`;
    this.perks.replaceChildren(...PERKS.map(({ id, prices }) => {
      const level = p.perks[id];
      const price = nextPrice(p, id);
      const buy = h('button', price !== null && price > p.points ? 'poor' : '', price === null ? text('complete') : formatNumber(price));
      buy.type = 'button';
      buy.disabled = price === null;
      if (price !== null) buy.setAttribute('aria-label', `${text(`perk_${id}`)}: ${formatNumber(price)} ${text('points')}`);
      buy.addEventListener('click', () => this.actions.buyPerk(id));
      const pips = h('div', 'pips', ...prices.map((_, i) => h('i', i < level ? 'on' : '')));
      return h('div', 'perk', h('div', '', h('b', '', text(`perk_${id}`)), h('small', '', text(`perkHint_${id}`)), pips), buy);
    }));
    this.looks.replaceChildren(...LOOKS.map((look) => {
      const owned = p.looks.includes(look.id);
      const used = p.look === look.id;
      const state = used ? text('inUse') : owned ? text('use') : formatNumber(look.price);
      const b = h('button', !owned && look.price > p.points ? 'look poor' : 'look', text(`look_${look.id}`), h('small', '', state));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(used));
      b.prepend(preview(look));
      b.addEventListener('click', () => this.actions.chooseLook(look.id));
      return b;
    }));
  }
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

/** Still picture of the shapes drawn by the token shader. */
function preview(look: Look): SVGElement {
  const fill = css(look.color);
  const shapes: Record<LookId, string> = {
    dot: `<circle r="7" fill="${fill}"/>`,
    ring: `<circle r="8" fill="none" stroke="${fill}" stroke-width="4"/>`,
    spark: `<path d="M0-15Q2-2 15 0Q2 2 0 15Q-2 2-15 0Q-2-2 0-15Z" fill="${fill}"/>`,
    diamond: `<path d="M0-12L8 0L0 12L-8 0Z" fill="${fill}"/>`,
    ember: `<path d="M0-9L4-5L9-4L6 1L6 7L0 6L-6 7L-6 1L-9-4L-4-5Z" fill="${fill}" stroke="${fill}" stroke-width="2" stroke-linejoin="round"/>`,
    twin: `<circle cx="-6" cy="-4" r="5" fill="${fill}"/><circle cx="6" cy="4" r="5" fill="${fill}"/>`,
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-26 -26 52 52');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<circle r="19" fill="${css(look.halo)}" opacity="0.75"/>${shapes[look.id]}`;
  return svg;
}
