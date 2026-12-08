// Shared shape of a customer "print my file" request.
export type StlStatus = 'new' | 'quoted' | 'printing' | 'done';
export const STL_STATUSES: StlStatus[] = ['new', 'quoted', 'printing', 'done'];
export type ReplyVia = 'instagram' | 'whatsapp' | 'email';

export interface StlRequest {
  id: string;
  at: string;
  file: { key: string; name: string; size: number };
  name: string;
  via: ReplyVia;
  contact: string;
  colour: string;
  qty: number;
  note: string;
  lang: string;
  status: StlStatus;
  price?: number;
}

/** small summary kept as KV metadata, so the inbox lists without reading every record (must stay < 1 KB) */
export const summary = (r: StlRequest) => ({ f: r.file.name.slice(0, 80), n: r.name.slice(0, 60), s: r.status, at: r.at, v: r.via, q: r.qty, p: r.price });

export const recordKey = (id: string) => `stl:${id}`;
export const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{6,20}$/.test(id);
