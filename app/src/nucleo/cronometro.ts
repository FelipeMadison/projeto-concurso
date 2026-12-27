/** Conta tempo so com a janela em foco e uso recente. Recebe um relogio monotonico. */
export class Cronometro {
  private inicio: number | null = null; private ultimo = 0; private questao: number; private foco = true; private parado = false;
  private agora: () => number; private emitir: (questao: number, ms: number) => void; private limite: number;
  constructor(agora: () => number, emitir: (questao: number, ms: number) => void, questao: number, limite = 300_000) { this.agora = agora; this.emitir = emitir; this.limite = limite; this.questao = questao; this.retomar(); }
  private retomar() { const t = this.agora(); this.ultimo = t; if (this.foco && !this.parado && this.inicio === null) this.inicio = t; }
  /** Fecha o trecho atual; depois de inatividade, conta so ate o ultimo uso mais o limite. */
  private fechar() {
    if (this.inicio === null) return;
    let de = this.inicio; const ate = Math.min(this.agora(), this.ultimo + this.limite); this.inicio = null;
    while (ate - de >= 1) { const ms = Math.round(Math.min(ate - de, 600_000)); if (ms >= 1) this.emitir(this.questao, ms); de += ms; }
  }
  atividade() { if (this.inicio !== null && this.agora() - this.ultimo > this.limite) this.fechar(); this.retomar(); }
  trocar(q: number) { if (q === this.questao) return; this.fechar(); this.questao = q; this.retomar(); }
  focar(f: boolean) { if (f === this.foco) return; if (!f) this.fechar(); this.foco = f; if (f) this.retomar(); }
  /** Grava o parcial sem contar como uso. */
  parcial() { if (this.inicio === null) return; const parado = this.agora() - this.ultimo > this.limite; this.fechar(); if (!parado && this.foco) this.inicio = this.agora(); }
  /** Para ate continuar(); voltar o foco da janela nao religa. */
  parar() { this.fechar(); this.parado = true; }
  continuar() { this.parado = false; this.retomar(); }
}
