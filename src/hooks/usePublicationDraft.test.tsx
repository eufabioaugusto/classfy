import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { usePublicationDraft } from "./usePublicationDraft";
import { publicationDraftService, type PublicationDraftRecord } from "@/lib/studio/publication";

vi.mock("@/lib/studio/publication", () => ({
  formatSaveStatus: () => "",
  publicationDraftService: { load: vi.fn(), save: vi.fn() },
}));

it("saves only changes on close, including after restoring a legacy revision", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const save = vi.mocked(publicationDraftService.save);
  const revision: PublicationDraftRecord = {
    id: "revision",
    owner_id: "creator",
    draft_key: "curso:edit:123",
    kind: "curso",
    source_type: "course",
    source_id: "123",
    payload: { title: "Revisão" },
    revision: 1,
    state: "draft",
    updated_at: new Date().toISOString(),
  };
  save.mockImplementation(async ({ payload }) => ({
    remote: true,
    record: { ...revision, payload },
  }));
  for (const existing of [null, revision]) {
    vi.mocked(publicationDraftService.load).mockResolvedValueOnce(existing);
    const root = createRoot(document.createElement("div"));
    let close!: () => Promise<unknown>;
    let edit!: (title: string) => void;
    function Editor() {
      const [title, setTitle] = useState("Original");
      edit = setTitle;
      const draft = usePublicationDraft({
        userId: "creator", draftKey: "curso:edit:123", kind: "curso",
        sourceType: "course", sourceId: "123", payload: { title, heroPosition: 70 },
        onRestore: (saved) => setTitle(saved.title),
      });
      close = draft.saveIfChanged;
      return null;
    }
    save.mockClear();
    await act(async () => root.render(<Editor />));
    await act(async () => { await close(); });
    expect(save).not.toHaveBeenCalled();
    await act(async () => edit("Alterado"));
    await act(async () => { await Promise.all([close(), close()]); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      sourceId: "123",
      payload: { title: "Alterado", heroPosition: 70 },
    }));
    await act(async () => root.unmount());
  }
});
