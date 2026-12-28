import { supabase } from "@/integrations/supabase/client";
import type { PlaybackSource, PreviewSource, VideoUploadTarget } from "./types";

import { deviceKey } from "./devices";

class VideoService {
  async createUpload(
    title: string,
    options: { mediaType?: "video" | "audio"; draftId?: string | null; slotKey?: string | null } = {},
  ): Promise<VideoUploadTarget> {
    const { data, error } = await supabase.functions.invoke("video-create-upload", {
      body: { title, corsOrigin: window.location.origin, mediaType: options.mediaType ?? "video", draftId: options.draftId ?? null, slotKey: options.slotKey ?? null },
    });
    if (error || !data?.mediaAssetId) throw new Error(data?.error || error?.message || "Não foi possível preparar o upload");
    return data as VideoUploadTarget;
  }

  async getPlaybackSource(mediaAssetId: string): Promise<PlaybackSource> {
    return (await this.requestPlayback(mediaAssetId, false)).source;
  }

  async requestPlayback(mediaAssetId: string, offline: boolean) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Faça login para assistir.");
    const { data, error } = await supabase.functions.invoke("video-playback", {
      body: { mediaAssetId, offline, deviceKey: await deviceKey(session.user.id) },
    });
    if (error || !data?.source) {
      const detail = await error?.context?.json?.().catch(() => null);
      throw new Error(detail?.error || data?.error || "Vídeo indisponível");
    }
    return data as { source: PlaybackSource; userId: string; deviceId: string; offlineUntil: string };
  }

  async getHeroPreviewSource(contentId: string): Promise<PreviewSource> {
    const { data, error } = await supabase.functions.invoke("video-hero-preview", {
      body: { contentId },
    });
    if (error || !data?.source) {
      throw new Error(data?.error || error?.message || "Preview indisponível");
    }
    return data.source as PreviewSource;
  }
}

export const videoService = new VideoService();
