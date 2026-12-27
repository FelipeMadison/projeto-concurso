import { cpSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
// Fontes, tabelas de caracteres e decodificadores do PDF.js vao junto: o aplicativo nao usa a rede.
for (const p of ["cmaps", "standard_fonts", "wasm", "iccs"]) cpSync(`node_modules/pdfjs-dist/${p}`, `public/pdfjs/${p}`, { recursive: true });
export default defineConfig({ plugins: [react()], clearScreen: false, server: { port: 5173, strictPort: true, host: "127.0.0.1" }, build: { target: "chrome120", chunkSizeWarningLimit: 1500 } });
