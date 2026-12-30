/* Falhas que nao podem sumir, mesmo quando a tela que tentou gravar ja fechou. */
export const EVENTO_FALHA = "falha-ao-salvar";
export const avisarFalha = (recado: string) => { dispatchEvent(new CustomEvent(EVENTO_FALHA, { detail: recado })); };

/** Uma leitura que falha devolve o vazio e anota o nome, sem derrubar as outras. */
export const ouVazio = <T,>(nome: string, leitura: Promise<T>, vazio: T, falhas: string[]): Promise<T> =>
  leitura.catch((e) => { falhas.push(`${nome} (${e})`); return vazio; });
