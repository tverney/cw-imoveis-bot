/**
 * Read access to the cwimob.com.br inventory: the site's `index.json` listing
 * feed plus each property's page for the description.
 */

/** Site origin; `CW_SITE_URL` overrides it so tests can point at a local server. */
export const SITE_URL = new URL(process.env.CW_SITE_URL ?? "https://cwimob.com.br/");

const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 15 * 1000;

/** One entry of the site's `index.json`, as Hugo publishes it. */
interface RawListing {
  readonly codigo?: string;
  readonly title?: string;
  readonly modalidade?: string;
  readonly tipo?: string;
  readonly localizacao?: string;
  readonly preco?: number | string;
  readonly condominio?: number | string;
  readonly iptu?: number | string;
  readonly area?: string;
  readonly quarto?: string;
  readonly banheiro?: string;
  readonly vagas?: string;
  readonly image?: string;
  readonly permalink?: string;
  readonly date?: string;
  readonly descricao?: string;
  readonly mobilia?: string;
}

/** A property normalized for filtering and for the model. */
export interface Listing {
  /** Stable id: the permalink slug, e.g. `loc-507`. */
  readonly id: string;
  readonly codigo: string;
  readonly titulo: string;
  readonly modalidade: "venda" | "aluguel" | "outro";
  readonly tipo: string | null;
  readonly bairro: string | null;
  /** Sale price or monthly rent, in BRL. */
  readonly preco: number | null;
  readonly condominio: number | null;
  readonly iptu: number | null;
  /** Rent + condomínio + IPTU, for rentals only. */
  readonly totalMensal: number | null;
  readonly areaM2: number | null;
  readonly quartos: number | null;
  readonly banheiros: number | null;
  readonly vagas: number | null;
  readonly link: string;
  readonly foto: string | null;
  readonly publicadoEm: string | null;
  /** Free-text description; `listInventory` fills it only when the feed carries one. */
  readonly descricao: string | null;
  readonly mobilia: string | null;
}

/** Lowercases and strips accents so "Abraão" matches "abraao". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Parses "257,186m²", "1*", 3000 or "" into a number, or null. */
export function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value !== "string") return null;
  const match = value.replace(/\./g, "").replace(",", ".").match(/\d+(?:\.\d+)?/);
  if (match === null) return null;
  const parsed = Number(match[0]);
  return parsed > 0 ? parsed : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim().replace(/\s+/g, " ") : null;
}

/** Converts one raw feed entry, or returns null when it has no on-site permalink. */
export function normalize(raw: RawListing): Listing | null {
  const link = text(raw.permalink);
  if (link === null) return null;
  const url = new URL(link, SITE_URL);
  if (url.host !== SITE_URL.host) return null;
  const id = url.pathname.split("/").filter(Boolean).pop();
  if (id === undefined) return null;

  const modalidade = raw.modalidade === "venda" || raw.modalidade === "aluguel" ? raw.modalidade : "outro";
  const preco = toNumber(raw.preco);
  const condominio = toNumber(raw.condominio);
  const iptu = toNumber(raw.iptu);
  const bairro = text(raw.localizacao);
  const tipo = text(raw.tipo);
  return {
    id,
    codigo: text(raw.codigo) ?? id.toUpperCase(),
    titulo: text(raw.title) ?? id,
    modalidade,
    tipo: tipo === null ? null : tipo.toLowerCase(),
    // The CMS mixes spellings such as "KOBRASOL"/"Kobrasol"; title-case them.
    bairro: bairro === null ? null : bairro.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()),
    preco,
    condominio,
    iptu,
    totalMensal: modalidade === "aluguel" && preco !== null ? preco + (condominio ?? 0) + (iptu ?? 0) : null,
    areaM2: toNumber(raw.area),
    quartos: toNumber(raw.quarto),
    banheiros: toNumber(raw.banheiro),
    vagas: toNumber(raw.vagas),
    link: url.href,
    foto: text(raw.image),
    publicadoEm: text(raw.date),
    // Accepts plain text or HTML, so the feed can publish `.Plain` or `.Content`.
    descricao: typeof raw.descricao === "string" ? htmlToText(raw.descricao) || null : null,
    mobilia: text(raw.mobilia),
  };
}

