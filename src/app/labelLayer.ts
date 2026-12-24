import type { Insets, Viewport } from '../engine/viewer';

export interface ScreenLabel {
  readonly id: string;
  readonly text: string;
  readonly detail?: string | undefined;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly side?: 'kiri' | 'kanan';
  readonly tone?: 'terang' | 'redup' | 'emas';
}

interface Entry {
  readonly element: HTMLDivElement;
  readonly title: HTMLSpanElement;
  readonly detail: HTMLSpanElement;
  readonly line: SVGPolylineElement;
  readonly dot: SVGCircleElement;
  used: boolean;
}

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Label DOM di atas kanvas, sehingga teksnya selalu tajam. Dua gaya: keterangan bergaris
 * penunjuk untuk mesin, dan label mengambang untuk ruang keadaan.
 */
export class LabelLayer {
  private readonly root: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly entries = new Map<string, Entry>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.svg = document.createElementNS(SVG, 'svg');
    root.append(this.svg);
  }

  clear(): void {
    for (const id of [...this.entries.keys()]) this.remove(id);
  }

  private remove(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.element.remove();
    entry.line.remove();
    entry.dot.remove();
    this.entries.delete(id);
  }

  private entry(label: ScreenLabel): Entry {
    let entry = this.entries.get(label.id);
    if (!entry) {
      const element = document.createElement('div');
      const title = document.createElement('span');
      const detail = document.createElement('span');
      title.className = 'label-title';
      detail.className = 'label-detail';
      element.append(title, detail);
      const line = document.createElementNS(SVG, 'polyline');
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('r', '2.6');
      this.svg.append(line, dot);
      this.root.append(element);
      entry = { element, title, detail, line, dot, used: true };
      this.entries.set(label.id, entry);
    }
    entry.used = true;
    if (entry.title.textContent !== label.text) entry.title.textContent = label.text;
    const detail = label.detail ?? '';
    if (entry.detail.textContent !== detail) entry.detail.textContent = detail;
    return entry;
  }

  private begin(): void {
    for (const entry of this.entries.values()) entry.used = false;
  }

  private finish(): void {
    for (const [id, entry] of this.entries) if (!entry.used) this.remove(id);
  }

  /** Label di kolom kiri dan kanan objek, dengan garis penunjuk yang tidak saling menimpa. */
  drawCallouts(labels: readonly ScreenLabel[], viewport: Viewport, insets: Insets): void {
    this.begin();
    const left = insets.left + 14;
    const right = viewport.width - insets.right - 14;
    const top = insets.top + 18;
    const bottom = viewport.height - insets.bottom - 26;
    for (const side of ['kiri', 'kanan'] as const) {
      const shown = labels.filter((l) => l.side === side && l.visible && l.x > left - 40 && l.x < right + 40 && l.y > top - 30 && l.y < bottom + 30).toSorted((a, b) => a.y - b.y);
      if (shown.length === 0) continue;
      const compact = viewport.width < 900;
      const reach = compact ? 26 : 64;
      const edge = side === 'kanan' ? Math.max(...shown.map((l) => l.x)) + reach : Math.min(...shown.map((l) => l.x)) - reach;
      const width = Math.max(...shown.map((l) => Math.max(l.text.length * 7.9, (l.detail?.length ?? 0) * 6.7))) + 16;
      const column = side === 'kanan' ? Math.min(edge, right - width) : Math.max(edge, left + width);
      const slots = shown.map((l) => ({ label: l, y: l.y - 14, height: l.detail ? 38 : 22 }));
      // Dorong ke bawah lalu ke atas sampai tidak ada yang bertumpuk.
      for (let i = 1; i < slots.length; i++) slots[i].y = Math.max(slots[i].y, slots[i - 1].y + slots[i - 1].height + 4);
      const last = slots[slots.length - 1];
      last.y = Math.min(last.y, bottom - last.height);
      for (let i = slots.length - 2; i >= 0; i--) slots[i].y = Math.min(slots[i].y, slots[i + 1].y - slots[i].height - 4);
      for (const { label, y } of slots) {
        const { element, line, dot } = this.entry(label);
        element.className = `label callout ${side}`;
        element.style.transform = side === 'kanan' ? `translate(${column}px, ${y}px)` : `translate(${column}px, ${y}px) translateX(-100%)`;
        const anchorY = y + 11;
        const elbow = side === 'kanan' ? column - 22 : column + 22;
        line.setAttribute('points', `${label.x},${label.y} ${elbow},${anchorY} ${side === 'kanan' ? column - 7 : column + 7},${anchorY}`);
        dot.setAttribute('cx', String(label.x));
        dot.setAttribute('cy', String(label.y));
        line.style.display = '';
        dot.style.display = '';
      }
    }
    this.finish();
  }

  /** Label kecil yang menempel langsung di titiknya; yang bertabrakan disembunyikan. */
  drawTags(labels: readonly ScreenLabel[], viewport: Viewport, insets: Insets): void {
    this.begin();
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    const order = labels.toSorted((a, b) => Number(b.tone === 'emas') - Number(a.tone === 'emas'));
    for (const label of order) {
      const w = Math.max(label.text.length * 7.6, (label.detail?.length ?? 0) * 6.6) + 10;
      const h = label.detail ? 34 : 19;
      const box = { x: label.x - w / 2, y: label.y - h, w, h };
      const inside = box.x > insets.left + 4 && box.x + w < viewport.width - insets.right - 4 && box.y > insets.top && label.y < viewport.height - insets.bottom;
      const clash = taken.some((t) => box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h);
      if (!label.visible || !inside || clash) continue;
      taken.push(box);
      const { element, line, dot } = this.entry(label);
      element.className = `label tag ${label.tone ?? 'terang'}${label.text.endsWith('⟩') ? ' ket' : ''}`;
      element.style.transform = `translate(${label.x}px, ${label.y}px) translate(-50%, -100%)`;
      line.style.display = 'none';
      dot.style.display = 'none';
    }
    this.finish();
  }
}
