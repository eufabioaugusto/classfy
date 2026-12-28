import { isPreview, previewEdge } from "../_shared/classfy-preview.ts";
import { corsHeaders, json, serviceClient } from "../_shared/video/http.ts";
import { getVideoProvider } from "../_shared/video/provider.ts";
import { getVerifiedUserId } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const previewMode = isPreview(name => Deno.env.get(name));
    if (previewMode && (req.headers.get("origin") !== previewEdge(name => Deno.env.get(name)) ||
        Deno.env.get("MUX_TEST_ASSETS") !== "true")) return json({ error: "Forbidden" }, 403);
    const client = serviceClient();
    const authorization = req.headers.get("Authorization") || "";
    const userId = await getVerifiedUserId(client, authorization);
    const user = userId ? { id: userId } : null;
    if (!user) return json({ error: "Faça login para assistir." }, 401);
    const { mediaAssetId, deviceKey, offline } = await req.json();
    if (typeof deviceKey !== "string" || !/^[a-f0-9]{64}$/.test(deviceKey)) {
      return json({ error: "Identifique este dispositivo." }, 403);
    }
    const { data: asset, error } = await client
      .from("media_assets")
      .select(
        "*, media_provider_assets!media_provider_assets_media_asset_id_fkey(*)",
      )
      .eq("id", mediaAssetId)
      .single();
    if (error || !asset) return json({ error: "Media asset not found" }, 404);

    let itemId = asset.content_id;
    let preview = false;
    if (!itemId) {
      const { data: lesson } = await client.from("course_lessons")
        .select("course_id, order_index, module:course_modules!inner(order_index)")
        .eq("media_asset_id", asset.id).maybeSingle();
      if (lesson) {
        itemId = lesson.course_id;
        const module = Array.isArray(lesson.module) ? lesson.module[0] : lesson.module;
        preview = lesson.order_index === 0 && module?.order_index === 0;
      }
    }
    if (itemId) {
      const { data: allowed, error: accessError } = await client.rpc("classfy_playback_allowed", {
        p_item: itemId, p_user: user?.id ?? null, p_preview: preview,
      });
      if (accessError || !allowed) return json({ error: "Forbidden" }, 403);
    } else if (!user || asset.owner_id !== user.id) {
      return json({ error: "Forbidden" }, 403);
    }

    if (offline && itemId) {
      const { data: course, error: courseError } = await client.from("courses")
        .select("allow_downloads").eq("id", itemId).maybeSingle();
      if (courseError || course?.allow_downloads === false) {
        return json({ error: "Download indisponível para este curso." }, 403);
      }
    }

    const bindings = asset.media_provider_assets as Array<Record<string, any>>;
    const binding = bindings.find(
      (item) => item.id === asset.active_provider_binding_id,
    );
    if (!binding || binding.status !== "ready") {
      return json(
        { error: "Video is still processing", status: asset.status },
        409,
      );
    }
    if (previewMode && (binding.provider !== "mux" || binding.provider_metadata?.test !== true)) {
      return json({ error: "Non-test binding" }, 403);
    }
    const { data: device, error: deviceError } = await client.rpc("classfy_device_session", {
      p_user: user.id, p_key: deviceKey, p_register: true, p_remove: null,
    });
    if (deviceError || !device?.allowed) {
      return json({ error: "Limite de dispositivos atingido. Gerencie seus dispositivos em Planos." }, 403);
    }
    if (offline && (!device.offlineUntil || !itemId || binding.provider !== "mux")) {
      return json({ error: "Download disponível apenas no Premium para vídeos compatíveis." }, 403);
    }
    const source = await getVideoProvider(binding.provider).getPlaybackSource(
      binding,
      asset,
    );
    return json({ mediaAssetId: asset.id, status: asset.status, source,
      ...(offline ? { offlineUntil: device.offlineUntil, deviceId: device.current, userId: user.id } : {}),
    });
  } catch (error) {
    console.error("[video-playback] Falha na reprodução");
    return json(
      {
        error:
          error instanceof Error ? error.message : "Playback resolution failed",
      },
      400,
    );
  }
});
