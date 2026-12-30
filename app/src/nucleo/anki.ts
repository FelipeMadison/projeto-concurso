/** Ida e volta com o Anki: .apkg (zip com um SQLite "collection.anki2") e texto separado por tabulacao. */
import { unzipSync, zipSync, strToU8 } from "fflate";
import type { SqlJsStatic } from "sql.js";

export type RevisaoAnki = { quando: string; nota: 1 | 2 | 3 | 4; ivl: number };
/** Onde o cartao esta na revisao; `due` e o dia (AAAA-MM-DD). */
export type EstadoAnki = { ivl: number; due: string; reps: number; lapses: number; revisoes: RevisaoAnki[] };
export type CartaoAnki = { id?: string; frente: string; verso: string; baralho: string; tags?: string[]; estado?: EstadoAnki };
export const LIMITES = { arquivo: 50e6, banco: 100e6, cartoes: 5000, campo: 4000 };
const SEP = "\x1f", BARALHO = "Concurso";

const paraHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>");
const NOMES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** So texto: nada do HTML de um baralho alheio chega a tela. */
export function semHtml(s: string): string {
  return s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "").replace(/\[sound:[^\]]*\]/g, "").replace(/<(br|\/p|\/div|\/li|\/tr)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => { if (e[0] !== "#") return NOMES[e.toLowerCase()] ?? m; const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; })
    .replace(/\n{3,}/g, "\n\n").trim();
}
function limpos(brutos: CartaoAnki[], limpar = semHtml): CartaoAnki[] {
  const l = brutos.map((c) => ({ frente: limpar(c.frente).slice(0, LIMITES.campo), verso: limpar(c.verso).slice(0, LIMITES.campo), baralho: c.baralho, ...(c.tags?.length && { tags: c.tags }), ...(c.estado && { estado: c.estado }) })).filter((c) => c.frente && c.verso);
  if (!l.length) throw new Error("Não achei cartões com frente e verso neste arquivo.");
  if (l.length > LIMITES.cartoes) throw new Error(`O arquivo tem mais de ${LIMITES.cartoes} cartões. Exporte um baralho por vez no Anki.`);
  return l;
}

/** Numero estavel a partir do texto: reexportar o mesmo cartao atualiza no Anki em vez de duplicar. */
function numero(s: string): number { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h; }

const ESQUEMA = `
CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn);
CREATE INDEX ix_cards_usn on cards (usn);
CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid);
CREATE INDEX ix_cards_sched on cards (did, queue, due);
CREATE INDEX ix_revlog_cid on revlog (cid);
CREATE INDEX ix_notes_csum on notes (csum);`;

const DIA = 86400000;
const noDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const distancia = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA);
/** Etiqueta do Anki nao tem espaco; "::" separa materia e assunto. */
const etiqueta = (s: string) => s.trim().replace(/\s+/g, "_");

