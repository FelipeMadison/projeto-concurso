/** Emblema do Projeto Concurso: livro aberto e marcador com o "check" em ambar. As cores vem do tema (--logo-*). */
export function Logo({ tamanho = 32, titulo }: { tamanho?: number; titulo?: string }) {
  return (
    <svg className="logo" width={tamanho} height={tamanho} viewBox="0 0 64 64" focusable="false" {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}>
      <rect className="logo-fundo" x="1" y="1" width="62" height="62" rx="15" />
      <path className="logo-livro" d="M11 22c7-2.500 14-1.500 19.500 3v24c-5.500-3.800-12.500-4.800-19.500-3zM53 33v13c-7-1.800-14-.8-19.500 3V39z" />
      <path className="logo-marca" d="M22 30.500l6.500-5.500 5.500 6.500L46 13h9v19l-4.500-3.500L46 32v-9L34.500 41z" />
    </svg>);
}
