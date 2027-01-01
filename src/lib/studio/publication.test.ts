import { readingParts, sourceUrl } from "./reading";
import { describe, expect, it } from "vitest";
import {
  createNewPublicationDraftKey,
  getStandaloneDraftIssues,
  isNewPublicationDraftKey,
  type StandalonePublicationDraft,
} from "@/lib/studio/publication";
import {
  emptyCourseLesson,
  emptyCourseModule,
  getCourseDraftIssues,
  restoreCourseArtwork,
  type CoursePublicationDraft,
} from "@/lib/studio/course";

const standalone = (
  changes: Partial<StandalonePublicationDraft> = {},
): StandalonePublicationDraft => ({
  title: "Aula clara",
  description: "Uma descrição completa",
  visibility: "free",
  price: "0",
  discount: "0",
  tags: [],
  fileUrl: "media:asset",
  thumbnailUrl: "https://example.com/capa.jpg",
  duration: 120,
  mediaAssetId: "asset",
  videoProvider: "mux",
  uploadState: "ready",
  ...changes,
});

const course = (
  changes: Partial<CoursePublicationDraft> = {},
): CoursePublicationDraft => {
  const module = emptyCourseModule();
  module.title = "Comece aqui";
  const lesson = emptyCourseLesson();
  Object.assign(lesson, {
    title: "Primeira aula",
    mediaAssetId: "asset",
    fileUrl: "media:asset",
    uploadState: "ready",
  });
  module.lessons = [lesson];
  return {
    title: "Curso completo",
    description: "Descrição do curso",
    thumbnailUrl: "https://example.com/capa.jpg",
    visibility: "free",
    price: "0",
    discount: "0",
    level: "beginner",
    requirements: "",
    whatYouLearn: "",
    tags: [],
    issueCertificate: true,
    accessType: "lifetime",
    accessDays: "365",
    lessonOrder: "free",
    allowComments: true,
    allowReviews: true,
    allowDownloads: true,
    modules: [module],
    ...changes,
  };
};

describe("validação de publicação avulsa", () => {
  it("aceita short com exatamente 180 segundos", () => {
    expect(
      getStandaloneDraftIssues(
        "short",
        standalone({ duration: 180, description: "" }),
      ),
    ).toEqual([]);
  });

  it("recusa short acima de 180 segundos", () => {
    expect(
      getStandaloneDraftIssues(
        "short",
        standalone({ duration: 181, description: "" }),
      ),
    ).toContain("Reduza o short para até 3 minutos");
  });

  it("não aceita mídia ainda em processamento", () => {
    expect(
      getStandaloneDraftIssues(
        "aula",
        standalone({ uploadState: "processing" }),
      ),
    ).toContain("Aguarde o processamento da mídia");
  });

  it("exige preço positivo quando o acesso é pago", () => {
    expect(
      getStandaloneDraftIssues(
        "podcast",
        standalone({ visibility: "paid", price: "0" }),
      ),
    ).toContain("Informe um preço válido");
  });
});

describe("identidade de rascunho", () => {
  it("gera uma chave própria para cada nova publicação", () => {
    expect(createNewPublicationDraftKey("aula", "primeira")).toBe(
      "aula:new:primeira",
    );
    expect(createNewPublicationDraftKey("aula", "segunda")).not.toBe(
      createNewPublicationDraftKey("aula", "primeira"),
    );
  });

  it("aceita rascunhos novos e legados somente no formato correto", () => {
    expect(isNewPublicationDraftKey("aula", "aula:new:abc")).toBe(true);
    expect(isNewPublicationDraftKey("aula", "aula:new")).toBe(true);
    expect(isNewPublicationDraftKey("aula", "podcast:new:abc")).toBe(false);
    expect(isNewPublicationDraftKey("curso", "curso:edit:abc")).toBe(false);
  });
});