export function criarApkg(SQL: SqlJsStatic, cartoes: CartaoAnki[], agora = Date.now()): Uint8Array {
  const db = new SQL.Database(), s = Math.floor(agora / 1000), modelo = 1700000000000;
  try {
    db.run(ESQUEMA);
    const campo = (name: string, ord: number) => ({ name, ord, sticky: false, rtl: false, font: "Arial", size: 20, media: [] });
    const models = { [modelo]: { id: modelo, name: "Concurso (frente e verso)", type: 0, mod: s, usn: -1, sortf: 0, did: 1, vers: [], tags: [], flds: [campo("Frente", 0), campo("Verso", 1)], req: [[0, "any", [0]]],
      tmpls: [{ name: "Cartão", ord: 0, qfmt: "{{Frente}}", afmt: "{{FrontSide}}<hr id=answer>{{Verso}}", did: null, bqfmt: "", bafmt: "" }],
      css: ".card { font-family: arial; font-size: 20px; text-align: left; color: black; background-color: white; }", latexPre: "\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n", latexPost: "\\end{document}" } };
    const baralho = (id: number, name: string) => ({ id, name, mod: s, usn: -1, desc: "", dyn: 0, conf: 1, collapsed: false, extendNew: 0, extendRev: 0, newToday: [0, 0], revToday: [0, 0], lrnToday: [0, 0], timeToday: [0, 0] });
    const nomes = [...new Set(cartoes.map((c) => `${BARALHO}::${c.baralho.replace(/::/g, " - ")}`))], ids = new Map(nomes.map((n) => [n, 1000000000 + numero(n)]));
    const decks = Object.fromEntries([baralho(1, "Default"), baralho(2000000000 + numero(BARALHO), BARALHO), ...nomes.map((n) => baralho(ids.get(n)!, n))].map((d) => [d.id, d]));
    const dconf = { 1: { id: 1, name: "Default", mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, new: { delays: [1, 10], ints: [1, 4, 7], initialFactor: 2500, order: 1, perDay: 20 }, rev: { perDay: 200, ease4: 1.3, ivlFct: 1, maxIvl: 36500, hardFactor: 1.2 }, lapse: { delays: [10], mult: 0, minInt: 1, leechFails: 8, leechAction: 0 }, dyn: false } };
    const conf = { nextPos: 1, estTimes: true, activeDecks: [1], sortType: "noteFld", timeLim: 0, sortBackwards: false, addToCur: true, curDeck: 1, newBury: true, newSpread: 0, dueCounts: true, curModel: String(modelo), collapseTime: 1200 };
    db.run("INSERT INTO col VALUES (1,?,?,?,11,0,0,0,?,?,?,?,'{}')", [s, agora, agora, JSON.stringify(conf), JSON.stringify(models), JSON.stringify(decks), JSON.stringify(dconf)]);
    const usados = new Set<number>(), hoje = noDia(new Date(agora)), logs = new Set<number>();
    cartoes.forEach((c, i) => {
      const chave = c.id ?? `${c.frente}${SEP}${c.verso}`;
      let id = 1000000000000 + numero(chave);
      while (usados.has(id)) id++;
      usados.add(id);
      const tags = (c.tags ?? []).map(etiqueta).filter(Boolean), e = c.estado, revisado = !!e && e.reps > 0;
      db.run("INSERT INTO notes VALUES (?,?,?,?,-1,?,?,?,?,0,'')", [id, `cc${chave.length > 40 ? numero(chave).toString(36) : chave}`, modelo, s, tags.length ? ` ${tags.join(" ")} ` : "", paraHtml(c.frente) + SEP + paraHtml(c.verso), c.frente, numero(c.frente)]);
      // revisado: cartao de revisao, com o prazo contado em dias desde a criacao da colecao (hoje)
      db.run("INSERT INTO cards VALUES (?,?,?,0,?,-1,?,?,?,?,?,?,?,0,0,0,0,'')", [id, id, ids.get(`${BARALHO}::${c.baralho.replace(/::/g, " - ")}`)!, s, revisado ? 2 : 0, revisado ? 2 : 0, revisado ? distancia(hoje, e.due) : i + 1, revisado ? e.ivl : 0, revisado ? 2500 : 0, e?.reps ?? 0, e?.lapses ?? 0]);
      let anterior = 0;
      for (const r of e?.revisoes ?? []) {
        let quando = Date.parse(r.quando); if (!Number.isFinite(quando)) continue;
        while (logs.has(quando)) quando++;
        logs.add(quando);
        db.run("INSERT INTO revlog VALUES (?,?,-1,?,?,?,2500,0,1)", [quando, id, r.nota, r.ivl, anterior]); anterior = r.ivl;
      }
    });
    return zipSync({ "collection.anki2": db.export(), media: strToU8("{}") });
  } finally { db.close(); }
}

export function lerApkg(SQL: SqlJsStatic, bytes: Uint8Array): CartaoAnki[] {
  if (bytes.length > LIMITES.arquivo) throw new Error("O arquivo passa de 50 MB. Exporte o baralho sem mídia no Anki.");
  let entradas: Record<string, Uint8Array>, grande = false, novo = false;
  try {
    // so o banco e descompactado: midia e o resto ficam no zip
    entradas = unzipSync(bytes, { filter: (f) => { if (f.name === "collection.anki21b") novo = true; if (f.name !== "collection.anki2" && f.name !== "collection.anki21") return false; if (f.originalSize > LIMITES.banco) { grande = true; return false; } return true; } });
  } catch { throw new Error("Este arquivo não é um .apkg válido."); }
  if (grande) throw new Error("O baralho é grande demais para importar.");
  // no formato novo do Anki o .anki2 que sobra e so um aviso
  if (novo && !entradas["collection.anki21"]) throw new Error("Este .apkg está no formato novo do Anki. Exporte de novo marcando \"Suporte a versões antigas do Anki\".");
  const dados = entradas["collection.anki21"] ?? entradas["collection.anki2"];
  if (!dados) throw new Error("Este arquivo não é um .apkg válido.");
  const db = new SQL.Database(dados);
  try {
    const decks = JSON.parse(String(db.exec("SELECT decks FROM col")[0]?.values[0]?.[0] || "{}")) as Record<string, { name?: string }>;
    const linhas = db.exec(`SELECT n.flds, c.did, n.tags, c.id, c.type, c.due, c.ivl, c.reps, c.lapses FROM notes n LEFT JOIN cards c ON c.id = (SELECT id FROM cards WHERE nid = n.id ORDER BY ord LIMIT 1) LIMIT ${LIMITES.cartoes + 1}`)[0]?.values ?? [];
    const estados = lerEstados(db, linhas);
    return limpos(linhas.map(([flds, did, tags, cid]) => {
      const etiquetas = String(tags ?? "").split(/\s+/).filter(Boolean).slice(0, 10).map((x) => x.replace(/_/g, " ").slice(0, 120)), estado = estados.get(Number(cid));
      const [frente = "", ...resto] = String(flds).split(SEP);
      return { frente, verso: resto.filter(Boolean).join("<br>"), baralho: (decks[String(did)]?.name ?? "").split("::").at(-1) ?? "", tags: etiquetas, estado };
    }));
  } catch (e) {
    throw e instanceof Error && /cartões|frente e verso/.test(e.message) ? e : new Error("Não consegui ler o banco deste .apkg.");
  } finally { db.close(); }
}

