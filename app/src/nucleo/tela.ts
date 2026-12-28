/** Maior area de desenho: acima disso o WebView pode deixar a pagina em branco. */
export const MAX_PIXELS = 16_000_000;
/** A escala pedida, reduzida quando a imagem passaria do limite. */
export const limitar = (escala: number, largura: number, altura: number) => Math.min(escala, Math.sqrt(MAX_PIXELS / (largura * altura)));