async function fetchText(url: URL, accept: string): Promise<string> {
  const response = await fetch(url, {
    headers: { accept, "user-agent": "cw-bot/1.0 (+https://cwimob.com.br/)" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`GET ${url.pathname} answered ${response.status}`);
  return response.text();
}

interface Cached<T> {
  readonly at: number;
  readonly value: Promise<T>;
}

let inventory: Cached<readonly Listing[]> | undefined;
const pages = new Map<string, Cached<{ descricao: string | null; mobilia: string | null }>>();

function fresh<T>(entry: Cached<T> | undefined): entry is Cached<T> {
  return entry !== undefined && Date.now() - entry.at < CACHE_TTL_MS;
}

/** Every listing on the site, cached for ten minutes; a failed fetch is not cached. */
export function listInventory(): Promise<readonly Listing[]> {
  if (fresh(inventory)) return inventory.value;
  const value = fetchText(new URL("index.json", SITE_URL), "application/json").then((body) => {
    const parsed: unknown = JSON.parse(body);
    if (!Array.isArray(parsed)) throw new Error("index.json is not a list");
    return parsed.map((entry) => normalize(entry as RawListing)).filter((entry) => entry !== null);
  });
  const entry = { at: Date.now(), value };
  inventory = entry;
  value.catch(() => {
    if (inventory === entry) inventory = undefined;
  });
  return value;
}

/** Finds a listing by id (`loc-507`) or by código (`LOC. 507`, `loc507`). */
export function findListing(listings: readonly Listing[], reference: string): Listing | undefined {
  const key = fold(reference).replace(/[^a-z0-9]/g, "");
  if (key === "") return undefined;
  return (
    listings.find((listing) => listing.id.replace(/[^a-z0-9]/g, "") === key) ??
    listings.find((listing) => fold(listing.codigo).replace(/[^a-z0-9]/g, "") === key)
  );
}

/** Latin-1 entity names in code-point order from U+00A0, as HTML 4 defines them. */
const LATIN1 =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml".split(
    " ",
  );
const ENTITIES: Record<string, string> = {
  ...Object.fromEntries(LATIN1.map((name, index) => [name, String.fromCodePoint(0xa0 + index)])),
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", euro: "€", trade: "™",
};

/** Decodes numeric and common named HTML entities. */
export function decodeEntities(html: string): string {
  return html.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name] ?? whole;
  });
}

/** Turns an HTML fragment into plain text, one paragraph per line. */
export function htmlToText(html: string): string {
  const withBreaks = html.replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\b[^>]*>/gi, "\n");
  return decodeEntities(withBreaks.replace(/<[^>]+>/g, ""))
    .split("\n")
    .map((line) => line.replace(/[\s\u00a0]+/g, " ").trim())
    .filter((line) => line !== "")
    .join("\n");
}

/** Extracts the "Descrição" block and the furnishing line from a property page. */
export function parsePropertyPage(html: string): { descricao: string | null; mobilia: string | null } {
  const heading = html.search(/>\s*Descri(?:ção|&ccedil;&atilde;o)\s*<\/h\d>/i);
  let descricao: string | null = null;
  if (heading !== -1) {
    const rest = html.slice(heading);
    const start = rest.indexOf("</h");
    const ends = [rest.search(/<h\d[\s>]/i), rest.search(/<form[\s>]/i)].filter((index) => index > start);
    const block = rest.slice(rest.indexOf(">", start) + 1, ends.length > 0 ? Math.min(...ends) : undefined);
    descricao = htmlToText(block) || null;
  }
  const chair = html.match(/fa-chair[^<]*<\/i>\s*<\/span>([^<]+)</i);
  const mobilia = chair === null ? null : htmlToText(chair[1]) || null;
  return { descricao, mobilia };
}

/** One listing with its description, from the feed when present, else from its page. */
export async function getDetails(listing: Listing): Promise<Listing> {
  if (listing.descricao !== null) return listing;
  let entry = pages.get(listing.id);
  if (!fresh(entry)) {
    const value = fetchText(new URL(listing.link), "text/html").then(parsePropertyPage);
    const created = { at: Date.now(), value };
    entry = created;
    pages.set(listing.id, created);
    value.catch(() => {
      if (pages.get(listing.id) === created) pages.delete(listing.id);
    });
  }
  const page = await entry.value;
  return { ...listing, descricao: page.descricao, mobilia: listing.mobilia ?? page.mobilia };
}
