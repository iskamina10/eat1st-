// Subset of Vite's client types used by this project (the full set comes from `vite/client`).
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly BASE_URL: string;
  readonly VITE_MAP_TILE_URL?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }

declare module '*.png' { const src: string; export default src; }
