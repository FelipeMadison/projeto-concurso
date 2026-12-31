/** Paginas oficiais de provas e gabaritos (2024-2026). O aplicativo so mostra o link: quem baixa e voce, no site da banca. */
export type Fonte = { grupo: string; nome: string; banca: string; url: string };
const INEP = "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais";
export const CATALOGO: Fonte[] = [
  { grupo: "Nacionais", nome: "CNU / CPNU — Concurso Nacional Unificado", banca: "MGI", url: "https://www.gov.br/gestao/pt-br/concursonacional" },
  { grupo: "Magistratura", nome: "ENAM — Exame Nacional da Magistratura", banca: "Enfam", url: "https://www.enfam.jus.br/enam/" },
  { grupo: "Saúde", nome: "ENARE — Residência", banca: "Ebserh", url: "https://www.gov.br/ebserh/pt-br/ensino-e-pesquisa/exame-nacional-de-residencia-enare" },
  { grupo: "Saúde", nome: "Enamed — Formação Médica", banca: "Inep", url: `${INEP}/enamed/provas-e-gabaritos` },
  { grupo: "Educação", nome: "PND — Prova Nacional Docente", banca: "Inep", url: `${INEP}/prova-nacional-docente` },
  { grupo: "Segurança", nome: "Polícia Federal e outros do Cebraspe", banca: "Cebraspe", url: "https://www.cebraspe.org.br/concursos" },
  { grupo: "Tribunais", nome: "Tribunais — concursos da FGV", banca: "FGV", url: "https://conhecimento.fgv.br/concursos" },
  { grupo: "Tribunais", nome: "Tribunais — concursos da FCC", banca: "FCC", url: "https://www.concursosfcc.com.br/" },
  { grupo: "Bancos", nome: "Bancos — Banco do Brasil, Caixa e outros", banca: "Cesgranrio", url: "https://www.cesgranrio.org.br/" },
];
