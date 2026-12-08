import type { Catalog } from '../../shared/catalog';
import { $ } from './ui';

export interface Store {
  cat: Catalog;
  /** JSON of the last saved version, to know if there are unsaved changes */
  saved: string;
  /** uploads removed from products/categories: deleted from storage after the next save */
  trash: Set<string>;
  stlNew: number;
}
export const store: Store = { cat: null!, saved: '', trash: new Set(), stlNew: 0 };

export const go = (path: string) => { location.hash = `#/${path}`; };
export const dirty = () => !!store.cat && JSON.stringify(store.cat) !== store.saved;

/** call after every edit: shows/hides the save bar */
export function changed() {
  const d = dirty();
  $('#saveBar').classList.toggle('show', d);
  document.body.classList.toggle('has-changes', d);
}

let rerenderFn = () => {};
export const setRerender = (fn: () => void) => { rerenderFn = fn; };
/** draw the current screen again (e.g. after a change elsewhere) */
export const rerender = () => rerenderFn();
