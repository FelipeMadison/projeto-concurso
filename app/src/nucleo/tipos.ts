import type { Redacao } from "./escrita.ts";
import type { EditalDados, Marca } from "./edital.ts";
export type Config = { nome: string; primeira: number; quantidade: number; alternativas: "ABCDE" | "ABCD" | "CE"; descontoErro: number; anuladaPontua: boolean };
export type Item = { questao: number; gabarito: string | null; anulada: boolean };
export type Resposta = { questao: number; letra: string | null; confianca: number | null; pagina: number };
export type Revisao = { questao: number; letra: string | null; pagina: number };
export type Faixa = { nome: string; de: number; ate: number };
export type Modo = { modo: "aprendizagem" | "treinamento" | "simulado"; minutos: number | null; vista: boolean };
export type Causa = "nao_sabia" | "esqueci" | "confundi" | "leitura" | "tempo" | "outro";
export type Relato = { questao: number; causa: Causa | null; texto: string | null; certa: string };
export type Evento = { seq: number; id: string; criadoEm: string } & (
  | { tipo: "resposta"; corpo: Resposta }
  | { tipo: "tempo"; corpo: { questao: number; ms: number } }
  | { tipo: "gabarito"; corpo: { itens: Item[] } }
  | { tipo: "revisao"; corpo: Revisao }
  | { tipo: "materias"; corpo: { faixas: Faixa[] } }
  | { tipo: "modo"; corpo: Modo }
  | { tipo: "chave"; corpo: { total?: number; itens: Item[] } } // antes de concluir, so as questoes ja conferidas
  | { tipo: "conferida"; corpo: { questoes: number[] } }
  | { tipo: "montada"; corpo: { itens: [string, number][] } }
  | { tipo: "relato"; corpo: Relato }
  | { tipo: "conclusao"; corpo: { limiteSeq: number; regra: number } });
export type Caderno = { id: string; sha: string; config: Config; criadoEm: string; respondidas: number; concluido: boolean; temPdf: boolean; arquivado?: boolean; pagina: number; questao: number };

export type Rotina = { objetivo: "descobrir" | "base" | "edital"; nome: string; dias: number[]; minutos: number };
export type Ajustado = { dia: string; minutos: number; etapas: { id: string; minutos: number }[]; puladas: string[] };
export type Feita = { dia: string; etapa: string; feita: boolean; titulo: string; minutos: number };
export type Adiada = { caderno: string; acao: "adiar" | "recusar"; ate: string };
export type Geral = { seq: number; id: string; criadoEm: string } & ({ tipo: "rotina"; corpo: Rotina } | { tipo: "plano"; corpo: Ajustado } | { tipo: "feita"; corpo: Feita } | { tipo: "avaliacao"; corpo: Adiada } | { tipo: "favorita"; corpo: { caderno: string; questao: number; sim: boolean } } | { tipo: "lista"; corpo: { nome: string; filtros: string; sim: boolean } } | { tipo: "oculta"; corpo: { caderno: string; questao: number; sim: boolean; motivo: string } } | { tipo: "colecoes"; corpo: { ocultas: string[] } } | { tipo: "redacao"; corpo: Redacao } | { tipo: "topico"; corpo: { materia: string; topico: string; sim: boolean } } | { tipo: "revisao_opcoes"; corpo: { inseguros: boolean } } | { tipo: "cartao"; corpo: { id: string; materia: string; lembrou: boolean } } | { tipo: "edital"; corpo: EditalDados } | { tipo: "edital_marca"; corpo: Marca } | { tipo: "estado_local"; corpo: { chave: string; valor: unknown } });
/** Prova com o historico ja lido. */
export type Lida = { caderno: Caderno; eventos: Evento[]; iguais?: Map<number, string> };
export type Area = [number, number, number, number, number];
/** Questao completa, como veio da prova. `areas`: pagina, x, y, largura e altura no PDF, em pontos. */
export type Texto = { questao: number; materia: string | null; assunto: string | null; topico?: string | null; codigo: string | null; banca: string | null; orgao: string | null; prova: string | null; ano: number | null; apoio: string | null; enunciado: string; alternativas: string[]; areas: Area[]; figuras: Area[]; figura: boolean; ce: boolean; k?: number; caderno?: string; imagens?: number[]; soImagem?: boolean; comentada?: boolean; /** marca da questao do acervo; liga a resolucao comentada */ h?: string | null };
/** O que os filtros usam: c caderno, q questao, m materia, a assunto, b banca, o orgao, p prova, h igual em questoes repetidas, k a mesma questao no acervo. */
export type Indice = { c: string; q: number; m: string | null; a: string | null; b: string | null; o: string | null; p: string | null; ano: number | null; ce?: boolean | null; h: string | null; k: number | null };