describe("validação do construtor de curso", () => {
  it("aceita material externo sem mídia e exige uma fonte HTTPS", () => {
    const value = course();
    const lesson = value.modules[0].lessons[0];
    Object.assign(lesson, { lessonType: "text", mediaAssetId: null, fileUrl: "", body: "Fonte: https://example.org/aula\nIntrodução" });
    expect(getCourseDraftIssues(value)).toEqual([]);
    lesson.body = "Fonte: javascript:alert(1)\nIntrodução";
    expect(getCourseDraftIssues(value)).toContain("Informe um link HTTPS válido para cada material externo");
    expect(sourceUrl("https://example.org@other.example")).toBeNull();
  });

  it("reconhece a fonte no texto de aulas já publicadas", () => {
    expect(readingParts("Introdução\n\nAssistir na fonte oficial: https://example.org/aula\n\nResumo")).toEqual({
      text: "Introdução\n\nResumo", source: "https://example.org/aula", external: true,
    });
    expect(readingParts("Uma aula de leitura").external).toBe(false);
  });

  it("aceita curso mínimo íntegro", () =>
    expect(getCourseDraftIssues(course())).toEqual([]));

  it("permite enviar curso enquanto vídeo e áudio processam", () => {
    const value = course();
    value.modules[0].lessons[0].uploadState = "processing";
    value.modules[0].lessons.push({
      ...value.modules[0].lessons[0], id: "audio", lessonType: "audio",
    });
    expect(getCourseDraftIssues(value)).toEqual([]);
  });

  it.each(["idle", "preparing", "uploading", "failed", "cancelled"] as const)(
    "bloqueia transferência incompleta ou inválida: %s", (uploadState) => {
      const value = course();
      value.modules[0].lessons[0].uploadState = uploadState;
      expect(getCourseDraftIssues(value)).toContain("Conclua o envio das mídias das aulas");
    },
  );

  it("não aceita aula sem asset mesmo marcada como processing", () => {
    const value = course();
    Object.assign(value.modules[0].lessons[0], { uploadState: "processing", mediaAssetId: null });
    expect(getCourseDraftIssues(value)).toContain("Conclua o envio das mídias das aulas");
  });

  it("permite aula textual como unidade válida", () => {
    const value = course();
    value.modules[0].lessons[0] = {
      ...value.modules[0].lessons[0],
      lessonType: "text",
      body: "Conteúdo da aula",
      fileUrl: "",
      mediaAssetId: null,
      uploadState: "ready",
    };
    expect(getCourseDraftIssues(value)).toEqual([]);
  });

  it("impede envio de itens incompletos", () => {
    const value = course();
    value.modules[0].materials = [
      {
        id: "material",
        title: "Planilha",
        description: "",
        fileUrl: "",
        fileType: "",
        fileSize: 0,
      },
    ];
    expect(getCourseDraftIssues(value)).toContain(
      "Envie ou remova os materiais incompletos",
    );
  });

  it("exige prazo válido quando o acesso é limitado", () => {
    expect(
      getCourseDraftIssues(course({ accessType: "limited", accessDays: "0" })),
    ).toContain("Informe o prazo de acesso");
  });
});

describe("Capa na edição do curso", () => {
  const published = { thumbnail: "card.jpg", source: "foto.jpg", titleArt: "titulo.png" };

  it("recupera a foto e o PNG da revisão antiga com a capa já montada", () => {
    const draft = course({ thumbnailUrl: published.thumbnail, titleArtUrl: "" });
    expect(restoreCourseArtwork(draft, published)).toEqual({
      thumbnailUrl: published.source,
      titleArtUrl: published.titleArt,
    });
  });

  it("respeita a troca e a remoção do PNG sem reaplicar a capa montada", () => {
    for (const titleArtUrl of ["novo.png", null]) {
      const draft = course({ thumbnailUrl: published.thumbnail, titleArtUrl });
      expect(restoreCourseArtwork(draft, published)).toEqual({
        thumbnailUrl: published.source,
        titleArtUrl,
      });
    }
  });

  it("preserva uma foto nova e recupera a original após falha no envio", () => {
    const draft = course({ thumbnailUrl: "nova.jpg", titleArtUrl: "novo.png" });
    const expected = { thumbnailUrl: "nova.jpg", titleArtUrl: "novo.png" };
    expect(restoreCourseArtwork(draft, published)).toEqual(expected);
    expect(restoreCourseArtwork({
      ...draft, cardSourceUrl: "nova.jpg", thumbnailUrl: "gerada.jpg",
    }, published)).toEqual(expected);
  });
});
