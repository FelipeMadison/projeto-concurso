import type { Tentativa } from "./materias.ts";
import { dia } from "./revisao.ts";

export type Semana = { de: string; novas: number; certas: number; repetidas: number };
export type Panorama = { novas: number; certas: number; repetidas: number; repetidasCertas: number; hoje: number; dias: number; semanas: Semana[] };
/** Numeros gerais e as ultimas semanas, da mais antiga para a de hoje. `dias`: dias com estudo nas ultimas quatro semanas. */
export function panorama(l: Tentativa[], agora: Date, quantas = 12): Panorama {
  const hoje = dia(agora), segunda = dia(agora, -((agora.getDay() + 6) % 7)), semanas: Semana[] = Array.from({ length: quantas }, (_, i) => ({ de: dia(segunda + "T12:00", -7 * (quantas - 1 - i)), novas: 0, certas: 0, repetidas: 0 }));
  const p: Panorama = { novas: 0, certas: 0, repetidas: 0, repetidasCertas: 0, hoje: 0, dias: 0, semanas }, quatro = dia(agora, -27), dias = new Set<string>();
  for (const t of l) {
    const d = dia(t.em), s = semanas.findLast((x) => x.de <= d); if (d === hoje) p.hoje++; if (d >= quatro && d <= hoje) dias.add(d);
    if (t.primeira) { p.novas++; if (t.certa) p.certas++; if (s) { s.novas++; if (t.certa) s.certas++; } } else { p.repetidas++; if (t.certa) p.repetidasCertas++; if (s) s.repetidas++; }
  }
  p.dias = dias.size; return p;
}