/** Progresso dos cartoes ja revisados. Banco sem as colunas ou o revlog so perde o progresso, nunca o texto. */
function lerEstados(db: InstanceType<SqlJsStatic["Database"]>, linhas: unknown[][]): Map<number, EstadoAnki> {
  const m = new Map<number, EstadoAnki>();
  try {
    const crt = Number(db.exec("SELECT crt FROM col")[0]?.values[0]?.[0]), base = noDia(new Date(crt * 1000));
    for (const [, , , id, tipo, due, ivl, reps, lapses] of linhas) {
      if (!Number(tipo) || !Number(reps) || !Number.isFinite(crt)) continue;
      // em aprendizado o prazo e um instante em segundos; em revisao, o numero do dia
      const data = Number(due) > 1e9 ? new Date(Number(due) * 1000) : new Date(Date.parse(base) + Number(due) * DIA + DIA / 2);
      if (!Number.isFinite(data.getTime())) continue;
      m.set(Number(id), { ivl: Math.max(0, Number(ivl) || 0), due: noDia(data), reps: Number(reps), lapses: Number(lapses) || 0, revisoes: [] });
    }
    for (const [cid, quando, nota, ivl] of db.exec("SELECT cid, id, ease, ivl FROM revlog ORDER BY id DESC LIMIT 100000")[0]?.values ?? []) {
      const e = m.get(Number(cid)), n = Number(nota);
      if (e && e.revisoes.length < 20 && (n === 1 || n === 2 || n === 3 || n === 4)) e.revisoes.unshift({ quando: new Date(Number(quando)).toISOString(), nota: n, ivl: Number(ivl) });
    }
  } catch { /* sem progresso */ }
  return m;
}

const celula = (s: string) => (/["\t\n\r]|^#/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function criarTsv(cartoes: CartaoAnki[]): string {
  return "#separator:tab\n#html:false\n#deck column:3\n" + cartoes.map((c) => [c.frente, c.verso, `${BARALHO}::${c.baralho}`].map(celula).join("\t")).join("\n") + "\n";
}
export function lerTsv(texto: string): CartaoAnki[] {
  if (texto.length > LIMITES.arquivo) throw new Error("O arquivo passa de 50 MB.");
  let t = texto.replace(/^\uFEFF/, ""), colBaralho = -1, puro = false;
  for (let m; (m = t.match(/^#([^:\n]*):?([^\n]*)\n?/)); t = t.slice(m[0].length)) {
    if (m[1].trim() === "deck column") colBaralho = Number(m[2]) - 1;
    else if (m[1].trim() === "html") puro = m[2].trim() === "false";
  }
  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c !== '"') campo += c; else if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
    else if (c === '"' && !campo) aspas = true;
    else if (c === "\t") { linha.push(campo); campo = ""; }
    else if (c === "\n") { linha.push(campo); linhas.push(linha); linha = []; campo = ""; if (linhas.length > LIMITES.cartoes) break; }
    else if (c !== "\r") campo += c;
  }
  if (campo || linha.length) linhas.push([...linha, campo]);
  return limpos(linhas.filter((l) => l.length > 1).map((l) => ({ frente: l[0], verso: l[1], baralho: (colBaralho >= 0 ? l[colBaralho] : "")?.split("::").at(-1) ?? "" })), puro ? (x) => x.trim() : semHtml);
}
