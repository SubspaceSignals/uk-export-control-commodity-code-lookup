/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" shows the suggest panel (local use with the hs-rag-classifier service only). */
  readonly VITE_ENABLE_SUGGEST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
