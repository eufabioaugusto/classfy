import { execFileSync } from "node:child_process";
import { renameSync } from "node:fs";

// Vercel serves dist for the Vite preset. Only the preview build uses the isolated environment.
const preview = process.env.VERCEL_ENV === "preview";
if (preview) {
  if (!process.env.VERCEL_URL) throw new Error("Missing Vercel deployment URL");
  process.env.VITE_CLASSFY_PREVIEW_ORIGIN = "https://" + process.env.VERCEL_URL;
}
execFileSync("npm", ["run", preview ? "build:preview" : "build"], { stdio: "inherit" });
if (preview) renameSync("dist-preview", "dist");
