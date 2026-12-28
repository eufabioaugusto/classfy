type Environment = (key: string) => string | undefined;

const excludedProjects = new Set(["jeqezibfollsvdknfebj", "ezoprzrsclxbwipogxmn"]);

export function previewOrigin(value: string | undefined) {
  if (!value || !/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(value)) {
    throw new Error("Invalid preview origin");
  }
  return value;
}

export function previewProject(project: string | undefined, url: string | undefined) {
  if (!project || !/^[a-z0-9]{20}$/.test(project) || excludedProjects.has(project) ||
      url !== `https://${project}.supabase.co`) throw new Error("Invalid preview project");
  return project;
}

export function isPreview(get: Environment) {
  const preview = get("CLASSFY_ENV") === "preview" || Boolean(get("CLASSFY_PREVIEW_PROJECT_ID") || get("CLASSFY_PREVIEW_ORIGIN"));
  if (preview) previewEdge(get);
  return preview;
}

export function previewEdge(get: Environment) {
  if (get("CLASSFY_ENV") !== "preview") throw new Error("Preview environment required");
  previewProject(get("CLASSFY_PREVIEW_PROJECT_ID"), get("SUPABASE_URL"));
  return previewOrigin(get("CLASSFY_PREVIEW_ORIGIN"));
}

export function previewBrowser(env: Record<string, string | undefined>) {
  const origin = previewOrigin(env.VITE_CLASSFY_PREVIEW_ORIGIN);
  if (env.VERCEL_ENV !== "preview" || origin !== "https://" + env.VERCEL_URL) {
    throw new Error("Preview requires an exact Vercel deployment origin");
  }
  previewProject(env.VITE_SUPABASE_PROJECT_ID, env.VITE_SUPABASE_URL);
  if (env.VITE_SUPABASE_PROJECT_ID !== env.CLASSFY_PREVIEW_PROJECT_ID ||
      !env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_")) {
    throw new Error("Preview requires its own publishable key");
  }
  previewOrigin(env.VITE_CLASSFY_CREATORS_ORIGIN);
  if (env.VITE_CLASSFY_CREATORS_ORIGIN === origin) throw new Error("Distinct creator site required");
  return origin;
}
