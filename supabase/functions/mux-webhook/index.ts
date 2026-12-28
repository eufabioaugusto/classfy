declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
import { corsHeaders, json, serviceClient } from '../_shared/video/http.ts';
import { normalizeMuxEvent, verifyMuxWebhook } from '../_shared/video/webhooks.ts';
import { isPreview } from '../_shared/classfy-preview.ts';
import { getMuxLiveAsset } from '../_shared/video/live-mux.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const rawBody = await req.text();
  try {
    const secret = Deno.env.get('MUX_WEBHOOK_SECRET');
    if (!secret || !await verifyMuxWebhook(rawBody, req.headers.get('mux-signature'), secret)) return json({ error: 'Invalid signature' }, 401);
    const payload = JSON.parse(rawBody);
    const preview = isPreview(name => Deno.env.get(name));
    if (preview) {
      if (Deno.env.get('MUX_TEST_ASSETS') !== 'true') return json({ error: 'Test mode required' }, 403);
      if (payload.type.startsWith('video.live_stream.') || payload.type === 'video.asset.live_stream_completed' ||
          payload.type === 'video.asset.static_rendition.ready') return json({ received: true, ignored: true });
      if (payload.type.startsWith('video.asset.') && payload.data?.test !== true) {
        return json({ error: 'Non-test asset rejected' }, 403);
      }
    }
    if (payload.type === 'video.live_stream.active' || payload.type === 'video.live_stream.idle' || payload.type === 'video.asset.live_stream_completed') {
      const client = serviceClient();
      const data = payload.data ?? {};
      const streamId = payload.type.startsWith('video.live_stream.') ? data.id : data.live_stream_id;
      if (!streamId) return json({ received: true, unmatched: true });
      const { data: live, error: liveError } = await client.from('lives').select('id, status, mux_recording_asset_id')
        .eq('mux_live_stream_id', streamId).maybeSingle();
      if (liveError) throw liveError;
      if (!live) return json({ received: true, unmatched: true });
      if (live.status === 'cancelled') return json({ received: true, discarded: true });
      if (payload.type === 'video.live_stream.active' && live.status === 'waiting') {
        const { error } = await client.from('lives').update({ status: 'live', started_at: new Date().toISOString(),
          mux_recording_asset_id: data.active_asset_id ?? null }).eq('id', live.id);
        if (error) throw error;
      } else if (payload.type === 'video.live_stream.idle' && ['waiting', 'live'].includes(live.status)) {
        const { error } = await client.from('lives').update({ status: 'ended', ended_at: new Date().toISOString(),
          mux_recording_asset_id: data.active_asset_id ?? live.mux_recording_asset_id }).eq('id', live.id);
        if (error) throw error;
      } else if (payload.type === 'video.asset.live_stream_completed') {
        const asset = await getMuxLiveAsset(data.id);
        const playbackId = asset?.playback_ids?.find((id: { policy: string; id: string }) => id.policy === 'signed')?.id;
        if (!playbackId) throw new Error('Completed live recording has no signed playback ID');
        const { error } = await client.from('lives').update({
          status: 'ended', ended_at: new Date().toISOString(), recording_ready_at: new Date().toISOString(),
          mux_recording_asset_id: data.id, mux_recording_playback_id: playbackId,
        }).eq('id', live.id);
        if (error) throw error;
      }
      return json({ received: true, liveId: live.id });
    }
    // Finish the automatic transcription if the audio rendition needed more time.
    if (payload.type === 'video.asset.static_rendition.ready' && payload.data?.asset_id && payload.data?.name === 'audio.m4a') {
      const client = serviceClient();
      EdgeRuntime.waitUntil((async () => {
        const { data: binding } = await client.from('media_provider_assets')
          .select('media_assets!media_provider_assets_media_asset_id_fkey(content_id)').eq('provider', 'mux').eq('provider_asset_id', payload.data.asset_id).maybeSingle();
        const asset = Array.isArray(binding?.media_assets) ? binding.media_assets[0] : binding?.media_assets;
        if (!asset?.content_id) return;
        const { data: content } = await client.from('contents').select('id, status, content_type').eq('id', asset.content_id).single();
        if (content?.status === 'approved' && ['aula', 'podcast'].includes(content.content_type)) {
          const { error } = await client.functions.invoke('transcribe-content', { body: { contentId: content.id } });
          if (error) console.error('Auto-transcription after audio ready failed', error);
        }
      })());
      return json({ received: true });
    }
    const event = normalizeMuxEvent(payload);
    if (!event) return json({ received: true, ignored: true });
    const client = serviceClient();
    let query = client
      .from('media_provider_assets')
      .select('*, media_assets!media_provider_assets_media_asset_id_fkey(*)')
      .eq('provider', 'mux');
    query = event.providerUploadId ? query.eq('provider_upload_id', event.providerUploadId) : query.eq('provider_asset_id', event.providerAssetId!);
    const { data: binding, error } = await query.maybeSingle();
    if (error) throw error;
    if (!binding) return json({ received: true, unmatched: true });
    if (preview && binding.provider_metadata?.test !== true) return json({ error: 'Non-test binding' }, 403);
    if (binding.last_event_id === event.id) return json({ received: true, duplicate: true });
    if (binding.last_event_at && new Date(binding.last_event_at) > new Date(event.occurredAt)) return json({ received: true, stale: true });

    const metadata = { ...(binding.provider_metadata ?? {}), ...event.metadata };
    const { error: bindingError } = await client.from('media_provider_assets').update({
      provider_asset_id: event.providerAssetId ?? binding.provider_asset_id,
      provider_playback_id: event.providerPlaybackId ?? binding.provider_playback_id,
      status: event.status, provider_metadata: metadata, last_event_id: event.id,
      last_event_at: event.occurredAt, updated_at: new Date().toISOString(),
    }).eq('id', binding.id);
    if (bindingError) throw bindingError;
    const assetUpdate = {
      status: event.status, duration_seconds: event.durationSeconds ?? binding.media_assets.duration_seconds,
      width: event.width ?? binding.media_assets.width, height: event.height ?? binding.media_assets.height,
      aspect_ratio: event.metadata.aspect_ratio ?? binding.media_assets.aspect_ratio, updated_at: new Date().toISOString(),
    };
    const { error: assetError } = await client.from('media_assets').update(assetUpdate).eq('id', binding.media_asset_id);
    if (assetError) throw assetError;
    if (binding.media_assets.content_id && event.status === 'ready' && !preview) {
      await client.from('contents').update({ duration_seconds: event.durationSeconds ?? undefined }).eq('id', binding.media_assets.content_id);
      EdgeRuntime.waitUntil((async () => {
        const { data: content } = await client.from('contents').select('id, status, content_type').eq('id', binding.media_assets.content_id).single();
        if (content?.status === 'approved' && ['aula', 'podcast'].includes(content.content_type)) {
          const { error } = await client.functions.invoke('transcribe-content', { body: { contentId: content.id } });
          if (error) console.error('Auto-transcription after media ready failed', error);
        }
      })());
    }
    return json({ received: true, mediaAssetId: binding.media_asset_id, status: event.status });
  } catch (error) {
    console.error('[mux-webhook] Processing failed');
    return json({ error: error instanceof Error ? error.message : 'Webhook processing failed' }, 400);
  }
});
