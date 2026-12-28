import { defineConfig, loadEnv, type Plugin } from "vite";
import { validateProductionBuild } from "./supabase/functions/_shared/classfy-release";
import { previewBrowser } from "./supabase/functions/_shared/classfy-preview";
import { stagingEdge } from "./scripts/staging-edge.mjs";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// Cache only the standalone library and its static dependencies, never the full app.
function offlineLibrary(): Plugin {
  return {
    name: "classfy-offline-library",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const files = new Set<string>();
      const add = (file: string) => {
        if (files.has(file)) return;
        files.add(file);
        const chunk = bundle[file];
        if (chunk?.type !== "chunk") return;
        chunk.imports.forEach(add);
        chunk.viteMetadata?.importedCss.forEach(add);
        chunk.viteMetadata?.importedAssets.forEach(add);
      };
      const entry = Object.values(bundle).find(item => item.type === "chunk" && item.isEntry && item.name === "downloads");
      if (!entry) throw new Error("Biblioteca offline ausente.");
      add(entry.fileName);
      this.emitFile({ type: "asset", fileName: "offline/assets.json", source: JSON.stringify([...files].map(file => "/" + file)) });
    },
  };
}

const inputs = { main: path.resolve(__dirname, "index.html"), downloads: path.resolve(__dirname, "offline/index.html") };

function stagingConfig() {
  const envDir = path.resolve(__dirname, "staging");
  const env = loadEnv("staging", envDir, "VITE_");
  const project = env.VITE_SUPABASE_PROJECT_ID;
  if (project !== "classfy-staging" ||
      env.VITE_SUPABASE_URL !== "http://127.0.0.1:55321" ||
      !env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    throw new Error("Staging exige o Supabase local da Classfy e a chave pública local.");
  }
  return {
    envDir,
    server: { host: "127.0.0.1", port: 3218, strictPort: true },
    build: { outDir: "dist-staging", rollupOptions: { input: inputs } },
  };
}

function previewConfig() {
  const envDir = path.resolve(__dirname, "staging", "preview");
  const env = loadEnv("preview", envDir, "VITE_");
  previewBrowser({ ...process.env, ...env });
  return { envDir, build: { outDir: "dist-preview", rollupOptions: { input: inputs } } };
}

export default defineConfig(({ mode }) => {
  if (process.env.VERCEL_ENV === "production") {
    if (mode !== "production") throw new Error("Use the production build");
    validateProductionBuild(process.env);
  }
  if (process.env.VERCEL_ENV === "preview" && mode !== "preview") {
    throw new Error("Use the isolated preview build");
  }
  return ({
  server: {
    host: "::",
    port: 8080,
  },
  worker: { format: "es" },
  build: {
    // Target ES2020 for BigInt support (mapbox-gl) while maintaining Safari/iOS compatibility
    target: "es2020",
    rollupOptions: { input: inputs },
  },
  plugins: [react(), offlineLibrary(), mode === "staging" && stagingEdge(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  ...(mode === "staging" ? stagingConfig() : {}),
  ...(mode === "preview" ? previewConfig() : {}),
  });
});
