import { defineConfig, loadEnv } from "vite";
import { previewBrowser } from "./supabase/functions/_shared/classfy-preview";
import { stagingEdge } from "./scripts/staging-edge.mjs";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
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
    build: { outDir: "dist-staging" },
  };
}

function previewConfig() {
  const envDir = path.resolve(__dirname, "staging", "preview");
  const env = loadEnv("preview", envDir, "VITE_");
  previewBrowser({ ...process.env, ...env });
  return { envDir, build: { outDir: "dist-preview" } };
}

export default defineConfig(({ mode }) => {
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
  },
  plugins: [react(), mode === "staging" && stagingEdge(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  ...(mode === "staging" ? stagingConfig() : {}),
  ...(mode === "preview" ? previewConfig() : {}),
  });
});
