import { MuxVideoProvider } from "./video/mux.ts";
import { previewEdge } from "./classfy-preview.ts";
import { reversalArguments } from "./classfy-billing.ts";

function check(value: boolean) {
  if (!value) throw Error("Preview check failed");
}

Deno.test("Mux preview requires the explicit test flag and a confirmed test upload", async () => {
  const values: Record<string,string> = {
    CLASSFY_ENV: "preview", CLASSFY_PREVIEW_PROJECT_ID: "abcdefghijklmnopqrst",
    SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
    CLASSFY_PREVIEW_ORIGIN: "https://classfy-review.vercel.app",
    MUX_TOKEN_ID: "fixture", MUX_TOKEN_SECRET: "fixture",
  };
  const originals = new Map<string,string | undefined>();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  let confirmed = false;
  try {
    for (const [name,value] of Object.entries(values)) {
      originals.set(name,Deno.env.get(name));
      Deno.env.set(name,value);
    }
    originals.set("MUX_TEST_ASSETS",Deno.env.get("MUX_TEST_ASSETS"));
    Deno.env.delete("MUX_TEST_ASSETS");
    globalThis.fetch = async (url, init) => {
      calls++;
      const payload = JSON.parse(String(init?.body));
      check(String(url)==="https://api.mux.com/video/v1/uploads");
      check(payload.test === true && payload.new_asset_settings.test === undefined && payload.new_asset_settings.playback_policies[0]==="signed");
      return Response.json({ data: { id: "fixture", url: "https://example.invalid/upload",
        test: confirmed, new_asset_settings: { test: true } } });
    };
    const provider = new MuxVideoProvider();
    const input = { mediaAssetId:"asset",title:"QA",corsOrigin:previewEdge(k=>values[k]) };
    await provider.createUpload(input).then(()=>{throw new Error("Unsafe upload");},()=>{});
    check(calls===0);
    Deno.env.set("MUX_TEST_ASSETS","true");
    await provider.createUpload({ ...input, corsOrigin:"https://classfy.com.br" }).then(()=>{throw new Error("Unexpected origin");},()=>{});
    check(calls===0);
    await provider.createUpload(input).then(()=>{throw new Error("Unconfirmed asset");},()=>{});
    confirmed=true;
    const result = await provider.createUpload(input);
    check(calls===2 && result.method==="PUT");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name,value] of originals) {
      if (value===undefined) Deno.env.delete(name);
      else Deno.env.set(name,value);
    }
  }
});

Deno.test("reversal payload preserves the provider event, invoice and cumulative cents", () => {
  const input = reversalArguments("payment","invoice","event","refund",123);
  check(input.p_payment==="payment" && input.p_event==="event" && input.p_amount===123 && input.p_invoice==="invoice");
  let invalid=false;
  try { reversalArguments("payment",null,"event","chargeback",1.23); } catch { invalid=true; }
  check(invalid);
});
