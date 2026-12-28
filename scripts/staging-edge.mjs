import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { billingPrice, invoiceArguments, periodEnd } from "../supabase/functions/_shared/classfy-billing.ts";

const url = "http://127.0.0.1:55321";
const mockVideo = "/__classfy/mock.mp4";

function serviceClient() {
  const status = JSON.parse(execFileSync("supabase", ["status", "--workdir", "staging/local", "-o", "json"], {
    env: { ...process.env, DOCKER_HOST: `unix://${homedir()}/.colima/classfy/docker.sock` },
    stdio: ["ignore", "pipe", "ignore"],
  }));
  if (status.API_URL !== url || !status.SERVICE_ROLE_KEY) throw Error("Supabase local indisponível");
  return createClient(url, status.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function value(query) {
  const result = await query;
  if (result.error) throw Error(result.error.code || "local_error");
  return result.data;
}

async function membership(db, user) {
  return value(db.from("classfy_memberships").select("*").eq("subscriber_id", user).is("superseded_at", null).maybeSingle());
}

async function settle(db, user, checkoutId, renewal = false) {
  const quote = await value(db.from("classfy_checkouts").select("*").eq("id", checkoutId).eq("subscriber_id", user).single());
  const current = await membership(db, user);
  if (renewal && (!current || current.checkout_id !== quote.id || current.canceled_at)) throw Error("invalid_renewal");
  const paidAt = renewal ? new Date(current.paid_until) : new Date(quote.created_at);
  const subscription = "mock-" + quote.id;
  const invoice = subscription + ":" + paidAt.toISOString();
  const price = billingPrice(quote);
  const args = invoiceArguments(quote, { subscription, invoice, paidAt, until: periodEnd(paidAt, quote.period),
    gross: price.cents, net: price.cents });
  return value(db.rpc("classfy_settle_payment", { ...args, p_payment: "payment:" + invoice }));
}

async function playback(db, user, id, deviceKey, offline) {
  const device = await value(db.rpc("classfy_device_session", {
    p_user: user, p_key: deviceKey, p_register: true, p_remove: null,
  }));
  if (!device.allowed || offline) throw Error("blocked");
  const asset = await value(db.from("media_assets").select("id,content_id,owner_id,status").eq("id", id).single());
  if (asset.status !== "ready") throw Error("not_ready");
  let item = asset.content_id;
  let preview = false;
  if (!item) {
    const lesson = await value(db.from("course_lessons").select("course_id,is_preview,course:courses!inner(status)").eq("media_asset_id", id).single());
    item = lesson.course_id;
    preview = lesson.is_preview && lesson.course.status === "approved";
  }
  if (!await value(db.rpc("classfy_playback_allowed", { p_item: item, p_user: user, p_preview: preview }))) throw Error("blocked");
  return { source: { type: "mp4", url: mockVideo, duration: 4 } };
}

async function handle(db, user, action, body) {
  switch (action) {
    case "classfy-checkout": return settle(db, user, body.checkoutId);
    case "classfy-renew": return settle(db, user, body.checkoutId, true);
    case "classfy-cancel": {
      const active = await membership(db, user);
      if (!active) throw Error("missing_membership");
      return { paid_until: await value(db.rpc("classfy_cancel", { p_subscription: active.subscription_id, p_subscriber: user })) };
    }
    case "verify-subscription": return { membership: await membership(db, user) };
    case "classfy-verify-identity": {
      await value(db.from("classfy_identity_checks").upsert({ user_id: user, verified_at: new Date().toISOString(),
        verification_reference: "mock-" + user, revoked_at: null }));
      return { verified: true };
    }
    case "video-create-upload": {
      const device = await value(db.rpc("classfy_device_session", {
    p_user: user, p_key: deviceKey, p_register: true, p_remove: null,
  }));
  if (!device.allowed || offline) throw Error("blocked");
  const asset = await value(db.from("media_assets").insert({ owner_id: user, media_type: body.mediaType || "video",
        status: "ready", duration_seconds: 4 }).select("id").single());
      const binding = await value(db.from("media_provider_assets").insert({ media_asset_id: asset.id, provider: "mock",
        provider_asset_id: "mock-" + asset.id, status: "ready", playback_policy: "signed",
        provider_metadata: { playback_url: mockVideo } }).select("id").single());
      await value(db.from("media_assets").update({ active_provider_binding_id: binding.id }).eq("id",asset.id));
      return { mediaAssetId: asset.id, provider: "mock", providerUploadId: binding.id, uploadUrl: "mock://upload", method: "MOCK" };
    }
    case "video-playback": return playback(db, user, body.mediaAssetId, body.deviceKey, body.offline);
    case "send-transactional-email": return { simulated: true };
    default: throw Error("unsupported");
  }
}

export function stagingEdge() {
  return {
    name: "classfy-local-edge",
    configureServer(server) {
      const db = serviceClient();
      server.middlewares.use("/__classfy", async (req, res) => {
        const respond = (status, data) => {
          res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
          res.end(JSON.stringify(data));
        };
        try {
          if (req.headers.host !== "127.0.0.1:3218") return respond(403, {});
          if (req.method === "GET" && req.url === "/mock.mp4") {
            const bytes = readFileSync("staging/local/mock.mp4");
            res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": bytes.length });
            return res.end(bytes);
          }
          if (req.method !== "POST" || req.headers.origin && req.headers.origin !== "http://127.0.0.1:3218") return respond(403, {});
          const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
          if (!token) return respond(401, {});
          const { data: { user } } = await db.auth.getUser(token);
          if (!user) return respond(401, {});
          let raw = "";
          for await (const chunk of req.setEncoding("utf8")) {
            raw += chunk;
            if (raw.length > 16000) return respond(413, {});
          }
          const data = await handle(db, user.id, req.url.slice(1), JSON.parse(raw || "{}"));
          respond(200, data);
        } catch {
          respond(409, { error: "Operação local recusada." });
        }
      });
    },
  };
}
