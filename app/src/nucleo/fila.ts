export type EstadoFila = "salvo" | "salvando" | "falhou";
type Tarefa = { fazer: () => Promise<unknown>; ok: () => void; desistir?: (e: unknown) => void };
/** Grava um registro por vez, na ordem. Se falhar, para e repete o mesmo registro.
 *  Com umaVez, a falha volta para quem pediu e a fila segue. */
export class Fila {
  private itens: Tarefa[] = []; private rodando = false; private esperas: { ok: () => void; no: (e: unknown) => void }[] = []; estado: EstadoFila = "salvo"; motivo = "";
  private avisar: (e: EstadoFila, motivo: string) => void;
  constructor(avisar: (e: EstadoFila, motivo: string) => void) { this.avisar = avisar; }
  por<T>(fazer: () => Promise<T>, umaVez = false) { return new Promise<T>((ok, no) => { let v: T; this.itens.push({ fazer: async () => { v = await fazer(); }, ok: () => ok(v), desistir: umaVez ? no : undefined }); if (this.estado !== "falhou") void this.andar(); }); }
  private muda(e: EstadoFila, m = "") { this.estado = e; this.motivo = m; this.avisar(e, m); }
  async andar() {
    if (this.rodando) return; this.rodando = true;
    while (this.itens.length) {
      this.muda("salvando"); const t = this.itens[0];
      try { await t.fazer(); } catch (e) {
        if (t.desistir) { this.itens.shift(); t.desistir(e); continue; }
        this.rodando = false; this.muda("falhou", String(e)); this.esperas.splice(0).forEach((x) => x.no(e)); return;
      }
      this.itens.shift(); t.ok();
    }
    this.rodando = false; this.muda("salvo"); this.esperas.splice(0).forEach((x) => x.ok());
  }
  /** Resolve quando nao houver nada por gravar; rejeita se a gravacao falhar. */
  vazia() { return this.estado === "falhou" ? Promise.reject(this.motivo) : this.itens.length ? new Promise<void>((ok, no) => this.esperas.push({ ok, no })) : Promise.resolve(); }
}
