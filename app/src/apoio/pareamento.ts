/** Pareia prova e gabarito pelo nome do arquivo (ex.: "prova_X" + "gabarito_X"). */
const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const nomeDeGabarito = (nome: string) => /gabarito|(^|[^a-z])gab([^a-z]|$)|respostas/.test(semAcento(nome));

const chave = (nome: string) => semAcento(nome).split(/[^a-z0-9]+/).join(" ")
  .replace(/\b(gabaritos?|gab|respostas?|provas?|caderno|questoes|definitivos?|preliminar(es)?|oficial|objetivas?|de|da|do)\b/g, " ").split(" ").filter(Boolean).join(" ");

/** Indice do gabarito → indice da prova. So pareia quando nao ha duvida. */
export function parear(provas: string[], gabaritos: string[]): Map<number, number> {
  const pares = new Map<number, number>(), tomadas = new Set<number>();
  if (provas.length === 1 && gabaritos.length === 1) return pares.set(0, 0);
  const kp = provas.map(chave), kg = gabaritos.map(chave);
  kg.forEach((k, g) => {
    const iguais = kp.flatMap((x, p) => (x === k ? [p] : []));
    if (iguais.length === 1 && kg.filter((x) => x === k).length === 1 && !tomadas.has(iguais[0])) { pares.set(g, iguais[0]); tomadas.add(iguais[0]); }
  });
  return pares;
}
