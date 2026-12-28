import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { resolveConfig } from "vite";
import { validateProductionBuild } from "../../supabase/functions/_shared/classfy-release.ts";
import { previewBrowser, previewEdge } from "../../supabase/functions/_shared/classfy-preview.ts";
import submitApplication from "../../../classfy-creators/api/creator-application.mjs";

const project = "abcdefghijklmnopqrst";
const url = "https://" + project + ".supabase.co";
const site = "https://classfy-review.vercel.app";
const creators = "https://creators-review.vercel.app";
const env = {
  VERCEL_ENV: "preview", VERCEL_URL: new URL(site).host, CLASSFY_ENV: "preview",
  CLASSFY_PREVIEW_PROJECT_ID: project, CLASSFY_PREVIEW_ORIGIN: site, SUPABASE_URL: url,
  VITE_SUPABASE_PROJECT_ID: project, VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture_only",
  VITE_CLASSFY_PREVIEW_ORIGIN: site, VITE_CLASSFY_CREATORS_ORIGIN: creators,
};
assert.equal(previewBrowser(env), site);
assert.equal(previewEdge(key=>env[key]), site);
for (const invalid of [
  { VERCEL_ENV: "production" }, { VITE_SUPABASE_URL: "http://127.0.0.1:55321" },
  { VITE_CLASSFY_PREVIEW_ORIGIN: "https://classfy.com.br" },
  { VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture_only" },
  { CLASSFY_PREVIEW_PROJECT_ID: undefined }, { VITE_CLASSFY_CREATORS_ORIGIN: site },
]) assert.throws(()=>previewBrowser({ ...env, ...invalid }));
for (const ref of ["jeqezibfollsvdknfebj","ezoprzrsclxbwipogxmn"]) {
  assert.throws(()=>previewBrowser({ ...env, VITE_SUPABASE_PROJECT_ID: ref, CLASSFY_PREVIEW_PROJECT_ID: ref,
    VITE_SUPABASE_URL: "https://"+ref+".supabase.co" }));
}
Object.assign(process.env, env);
await assert.rejects(resolveConfig({}, "build", "production"));
const config = await resolveConfig({mode:"preview"}, "build", "preview");
assert.equal(config.build.outDir, "dist-preview");
assert.equal(config.env.VITE_SUPABASE_URL, url);
assert.equal(config.env.VITE_HOME_HERO_CONTENT_ID, undefined);
console.log("OK preview isolado, destinos e chaves inadequados recusados");

Object.assign(process.env, { CLASSFY_PREVIEW_ORIGIN: creators, VERCEL_URL: new URL(creators).host,
  CLASSFY_PREVIEW_SUPABASE_URL: url, CLASSFY_PREVIEW_PUBLIC_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY });
let calls = 0;
globalThis.fetch = async (target, options) => {
  calls++;
  assert.equal(target, url + "/rest/v1/waitlist");
  assert.equal(options.redirect, "error");
  assert.equal(JSON.parse(options.body).type, "creator");
  return new Response(null,{status:201});
};
async function submit(origin) {
  let status;
  await submitApplication({method:"POST",headers:{origin,"content-type":"application/json"},
    body:{name:"QA",email:"qa@example.invalid",niche:"Teste",followers_range:"Até 1k",social_url:"https://example.invalid",pitch:"QA"}},
  {writeHead(code){ status=code; return this; },end(){}});
  return status;
}
assert.equal(await submit(creators),201);
assert.equal(await submit(site),503);
process.env.CLASSFY_PREVIEW_SUPABASE_URL = "http://127.0.0.1:55321";
assert.equal(await submit(creators),503);
assert.equal(calls,1);
console.log("OK candidatura Preview com transporte simulado e bloqueio de destino cruzado");
const official = "https://jeqezibfollsvdknfebj.supabase.co";
const production = {
  VERCEL_ENV: "production", VITE_SUPABASE_URL: official, VITE_SUPABASE_PROJECT_ID: "jeqezibfollsvdknfebj",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
};
validateProductionBuild(production);
assert.throws(() => validateProductionBuild({ ...production, VITE_SUPABASE_URL: url }));
assert.throws(() => validateProductionBuild({ ...production, VITE_CLASSFY_PREVIEW_ORIGIN: site }));
Object.assign(process.env, { VERCEL_ENV: "production", CLASSFY_PRODUCTION_SUPABASE_URL: official,
  CLASSFY_PRODUCTION_PUBLIC_KEY: production.VITE_SUPABASE_PUBLISHABLE_KEY });
globalThis.fetch = async (target, options) => {
  assert.equal(target, official + "/rest/v1/waitlist");
  assert.equal(options.redirect, "error");
  return new Response(null, { status: 201 });
};
assert.equal(await submit("https://sejacreator.classfy.com.br"),201);
assert.equal(await submit(creators),503);
process.env.CLASSFY_PRODUCTION_SUPABASE_URL = url;
assert.equal(await submit("https://sejacreator.classfy.com.br"),503);
console.log("OK produção simulada · candidatura e isolamento de projetos");

if (process.argv.includes("--build")) {
  execFileSync("npm", ["run","build:preview"], { env: { ...env, PATH: process.env.PATH, HOME: process.env.HOME, npm_config_offline: "true" }, stdio:"pipe", encoding:"utf8", maxBuffer: 1024*1024 });
  const offlineAssets = JSON.parse(readFileSync("dist-preview/offline/assets.json", "utf8"));
  const library = readFileSync("dist-preview/offline/index.html", "utf8");
  for (const [, asset] of library.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    assert.ok(offlineAssets.includes(asset), "Dependência da biblioteca fora do cache");
  }
  for (const file of offlineAssets) readFileSync("dist-preview" + file);
  const paths = readdirSync("dist-preview", { recursive:true }).filter(path=>/\.(html|js)$/.test(path));
  assert.ok(paths.includes("legal/termos.html") && paths.includes("legal/privacidade.html"));
  assert.match(readFileSync("dist-preview/legal/termos.html","utf8"), /anual é cobrado em parcela única/);
  const output = paths.map(path=>readFileSync("dist-preview/"+path,"utf8")).join("\n");
  assert.ok(output.includes(url) && output.includes(creators));
  assert.ok(!/jeqezibfollsvdknfebj|ezoprzrsclxbwipogxmn|sb_secret_|sk_live_|SUPABASE_SERVICE_ROLE_KEY/.test(output));
  console.log("OK build Preview sintético, páginas legais e verificação do pacote");
}
