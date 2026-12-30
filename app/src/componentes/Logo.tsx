/** Marca Orbita C: o "C" aberto com o losango ao centro. Cores fixas, iguais as do icone. */
export function Logo({ tamanho = 32, titulo }: { tamanho?: number; titulo?: string }) {
  return (
    <svg className="logo" width={tamanho} height={tamanho} viewBox="0 0 64 64" focusable="false" {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}>
      <rect width="64" height="64" rx="15" fill="#101827" />
      <path d="M 46.142136 17.857864 A 20 20 0 1 0 46.142136 46.142136 L 40.485281 40.485281 A 12 12 0 1 1 40.485281 23.514719 Z" fill="#F1F5F9" />
      <path d="M 34 25 L 41 32 L 34 39 L 27 32 Z" fill="#45E5AC" />
    </svg>);
}
