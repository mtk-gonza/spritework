/**
 * Minimal but round-trip friendly reader/writer for the server's `items.xml`.
 *
 * The editor only needs item ids, names and a handful of attributes, so this parser
 * keeps every original attribute plus the inner XML verbatim. Unknown tags and
 * attributes therefore survive a load → edit name → save cycle.
 */

export interface ServerItem {
  /** First id (for ranged entries `fromid`/`toid`). */
  id: number;
  fromId?: number;
  toId?: number;
  name?: string;
  /** All attributes of the opening tag, in their original order. */
  attributes: Record<string, string>;
  /** Inner XML (e.g. `<attribute key="..." value="..."/>` lines). */
  inner: string;
}

export interface ItemsXmlDocument {
  items: ServerItem[];
  /** Every id covered by an entry (ranges are expanded). */
  byId: Map<number, ServerItem>;
  /** Number of ranged entries. */
  ranges: number;
}

const ATTR_RE = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function parseAttributes(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ATTR_RE.exec(source))) out[m[1]] = m[2] ?? m[3] ?? '';
  return out;
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Parse an items.xml document. Throws when the text contains no item entries at all. */
export function parseItemsXml(text: string): ItemsXmlDocument {
  const items: ServerItem[] = [];
  const byId = new Map<number, ServerItem>();
  let ranges = 0;
  const openRe = /<item\b([^>]*?)(\/?)>/g;
  let match: RegExpExecArray | null;
  while ((match = openRe.exec(text))) {
    const attributes = parseAttributes(match[1]);
    let inner = '';
    if (!match[2]) {
      const close = text.indexOf('</item>', openRe.lastIndex);
      if (close === -1) break;
      inner = text.slice(openRe.lastIndex, close);
      openRe.lastIndex = close + '</item>'.length;
    }
    const fromId = attributes.fromid ? Number(attributes.fromid) : undefined;
    const toId = attributes.tobid ? Number(attributes.tobid) : undefined;
    const id = attributes.id ? Number(attributes.id) : (fromId ?? 0);
    if (!Number.isFinite(id) || id <= 0) continue;
    const item: ServerItem = { id, fromId, toId, name: attributes.name, attributes, inner };
    items.push(item);
    if (fromId && toId && toId >= fromId) {
      ranges++;
      const limit = Math.min(toId, fromId + 100_000);
      for (let i = fromId; i <= limit; i++) if (!byId.has(i)) byId.set(i, item);
    } else if (!byId.has(id)) byId.set(id, item);
  }
  if (!items.length && !/<items\b/i.test(text)) {
    throw new Error('El archivo no parece un items.xml (no se encontraron etiquetas <item>).');
  }
  return { items, byId, ranges };
}

/** Serialize a document back to items.xml. */
export function serializeItemsXml(doc: ItemsXmlDocument): string {
  const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', '<items>'];
  for (const item of doc.items) {
    const attrs: Array<[string, string]> = [];
    if (item.fromId && item.toId) {
      attrs.push(['fromid', String(item.fromId)], ['tobid', String(item.toId)]);
    } else {
      attrs.push(['id', String(item.id)]);
    }
    if (item.name) attrs.push(['name', item.name]);
    for (const [key, value] of Object.entries(item.attributes)) {
      if (key === 'id' || key === 'fromid' || key === 'tobid' || key === 'name') continue;
      attrs.push([key, value]);
    }
    const open = attrs.map(([k, v]) => `${k}="${escapeXml(v)}"`).join(' ');
    if (!item.inner.trim()) {
      lines.push(`\t<item ${open}/>`);
      continue;
    }
    const body = item.inner
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `\t\t${line}`)
      .join('\n');
    lines.push(`\t<item ${open}>`, body, '\t</item>');
  }
  lines.push('</items>', '');
  return lines.join('\n');
}

export function itemName(doc: ItemsXmlDocument | null | undefined, id: number): string | undefined {
  return doc?.byId.get(id)?.name;
}

/** Read an attribute from an entry, including the `<attribute key="..." value="..."/>` children. */
export function itemAttribute(item: ServerItem, key: string): string | undefined {
  if (item.attributes[key] !== undefined) return item.attributes[key];
  const re = new RegExp(`<attribute\\s+key\\s*=\\s*"(?:${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})"\\s+value\\s*=\\s*"([^"]*)"`, 'i');
  return re.exec(item.inner)?.[1];
}

/** Change or add `<attribute key="..." value="..."/>` inside an entry. */
export function setItemAttribute(item: ServerItem, key: string, value: string | undefined): void {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<attribute\\s+key\\s*=\\s*"${escapedKey}"\\s+value\\s*=\\s*"[^"]*"\\s*/>\\s*`, 'i');
  item.inner = item.inner.replace(re, '');
  if (value === undefined) return;
  item.inner = `${item.inner.trimEnd()}\n\t\t<attribute key="${escapeXml(key)}" value="${escapeXml(value)}"/>`;
}
