import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
const productionProject = "jeqezibfollsvdknfebj";

function stagingConfig() {
  const envDir = path.resolve(__dirname, "staging");
  const env = loadEnv("staging", envDir, "VITE_");
  const project = env.VITE_SUPABASE_PROJECT_ID;
  if (!project || !/^[a-z0-9]{20}$/.test(project) || project === productionProject ||
      env.VITE_SUPABASE_URL !== `https://${project}.supabase.co` ||
      !env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    throw new Error("Staging exige projeto Supabase separado, URL correspondente e chave pública.");
  }
  return { envDir, build: { outDir: "dist-staging" } };
}

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  worker: { format: "es" },
  build: {
    // Target ES2020 for BigInt support (mapbox-gl) while maintaining Safari/iOS compatibility
    target: "es2020",
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  ...(mode === "staging" ? stagingConfig() : {}),
}));
