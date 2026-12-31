// Per-table header-pin controller: native sticky when table fits its wrapper, transform fallback when it doesn't.

import { computePinTop, pinOffsetWatcher } from './offset';

const WRAPPER_NO_OVERFLOW = 'tableWrapperNoOverflow';
const HEADER_PINNED = 'tableHeaderPinned';
const PIN_OFFSET_VAR = '--table-pin-offset';
const PIN_ROWS_ATTR = 'data-pin-rows';
// Title row plus column names is common; more would hide too much of the page.
const MAX_PINNED_ROWS = 5;

type PinMode = 'off' | 'native' | 'fallback';

function isHeaderRow(row: HTMLTableRowElement): boolean {
  const cells = Array.from(row.cells);
  return cells.length > 0 && cells.every((c) => c.tagName === 'TH');
}

// Leading header rows, without cells that reach into the rows below them.
function countHeaderRows(table: HTMLTableElement): number {
  const rows = Array.from(table.rows);
  let count = 0;
  while (count < MAX_PINNED_ROWS && rows[count] && isHeaderRow(rows[count])) count++;
  const reachesBelow = () =>
    rows
      .slice(0, count)
      .some((row, i) => Array.from(row.cells).some((c) => i + c.rowSpan > count));
  while (count > 1 && reachesBelow()) count--;
  return count;
}

function isNestedTable(wrapper: HTMLElement): boolean {
  return wrapper.closest('table .tableWrapper') !== null;
}

function isLayoutInert(rect: DOMRectReadOnly): boolean {
  return rect.width === 0 && rect.height === 0;
}

const fallbackControllers = new Set<TablePinController>();
let fallbackScrollListener: (() => void) | null = null;
let fallbackRafPending = false;

function ensureFallbackListener() {
  if (fallbackScrollListener) return;
  fallbackScrollListener = () => {
    if (fallbackRafPending) return;
    fallbackRafPending = true;
    requestAnimationFrame(() => {
      fallbackRafPending = false;
      for (const ctrl of fallbackControllers) ctrl.updateFallbackOffset();
    });
  };
  document.addEventListener('scroll', fallbackScrollListener, {
    passive: true,
    capture: true,
  });
}

function maybeTeardownFallbackListener() {
  if (!fallbackScrollListener || fallbackControllers.size > 0) return;
  document.removeEventListener('scroll', fallbackScrollListener, {
    capture: true,
  });
  fallbackScrollListener = null;
  fallbackRafPending = false;
}

export class TablePinController {
  private wrapper: HTMLElement;
  private table: HTMLTableElement;
  private fitsObserver?: IntersectionObserver;
  private mode: PinMode = 'off';
  private rowsObserver?: ResizeObserver;
  private pinnedRows = 0;

  constructor(wrapper: HTMLElement, table: HTMLTableElement) {
    this.wrapper = wrapper;
    this.table = table;
    pinOffsetWatcher.acquire();
    this.fitsObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) this.evaluateFit(entry);
      },
      { root: this.wrapper, threshold: 1 },
    );
    this.fitsObserver.observe(this.table);
    this.measureRows();
    this.rowsObserver = new ResizeObserver(() => this.measureRows());
    this.rowsObserver.observe(this.table);
  }

  private headerHeight(): number {
    return Array.from(this.table.rows)
      .slice(0, this.pinnedRows)
      .reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
  }

  // Publishes on the wrapper, not on the rows: ProseMirror redraws rows whose attributes change.
  private measureRows() {
    const count = countHeaderRows(this.table);
    this.pinnedRows = count;
    if (this.wrapper.getAttribute(PIN_ROWS_ATTR) !== String(count)) {
      this.wrapper.setAttribute(PIN_ROWS_ATTR, String(count));
    }
    let top = 0;
    for (let i = 1; i < MAX_PINNED_ROWS; i++) {
      const name = `--table-pin-row-${i + 1}`;
      if (i >= count) {
        this.wrapper.style.removeProperty(name);
        continue;
      }
      top += this.table.rows[i - 1].getBoundingClientRect().height;
      this.wrapper.style.setProperty(name, `${top}px`);
    }
  }

  private evaluateFit(entry: IntersectionObserverEntry) {
    if (!this.isEligible()) {
      this.apply('off');
      return;
    }
    if (isLayoutInert(entry.boundingClientRect)) return;
    this.apply(entry.isIntersecting ? 'native' : 'fallback');
  }

  private isEligible(): boolean {
    return (
      !isNestedTable(this.wrapper) && this.pinnedRows > 0 &&
      !this.wrapper.hasAttribute('data-header-unpinned')
    );
  }

  private apply(next: PinMode) {
    if (next === this.mode) return;

    if (this.mode === 'fallback' && next !== 'fallback') {
      fallbackControllers.delete(this);
      maybeTeardownFallbackListener();
    }

    this.mode = next;
    const cls = this.wrapper.classList;

    if (next === 'off') {
      cls.remove(HEADER_PINNED);
      cls.remove(WRAPPER_NO_OVERFLOW);
      this.wrapper.style.removeProperty(PIN_OFFSET_VAR);
    } else if (next === 'native') {
      cls.add(HEADER_PINNED);
      cls.add(WRAPPER_NO_OVERFLOW);
      // Native mode reads --editor-pin-offset from :root; clear stale per-wrapper var from fallback.
      this.wrapper.style.removeProperty(PIN_OFFSET_VAR);
    } else if (next === 'fallback') {
      cls.add(HEADER_PINNED);
      cls.remove(WRAPPER_NO_OVERFLOW);
      fallbackControllers.add(this);
      ensureFallbackListener();
      // Avoid one stale-frame paint under translateY.
      this.updateFallbackOffset();
    }
  }

  updateFallbackOffset() {
    const pinTop = computePinTop();
    const tableRect = this.table.getBoundingClientRect();
    const rowHeight = this.headerHeight();
    if (!rowHeight) return;

    const active = tableRect.top < pinTop && tableRect.bottom > pinTop + rowHeight;

    if (active) {
      const offset = Math.min(pinTop - tableRect.top, tableRect.height - rowHeight);
      this.wrapper.style.setProperty(PIN_OFFSET_VAR, `${offset}px`);
    } else {
      this.wrapper.style.removeProperty(PIN_OFFSET_VAR);
    }
  }

  refresh() {
    this.measureRows();
    if (!this.isEligible()) {
      this.apply('off');
      return;
    }
    if (this.mode === 'off') {
      // Eligibility just flipped back on; re-trigger the observer so it
      // emits the current intersection state.
      this.fitsObserver?.unobserve(this.table);
      this.fitsObserver?.observe(this.table);
    }
  }

  destroy() {
    this.fitsObserver?.disconnect();
    this.fitsObserver = undefined;
    this.rowsObserver?.disconnect();
    this.rowsObserver = undefined;
    this.apply('off');
    pinOffsetWatcher.release();
  }
}

const controllers = new WeakMap<HTMLElement, TablePinController>();

export function attach(wrapper: HTMLElement) {
  if (controllers.has(wrapper)) return;
  const table = wrapper.querySelector(':scope > table') as HTMLTableElement | null;
  if (!table) return;
  controllers.set(wrapper, new TablePinController(wrapper, table));
}

export function detach(wrapper: HTMLElement) {
  const ctrl = controllers.get(wrapper);
  if (!ctrl) return;
  ctrl.destroy();
  controllers.delete(wrapper);
}

export function getController(wrapper: HTMLElement): TablePinController | undefined {
  return controllers.get(wrapper);
}
