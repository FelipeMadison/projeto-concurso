import type { Nota } from "../nucleo/fsrs.ts";

export const NOMES_NOTAS = ["Errei", "Difícil", "Bom", "Fácil"] as const;
/** As quatro notas do FSRS, cada uma com o prazo que ela daria. */
export function Notas({ previa, marcada, podem = [1, 2, 3, 4], teclas, escolher }: { previa?: readonly number[] | null; marcada?: Nota; podem?: readonly Nota[]; teclas?: boolean; escolher: (n: Nota) => void }) {
  return (
    <div className="lembrar" role="group" aria-label="Como foi lembrar?">
      {([1, 2, 3, 4] as const).map((n) => <button key={n} type="button" className={`nota n${n}`} aria-pressed={marcada === undefined ? undefined : marcada === n} disabled={!podem.includes(n)} onClick={() => escolher(n)}>
        <span>{NOMES_NOTAS[n - 1]}{teclas && <kbd>{n}</kbd>}</span>{previa && podem.includes(n) && <small>{previa[n - 1].toLocaleString("pt-BR")}d</small>}
      </button>)}
    </div>);
}
