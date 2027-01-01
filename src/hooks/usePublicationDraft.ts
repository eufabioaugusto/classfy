import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  formatSaveStatus,
  publicationDraftService,
  type PublicationDraftRecord,
  type PublicationKind,
  type PublicationSaveState,
} from "@/lib/studio/publication";

export function usePublicationDraft<TPayload>({
  userId,
  draftKey,
  kind,
  sourceType = null,
  sourceId = null,
  payload,
  enabled = true,
  onRestore,
}: {
  userId?: string;
  draftKey: string;
  kind: PublicationKind;
  sourceType?: "content" | "course" | null;
  sourceId?: string | null;
  payload: TPayload;
  enabled?: boolean;
  onRestore: (
    payload: TPayload,
    record: PublicationDraftRecord<TPayload>,
  ) => void;
}) {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [state, setState] = useState<PublicationSaveState>("loading");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const hydratedRef = useRef(false);
  const payloadRef = useRef(payload);
  const lastSavedPayloadRef = useRef<string | null>(null);
  const restoreRef = useRef(onRestore);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  payloadRef.current = payload;
  restoreRef.current = onRestore;

  useEffect(() => {
    setHydrated(false);
    setDraftId(null);
    setSavedAt(null);
    hydratedRef.current = false;
    lastSavedPayloadRef.current = null;
    if (!enabled || !userId) {
      setState("saved");
      return;
    }
    let cancelled = false;
    setState("loading");
    publicationDraftService
      .load<TPayload>(userId, draftKey)
      .then((record) => {
        if (cancelled) return;
        if (record) {
          setDraftId(record.id);
          setSavedAt(new Date(record.updated_at));
          restoreRef.current(record.payload, record);
        }
        setHydrated(true);
        setState("saved");
      })
      .catch(() => {
        setHydrated(true);
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [draftKey, enabled, userId]);

  // Compare against the form after restoration, including defaults for older drafts.
  useEffect(() => {
    if (!hydrated || !enabled || !userId || hydratedRef.current) return;
    lastSavedPayloadRef.current = JSON.stringify(payloadRef.current);
    hydratedRef.current = true;
  }, [hydrated, enabled, userId]);

  const enqueueSave = useCallback(
    (nextPayload: TPayload, onlyChanged = false) => {
      if (!enabled || !userId || !hydratedRef.current)
        return Promise.resolve(null);
      const queued = saveQueueRef.current.then(async () => {
        if (onlyChanged && JSON.stringify(nextPayload) === lastSavedPayloadRef.current)
          return null;
        setState("saving");
        try {
          const result = await publicationDraftService.save({
            ownerId: userId,
            draftKey,
            kind,
            sourceType,
            sourceId,
            payload: nextPayload,
          });
          setDraftId(result.record.id);
          setSavedAt(new Date(result.record.updated_at));
          lastSavedPayloadRef.current = JSON.stringify(result.record.payload);
          setState(result.remote ? "saved" : "offline");
          return result.record;
        } catch {
          setState("error");
          return null;
        }
      });
      saveQueueRef.current = queued.then(
        () => undefined,
        () => undefined,
      );
      return queued;
    },
    [draftKey, enabled, kind, sourceId, sourceType, userId],
  );

  const saveNow = useCallback(
    () => enqueueSave(payloadRef.current),
    [enqueueSave],
  );

  const saveIfChanged = useCallback(
    () => enqueueSave(payloadRef.current, true),
    [enqueueSave],
  );

  const savePayload = useCallback(
    (nextPayload: TPayload) => {
      payloadRef.current = nextPayload;
      return enqueueSave(nextPayload);
    },
    [enqueueSave],
  );

  useEffect(() => {
    if (!enabled || !userId || !hydratedRef.current) return;
    if (JSON.stringify(payload) === lastSavedPayloadRef.current) return;
    const timer = window.setTimeout(() => {
      void saveIfChanged();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [enabled, payload, saveIfChanged, userId]);

  useEffect(() => {
    const syncWhenOnline = () => {
      if (state === "offline") void saveNow();
    };
    window.addEventListener("online", syncWhenOnline);
    return () => window.removeEventListener("online", syncWhenOnline);
  }, [saveNow, state]);

  const discard = useCallback(async () => {
    if (!userId) return;
    await publicationDraftService.discard(userId, draftKey);
    setDraftId(null);
    setSavedAt(null);
    setState("saved");
  }, [draftKey, userId]);

  const clearLocal = useCallback(() => {
    if (userId) publicationDraftService.clearLocal(userId, draftKey);
  }, [draftKey, userId]);

  const label = useMemo(
    () => formatSaveStatus(state, savedAt),
    [savedAt, state],
  );
  return {
    draftId,
    state,
    savedAt,
    label,
    saveNow,
    saveIfChanged,
    savePayload,
    discard,
    clearLocal,
  };
}
