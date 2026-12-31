/** QR Code minimo (modo byte, correcao M, versoes 1 a 10: ate 213 bytes), o bastante para um endereco.
 *  nota: mascara fixa 0, sem escolher pela penalidade; qualquer mascara e valida para o leitor. */
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346], EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCOS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALINHA = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const EXP = new Array<number>(255), LOG = new Array<number>(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 0x11d; }
const vezes = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

export function correcao(dados: number[], n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) g = [...g, 0].map((c, j) => c ^ (j ? vezes(g[j - 1], EXP[i]) : 0));
  const r = new Array<number>(n).fill(0);
  for (const d of dados) { const f = d ^ r.shift()!; r.push(0); for (let i = 0; i < n; i++) r[i] ^= vezes(g[i + 1], f); }
  return r;
}
function palavras(texto: string): { v: number; w: number[] } {
  const b = [...new TextEncoder().encode(texto)];
  const i = TOTAL.findIndex((t, i) => (t - EC[i] * BLOCOS[i]) * 8 >= 4 + (i < 9 ? 8 : 16) + b.length * 8);
  if (i < 0) throw new Error("Texto longo demais para o QR Code.");
  const cap = TOTAL[i] - EC[i] * BLOCOS[i];
  let bits = "0100" + b.length.toString(2).padStart(i < 9 ? 8 : 16, "0") + b.map((x) => x.toString(2).padStart(8, "0")).join("");
  bits += "0".repeat(Math.min(4, cap * 8 - bits.length)); bits += "0".repeat((8 - (bits.length % 8)) % 8);
  const d = (bits.match(/.{8}/g) ?? []).map((x) => parseInt(x, 2));
  for (let k = 0; d.length < cap; k++) d.push(k % 2 ? 17 : 236);
  // blocos curtos primeiro; os dados e a correcao saem intercalados
  const n = BLOCOS[i], curto = Math.floor(cap / n), longos = cap % n, blocos: number[][] = [];
  for (let j = 0, p = 0; j < n; j++) { const t = curto + (j >= n - longos ? 1 : 0); blocos.push(d.slice(p, (p += t))); }
  const ecs = blocos.map((x) => correcao(x, EC[i])), w: number[] = [];
  for (let k = 0; k <= curto; k++) for (const x of blocos) if (k < x.length) w.push(x[k]);
  for (let k = 0; k < EC[i]; k++) for (const x of ecs) w.push(x[k]);
  return { v: i + 1, w };
}
const bch = (valor: number, poli: number, grau: number) => { let r = valor << grau; for (let i = 17; i >= 0; i--) if ((r >> (i + grau)) & 1) r ^= poli << i; return (valor << grau) | r; };

export function matrizQr(texto: string): boolean[][] {
  const { v, w } = palavras(texto), n = 17 + 4 * v;
  const m = Array.from({ length: n }, () => new Array<boolean>(n).fill(false)), fixo = m.map((l) => l.slice());
  const por = (y: number, x: number, c: boolean) => { if (y >= 0 && y < n && x >= 0 && x < n) { m[y][x] = c; fixo[y][x] = true; } };
  for (let i = 0; i < n; i++) { por(6, i, i % 2 === 0); por(i, 6, i % 2 === 0); }
  for (const [cy, cx] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); por(cy + y, cx + x, d !== 2 && d !== 4); }
  const a = ALINHA[v - 1];
  // os alinhamentos sobre a linha de sincronismo existem; so os tres cantos dos localizadores ficam de fora
  for (const cy of a) for (const cx of a) if (!((cy === 6 && (cx === 6 || cx === a.at(-1))) || (cx === 6 && cy === a.at(-1)))) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) por(cy + y, cx + x, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  // formato: correcao M (00) com mascara 0
  const f = bch(0, 0x537, 10) ^ 0x5412, bit = (i: number) => ((f >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) por(i, 8, bit(i));
  por(7, 8, bit(6)); por(8, 8, bit(7)); por(8, 7, bit(8));
  for (let i = 9; i < 15; i++) por(8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) por(8, n - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) por(n - 15 + i, 8, bit(i));
  por(n - 8, 8, true);
  if (v >= 7) { const t = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const c = ((t >> i) & 1) === 1, x = n - 11 + (i % 3), y = Math.floor(i / 3); por(y, x, c); por(x, y, c); } }
  // dados em zigue-zague, de baixo para cima, pulando a coluna de sincronismo
  let k = 0;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const x = col - j, y = ((col + 1) & 2) === 0 ? n - 1 - i : i;
      if (fixo[y][x]) continue;
      const b = k < w.length * 8 && ((w[k >> 3] >> (7 - (k & 7))) & 1) === 1;
      k++; m[y][x] = b !== ((x + y) % 2 === 0);
    }
  }
  return m;
}
export function qrSvg(texto: string): string {
  const m = matrizQr(texto), n = m.length + 8;
  const d = m.flatMap((l, y) => l.map((c, x) => (c ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
