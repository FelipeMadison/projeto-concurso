import { Icone } from "./Icone.tsx";

export type ItemNavegador = { id: string; ordem: number; respondida: boolean; revisar: boolean };

/** Grade rapida das questoes da pagina: respondida, em branco ou marcada para revisao. */
export function NavegadorProva({ itens }: { itens: ItemNavegador[] }) {
  const ir = (id: string) => { const q = document.querySelector<HTMLElement>(`article.q[data-id="${id}"]`); q?.focus({ preventScroll: true }); q?.scrollIntoView({ block: "start" }); };
  return <div role="group" className="navegador" aria-label="Questões desta página">{itens.map((i) => { const dito = `Questão ${i.ordem}: ${i.respondida ? "respondida" : "em branco"}${i.revisar ? ", marcada para revisão" : ""}`;
    return <button type="button" key={i.id} className={i.respondida ? "respondida" : "vazia"} data-revisar={i.revisar || undefined} aria-label={dito} title={dito} onClick={() => ir(i.id)}>{i.ordem}{i.revisar && <Icone nome="bandeira" cheio tamanho={12} />}</button>; })}</div>;
}
