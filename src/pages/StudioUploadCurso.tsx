import { composeCourseCard } from "@/lib/studio/courseCard";
import { readingParts } from "@/lib/studio/reading";
import { MinimumPlanPicker } from "@/components/studio/MinimumPlanPicker";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  Archive,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Cloud,
  CloudOff,
  Eye,
  File,
  FileAudio,
  FileText,
  ExternalLink,
  FileVideo,
  GripVertical,
  GraduationCap,
  ImagePlus,
  Layers3,
  LoaderCircle,
  Plus,
  Save,
  Send,
  Settings2,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { AppShell, PageHeader } from "@/components/layout";
import { CreatorTemplate } from "@/components/templates";
import {
  V2Button,
  V2ConfirmDialog,
  V2Card,
  V2CardContent,
  V2CardHeader,
  V2Input,
  V2Textarea,
} from "@/components/v2";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { QuizEditor } from "@/components/course-builder/QuizEditor";
import { TagsInput } from "@/components/TagsInput";
import { useMediaUpload } from "@/hooks/useMediaUpload";
import { usePublicationDraft } from "@/hooks/usePublicationDraft";
import { useVideoCompression } from "@/hooks/useVideoCompression";
import { compressImage } from "@/utils/imageCompression";
import {
  createNewPublicationDraftKey,
  isPersistedPublicationDraft,
  isNewPublicationDraftKey,
  visibilityOptions,
  type PublicationVisibility,
} from "@/lib/studio/publication";
import {
  emptyCourseLesson,
  emptyCourseMaterial,
  emptyCourseModule,
  emptyCourseQuiz,
  getCourseDraftIssues,
  restoreCourseArtwork,
  type CourseLessonDraft,
  type CourseModuleDraft,
  type CoursePublicationDraft,
  type CourseQuizDraft,
} from "@/lib/studio/course";
import { toast } from "sonner";
import "@/styles/studio-v2.css";
import "@/styles/studio-publish-v2.css";

type Selection =
  | { type: "course" }
  | { type: "module"; moduleId: string }
  | { type: "lesson" | "quiz" | "material"; moduleId: string; itemId: string };

function SortableItem({
  id,
  active,
  children,
  onClick,
}: {
  id: string;
  active?: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <button
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      type="button"
      className="course-outline-item"
      data-active={active || undefined}
      data-dragging={isDragging || undefined}
      onClick={onClick}
    >
      <span className="course-outline-grip" {...attributes} {...listeners}>
        <GripVertical />
      </span>
      {children}
    </button>
  );
}

const formatDuration = (seconds: number) =>
  seconds
    ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`
    : "Sem duração";

const formatFileSize = (bytes: number) => {
  if (!bytes) return "Arquivo";
  if (bytes >= 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(".0", "")} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
};

function CourseExperiencePreview({
  course,
  mode = "review",
}: {
  course: CoursePublicationDraft;
  mode?: "review" | "dialog";
}) {
  const lessons = course.modules.flatMap((module) => module.lessons);
  const totalDuration = lessons.reduce(
    (total, lesson) => total + lesson.duration,
    0,
  );
  const access =
    visibilityOptions.find((item) => item.id === course.visibility)?.label ??
    "Gratuito";

  const details = (
    <div className={course.titleArtUrl ? "course-experience__details" : "course-experience__content"}>
      <div className="course-experience__context">
        <span>Como o aluno verá</span>
        <span className="course-experience__access">{access}</span>
      </div>
      <div>
        {!course.titleArtUrl && <>
          <p className="course-experience__type">Curso Classfy</p>
          <h2>{course.title || "Seu curso começa a ganhar forma aqui"}</h2>
        </>}
        <p className="course-experience__description">
          {course.description ||
            "Adicione uma descrição para apresentar a transformação e convidar o aluno a começar."}
        </p>
      </div>
      <div className="course-experience__metrics">
        <span>
          <Layers3 /> {course.modules.length}{" "}
          {course.modules.length === 1 ? "módulo" : "módulos"}
        </span>
        <span>
          <BookOpen /> {lessons.length}{" "}
          {lessons.length === 1 ? "aula" : "aulas"}
        </span>
        {totalDuration > 0 && <span><Clock3 /> {formatDuration(totalDuration)}</span>}
      </div>
  </div>
  );

  return (
    <section className="course-experience" data-mode={mode}>
      <div className="course-experience__hero" data-hero={Boolean(course.heroUrl || course.titleArtUrl)} data-artwork={Boolean(course.titleArtUrl)}>
        {course.heroUrl || course.titleArtUrl ? (
          <img
            src={course.heroUrl || course.thumbnailUrl}
            style={{ objectPosition: `${course.heroPosition ?? 70}% 25%` }}
            alt=""
          />
        ) : (
          <div className="course-experience__placeholder" aria-hidden="true">
            <GraduationCap />
          </div>
        )}
        {course.thumbnailUrl && !course.heroUrl && !course.titleArtUrl && <img className="course-experience__card" src={course.thumbnailUrl} alt="Capa do card" />}
        <div className="course-experience__veil" />
        {course.titleArtUrl && <div className="course-experience__content">
          <h2><img className="course-title-image" src={course.titleArtUrl} alt={course.title} /></h2>
        </div>}
        {!course.titleArtUrl && details}
      </div>
      {course.titleArtUrl && details}

      <div className="course-experience__curriculum">
        <header>
          <div>
            <span>Conteúdo do curso</span>
            <h3>Uma jornada clara, módulo por módulo</h3>
          </div>
          <strong>
            {course.modules.reduce(
              (total, module) =>
                total +
                module.lessons.length +
                module.quizzes.length +
                module.materials.length,
              0,
            )}{" "}
            itens
          </strong>
        </header>

        <div className="course-experience__modules">
          {course.modules.map((module, moduleIndex) => {
            const items = [
              ...module.lessons.map((lesson) => ({
                id: lesson.id,
                icon:
                  lesson.lessonType === "audio" ? (
                    <FileAudio />
                  ) : lesson.lessonType === "text" ? (
                    <FileText />
                  ) : (
                    <FileVideo />
                  ),
                title: lesson.title || "Aula sem título",
                meta:
                  lesson.lessonType === "text"
                    ? "Leitura"
                    : formatDuration(lesson.duration),
              })),
              ...module.quizzes.map((quiz) => ({
                id: quiz.id,
                icon: <Archive />,
                title: quiz.title || "Quiz sem título",
                meta: `${quiz.questions.length} ${quiz.questions.length === 1 ? "questão" : "questões"}`,
              })),
              ...module.materials.map((material) => ({
                id: material.id,
                icon: <File />,
                title: material.title || "Material sem título",
                meta: formatFileSize(material.fileSize),
              })),
            ];

            return (
              <article className="course-experience__module" key={module.id}>
                <div className="course-experience__module-heading">
                  <span>{String(moduleIndex + 1).padStart(2, "0")}</span>
                  <div>
                    <h4>{module.title || `Módulo ${moduleIndex + 1}`}</h4>
                    <p>
                      {module.description ||
                        `${items.length} ${items.length === 1 ? "item" : "itens"} nesta etapa`}
                    </p>
                  </div>
                </div>
                {items.length ? (
                  <ol>
                    {items.map((item) => (
                      <li key={item.id}>
                        <span className="course-experience__item-icon">
                          {item.icon}
                        </span>
                        <strong>{item.title}</strong>
                        <small>{item.meta}</small>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="course-experience__module-empty">
                    <Plus />
                    As aulas e materiais deste módulo aparecerão aqui.
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function StudioUploadCurso() {
  const { user, role, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editId = searchParams.get("edit");
  const [sourceLoaded, setSourceLoaded] = useState(!editId);
  const [originalStatus, setOriginalStatus] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection>({ type: "course" });
  const [courseStep, setCourseStep] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [materialUploading, setMaterialUploading] = useState<string | null>(
    null,
  );
  const [isGeneratingTags, setIsGeneratingTags] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [titleArtUrl, setTitleArtUrl] = useState<string | null>("");
  const publishedArtwork = useRef<Parameters<typeof restoreCourseArtwork>[1]>(null);
  const [heroUrl, setHeroUrl] = useState("");
  const [heroPosition, setHeroPosition] = useState(70);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [minimumTier, setMinimumTier] = useState<CoursePublicationDraft["minimumTier"]>("standard");
  const [visibility, setVisibility] = useState<PublicationVisibility>("pro");
  const [price, setPrice] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [level, setLevel] =
    useState<CoursePublicationDraft["level"]>("beginner");
  const [requirements, setRequirements] = useState("");
  const [whatYouLearn, setWhatYouLearn] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [issueCertificate, setIssueCertificate] = useState(true);
  const [accessType, setAccessType] =
    useState<CoursePublicationDraft["accessType"]>("lifetime");
  const [accessDays, setAccessDays] = useState("365");
  const [lessonOrder, setLessonOrder] =
    useState<CoursePublicationDraft["lessonOrder"]>("free");
  const [allowComments, setAllowComments] = useState(true);
  const [allowReviews, setAllowReviews] = useState(true);
  const [allowDownloads, setAllowDownloads] = useState(true);
  const [modules, setModules] = useState<CourseModuleDraft[]>([
    emptyCourseModule(),
  ]);
  const activeLessonUploadRef = useRef<{
    moduleId: string;
    lessonId: string;
  } | null>(null);
  const temporaryFileUrlsRef = useRef(new Set<string>());
  const mediaUpload = useMediaUpload();
  const compression = useVideoCompression();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const payload = useMemo<CoursePublicationDraft>(
    () => ({
      title,
      description,
      thumbnailUrl,
      titleArtUrl,
      heroUrl,
      heroPosition,
      visibility,
      minimumTier: visibility === "pro" ? minimumTier : undefined,
      price,
      discount,
      level,
      requirements,
      whatYouLearn,
      tags,
      issueCertificate,
      accessType,
      accessDays,
      lessonOrder,
      allowComments,
      allowReviews,
      allowDownloads,
      modules,
    }),
    [
      accessDays,
      accessType,
      allowComments,
      allowDownloads,
      allowReviews,
      description,
      discount,
      issueCertificate,
      lessonOrder,
      level,
      modules,
      minimumTier,
      price,
      requirements,
      tags,
      thumbnailUrl,
      titleArtUrl,
      heroUrl,
      heroPosition,
      title,
      visibility,
      whatYouLearn,
    ],
  );

  const restoreDraft = useCallback((saved: CoursePublicationDraft) => {
    setTitle(saved.title ?? "");
    setDescription(saved.description ?? "");
    const artwork = restoreCourseArtwork(saved, publishedArtwork.current);
    setThumbnailUrl(artwork.thumbnailUrl);
    setTitleArtUrl(artwork.titleArtUrl);
    setHeroUrl(saved.heroUrl ?? "");
    setHeroPosition(saved.heroPosition ?? 70);
    setThumbnailPreview(artwork.thumbnailUrl);
    setVisibility(saved.visibility ?? "pro");
    setMinimumTier(saved.minimumTier === "fundador" ? "standard" : saved.minimumTier ?? "standard");
    setPrice(saved.price ?? "0");
    setDiscount(saved.discount ?? "0");
    setLevel(saved.level ?? "beginner");
    setRequirements(saved.requirements ?? "");
    setWhatYouLearn(saved.whatYouLearn ?? "");
    setTags(saved.tags ?? []);
    setIssueCertificate(saved.issueCertificate ?? true);
    setAccessType(saved.accessType ?? "lifetime");
    setAccessDays(saved.accessDays ?? "365");
    setLessonOrder(saved.lessonOrder ?? "free");
    setAllowComments(saved.allowComments ?? true);
    setAllowReviews(saved.allowReviews ?? true);
    setAllowDownloads(saved.allowDownloads ?? true);
    setModules(saved.modules?.length ? saved.modules : [emptyCourseModule()]);
  }, []);

  const requestedDraftKey = searchParams.get("draft");
  const canResumeRequestedDraft =
    !editId && isNewPublicationDraftKey("curso", requestedDraftKey);
  const [generatedDraftKey] = useState(() =>
    createNewPublicationDraftKey("curso"),
  );

  const draftKey = editId
    ? `curso:edit:${editId}`
    : canResumeRequestedDraft
      ? requestedDraftKey!
      : generatedDraftKey;

  useEffect(() => {
    if (editId || canResumeRequestedDraft) return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("draft", generatedDraftKey);
    setSearchParams(nextParams, { replace: true });
  }, [
    canResumeRequestedDraft,
    editId,
    generatedDraftKey,
    searchParams,
    setSearchParams,
  ]);

  const draft = usePublicationDraft({
    userId: user?.id,
    draftKey,
    kind: "curso",
    sourceType: editId ? "course" : null,
    sourceId: editId,
    payload,
    enabled: sourceLoaded,
    onRestore: restoreDraft,
  });

  useEffect(() => {
    if (!editId || !user) return;
    let cancelled = false;
    (async () => {
      const client = supabase as any;
      const { data: course, error } = await client
        .from("courses")
        .select("*")
        .eq("id", editId)
        .eq("creator_id", user.id)
        .single();
      if (cancelled) return;
      if (error || !course) {
        toast.error("Não foi possível abrir este curso.");
        navigate("/studio/contents", { replace: true });
        return;
      }
      const { data: moduleRows } = await client
        .from("course_modules")
        .select("*")
        .eq("course_id", editId)
        .order("order_index");
      const moduleIds = (moduleRows ?? []).map((row: any) => row.id);
      const [lessonsResult, quizzesResult, materialsResult] = moduleIds.length
        ? await Promise.all([
            client
              .from("course_lessons")
              .select("*")
              .in("module_id", moduleIds)
              .order("order_index"),
            client
              .from("course_quizzes")
              .select("*")
              .in("module_id", moduleIds)
              .order("order_index"),
            client
              .from("course_materials")
              .select("*")
              .in("module_id", moduleIds)
              .order("created_at"),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }];
      const mapped: CourseModuleDraft[] = (moduleRows ?? []).map(
        (module: any) => ({
          id: module.id,
          title: module.title,
          description: module.description ?? "",
          lessons: (lessonsResult.data ?? [])
            .filter((item: any) => item.module_id === module.id)
            .map((item: any) => ({
              id: item.id,
              title: item.title,
              description: item.description ?? "",
              lessonType: item.lesson_type ?? "video",
              body: item.body ?? "",
              fileUrl: item.video_url ?? "",
              mediaAssetId: item.media_asset_id ?? null,
              videoProvider: null,
              duration: item.duration_seconds ?? 0,
              isPreview: item.is_preview ?? false,
              uploadState:
                item.lesson_type === "text" || item.media_asset_id
                  ? "ready"
                  : "idle",
            })),
          quizzes: (quizzesResult.data ?? [])
            .filter((item: any) => item.module_id === module.id)
            .map((item: any) => ({
              id: item.id,
              title: item.title,
              description: item.description ?? "",
              questions: item.questions ?? [],
              passingScore: item.passing_score ?? 70,
              maxAttempts: item.max_attempts ?? 3,
            })),
          materials: (materialsResult.data ?? [])
            .filter((item: any) => item.module_id === module.id)
            .map((item: any) => ({
              id: item.id,
              title: item.title,
              description: item.description ?? "",
              fileUrl: item.file_url,
              fileType: item.file_type,
              fileSize: item.file_size ?? 0,
            })),
        }),
      );
      const restored: CoursePublicationDraft = {
        title: course.title,
        description: course.description ?? "",
        thumbnailUrl: course.card_source_url ?? course.thumbnail_url ?? "",
        titleArtUrl: course.title_art_url ?? "",
        heroUrl: course.hero_url ?? "",
        heroPosition: course.hero_position ?? 70,
        visibility: course.visibility ?? "free",
        minimumTier: course.minimum_tier as CoursePublicationDraft["minimumTier"],
        price: String(course.price ?? 0),
        discount: String(course.discount ?? 0),
        level: course.level ?? "beginner",
        requirements: course.requirements ?? "",
        whatYouLearn: course.what_you_learn ?? "",
        tags: course.tags ?? [],
        issueCertificate: course.issue_certificate ?? true,
        accessType: course.access_type ?? "lifetime",
        accessDays: String(course.access_days ?? 365),
        lessonOrder: course.lesson_order ?? "free",
        allowComments: course.allow_comments ?? true,
        allowReviews: course.allow_reviews ?? true,
        allowDownloads: course.allow_downloads ?? true,
        modules: mapped.length ? mapped : [emptyCourseModule()],
      };
      publishedArtwork.current = {
        thumbnail: course.thumbnail_url ?? "",
        source: course.card_source_url ?? "",
        titleArt: course.title_art_url ?? "",
      };
      setOriginalStatus(course.status);
      restoreDraft(restored);
      setSourceLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [editId, navigate, restoreDraft, user]);

  useEffect(() => {
    const target = activeLessonUploadRef.current;
    if (!target) return;
    setModules((current) =>
      current.map((module) =>
        module.id !== target.moduleId
          ? module
          : {
              ...module,
              lessons: module.lessons.map((lesson) =>
                lesson.id === target.lessonId
                  ? { ...lesson, uploadState: mediaUpload.state }
                  : lesson,
              ),
            },
      ),
    );
    if (["ready", "failed", "cancelled"].includes(mediaUpload.state))
      activeLessonUploadRef.current = null;
  }, [mediaUpload.state]);

  // Cada aula acompanha seu próprio asset, inclusive após reabrir o rascunho.
  // O hook de transferência observa apenas o último arquivo enviado.
  const lessonAssetIds = useMemo(
    () => modules.flatMap((module) => module.lessons)
      .filter((lesson) => lesson.lessonType !== "text" && lesson.mediaAssetId)
      .map((lesson) => lesson.mediaAssetId!).sort().join(","),
    [modules],
  );
  useEffect(() => {
    if (!lessonAssetIds) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const { data, error } = await supabase.from("media_assets")
        .select("id, status").in("id", lessonAssetIds.split(","));
      if (cancelled) return;
      if (!error && data) {
        const states = new Map(data.map((asset) => [asset.id, asset.status]));
        setModules((current) => current.map((module) => ({
          ...module,
          lessons: module.lessons.map((lesson) => {
            const status = states.get(lesson.mediaAssetId ?? "");
            const nextState = status === "ready" ? "ready"
              : ["failed", "deleted", "missing"].includes(status ?? "") ? "failed"
              : status === "processing" ? "processing" : null;
            return nextState && nextState !== lesson.uploadState
              ? { ...lesson, uploadState: nextState as CourseLessonDraft["uploadState"] }
              : lesson;
          }),
        })));
        if (data.length === lessonAssetIds.split(",").length &&
          data.every((asset) => ["ready", "failed", "deleted", "missing"].includes(asset.status))) return;
      }
      timer = setTimeout(() => void refresh(), 2500);
    };
    void refresh();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [lessonAssetIds]);

  const updateModule = (
    moduleId: string,
    updater: (module: CourseModuleDraft) => CourseModuleDraft,
  ) =>
    setModules((current) =>
      current.map((module) =>
        module.id === moduleId ? updater(module) : module,
      ),
    );
  const selectedModule =
    "moduleId" in selection
      ? modules.find((module) => module.id === selection.moduleId)
      : undefined;
  const selectedLesson =
    selection.type === "lesson"
      ? selectedModule?.lessons.find((item) => item.id === selection.itemId)
      : undefined;
  const selectedQuiz =
    selection.type === "quiz"
      ? selectedModule?.quizzes.find((item) => item.id === selection.itemId)
      : undefined;
  const selectedMaterial =
    selection.type === "material"
      ? selectedModule?.materials.find((item) => item.id === selection.itemId)
      : undefined;

  const addModule = () => {
    const module = emptyCourseModule();
    setModules((items) => [...items, module]);
    setSelection({ type: "module", moduleId: module.id });
  };
  const addLesson = (moduleId: string) => {
    const lesson = emptyCourseLesson();
    updateModule(moduleId, (module) => ({
      ...module,
      lessons: [...module.lessons, lesson],
    }));
    setSelection({ type: "lesson", moduleId, itemId: lesson.id });
  };
  const addQuiz = (moduleId: string) => {
    const quiz = emptyCourseQuiz();
    updateModule(moduleId, (module) => ({
      ...module,
      quizzes: [...module.quizzes, quiz],
    }));
    setSelection({ type: "quiz", moduleId, itemId: quiz.id });
  };
  const addMaterial = (moduleId: string) => {
    const material = emptyCourseMaterial();
    updateModule(moduleId, (module) => ({
      ...module,
      materials: [...module.materials, material],
    }));
    setSelection({ type: "material", moduleId, itemId: material.id });
  };
  const abandonAsset = (assetId?: string | null) => {
    if (assetId)
      void (supabase as any).rpc("abandon_media_asset", {
        p_media_asset_id: assetId,
      });
  };
  const removeStoredCourseFile = async (url?: string) => {
    if (!url || !user) return;
    const marker = "/storage/v1/object/public/courses/";
    const index = url.indexOf(marker);
    if (index < 0) return;
    const objectPath = decodeURIComponent(url.slice(index + marker.length));
    const { data: fileRecord } = await supabase
      .from("publication_draft_files")
      .select("id")
      .eq("owner_id", user.id)
      .eq("bucket", "courses")
      .eq("object_path", objectPath)
      .eq("state", "draft")
      .maybeSingle();
    if (!fileRecord && !temporaryFileUrlsRef.current.has(url)) return;
    temporaryFileUrlsRef.current.delete(url);
    await supabase.storage.from("courses").remove([objectPath]);
    if (fileRecord)
      await supabase
        .from("publication_draft_files")
        .update({ state: "deleted", updated_at: new Date().toISOString() })
        .eq("id", fileRecord.id);
  };
  const removeModule = (moduleId: string) => {
    const removed = modules.find((item) => item.id === moduleId);
    removed?.lessons.forEach((lesson) => abandonAsset(lesson.mediaAssetId));
    removed?.materials.forEach(
      (material) => void removeStoredCourseFile(material.fileUrl),
    );
    setModules((items) => items.filter((item) => item.id !== moduleId));
    setSelection({ type: "course" });
  };
  const removeItem = (
    moduleId: string,
    type: "lesson" | "quiz" | "material",
    itemId: string,
  ) => {
    const module = modules.find((item) => item.id === moduleId);
    if (type === "lesson")
      abandonAsset(
        module?.lessons.find((item) => item.id === itemId)?.mediaAssetId,
      );
    if (type === "material")
      void removeStoredCourseFile(
        module?.materials.find((item) => item.id === itemId)?.fileUrl,
      );
    updateModule(moduleId, (current) =>
      type === "lesson"
        ? {
            ...current,
            lessons: current.lessons.filter((item) => item.id !== itemId),
          }
        : type === "quiz"
          ? {
              ...current,
              quizzes: current.quizzes.filter((item) => item.id !== itemId),
            }
          : {
              ...current,
              materials: current.materials.filter((item) => item.id !== itemId),
            },
    );
    setSelection({ type: "module", moduleId });
  };

  const handleModuleDrag = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setModules((items) =>
      arrayMove(
        items,
        items.findIndex((item) => item.id === active.id),
        items.findIndex((item) => item.id === over.id),
      ),
    );
  };
  const handleLessonDrag =
    (moduleId: string) =>
    ({ active, over }: DragEndEvent) => {
      if (!over || active.id === over.id) return;
      updateModule(moduleId, (module) => ({
        ...module,
        lessons: arrayMove(
          module.lessons,
          module.lessons.findIndex((item) => item.id === active.id),
          module.lessons.findIndex((item) => item.id === over.id),
        ),
      }));
    };

  const uploadCover = async (file: File, kind: "card" | "hero" | "title") => {
    if (!user || thumbnailUploading) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Escolha uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (kind === "title" && file.type !== "image/png") {
      toast.error("Envie o título em PNG.");
      return;
    }
    setThumbnailUploading(true);
    const previewUrl = URL.createObjectURL(file);
    if (kind === "card") setThumbnailPreview(previewUrl);
    try {
      if (kind === "title") {
        const image = new Image();
        image.src = previewUrl;
        await image.decode();
      }
      const compressed = kind === "title" ? file : await compressImage(file, kind === "hero" ? 2400 : 1600, 1350, 0.88);
      const extension = kind === "title" ? "png" : "jpg";
      const path = `${user.id}/covers/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage
        .from("courses")
        .upload(path, compressed, { cacheControl: "31536000" });
      if (error) throw error;
      const { data } = supabase.storage.from("courses").getPublicUrl(path);
      if (kind === "title") setTitleArtUrl(data.publicUrl);
      else if (kind === "hero") {
        setHeroUrl(data.publicUrl);
        setHeroPosition(70);
      } else {
        setThumbnailUrl(data.publicUrl);
        setThumbnailPreview(data.publicUrl);
      }
      toast.success(kind === "title" ? "Título em PNG pronto." : kind === "hero" ? "Imagem de destaque pronta." : "Capa pronta.");
    } catch (error) {
      setThumbnailPreview(thumbnailUrl);
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar a capa.",
      );
    } finally {
      URL.revokeObjectURL(previewUrl);
      setThumbnailUploading(false);
    }
  };

  const uploadLessonMedia = async (
    moduleId: string,
    lesson: CourseLessonDraft,
    file: File,
  ) => {
    const expectsAudio = lesson.lessonType === "audio";
    if (
      (expectsAudio && !file.type.startsWith("audio/")) ||
      (!expectsAudio && !file.type.startsWith("video/"))
    ) {
      toast.error(
        expectsAudio
          ? "Escolha um arquivo de áudio."
          : "Escolha um arquivo de vídeo.",
      );
      return;
    }
    try {
      const saved = await draft.saveNow();
      if (!isPersistedPublicationDraft(saved))
        throw new Error(
          "Conecte-se à internet para iniciar o envio. O curso continua salvo neste dispositivo.",
        );
      let prepared = file;
      if (!expectsAudio) {
        try {
          prepared = await compression.compressVideo(file, {
            quality: "balanced",
            maxWidth: 1920,
            maxHeight: 1080,
          });
        } catch {
          prepared = file;
        }
      }
      activeLessonUploadRef.current = { moduleId, lessonId: lesson.id };
      const result = await mediaUpload.upload({
        file: prepared,
        title: lesson.title || file.name,
        mediaType: expectsAudio ? "audio" : "video",
        draftId: saved?.id ?? draft.draftId,
        slotKey: `lesson:${lesson.id}`,
        onTargetCreated: (target) => {
          if (
            lesson.mediaAssetId &&
            lesson.mediaAssetId !== target.mediaAssetId
          )
            abandonAsset(lesson.mediaAssetId);
          updateModule(moduleId, (module) => ({
            ...module,
            lessons: module.lessons.map((item) =>
              item.id === lesson.id
                ? {
                    ...item,
                    fileUrl: target.fileUrl,
                    mediaAssetId: target.mediaAssetId,
                    videoProvider: target.provider,
                    uploadState: "uploading",
                  }
                : item,
            ),
          }));
        },
      });
      if (lesson.mediaAssetId && lesson.mediaAssetId !== result.mediaAssetId)
        abandonAsset(lesson.mediaAssetId);
      const element = document.createElement(expectsAudio ? "audio" : "video");
      element.preload = "metadata";
      element.src = URL.createObjectURL(file);
      element.onloadedmetadata = () =>
        updateModule(moduleId, (module) => ({
          ...module,
          lessons: module.lessons.map((item) =>
            item.id === lesson.id
              ? { ...item, duration: Math.floor(element.duration || 0) }
              : item,
          ),
        }));
      updateModule(moduleId, (module) => ({
        ...module,
        lessons: module.lessons.map((item) =>
          item.id === lesson.id
            ? {
                ...item,
                fileUrl: result.fileUrl,
                mediaAssetId: result.mediaAssetId,
                videoProvider: result.provider,
                uploadState: "processing",
              }
            : item,
        ),
      }));
      toast.success(
        "Arquivo enviado. Você já pode enviar o curso para análise; o processamento continua em segundo plano.",
      );
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        toast.error(
          error instanceof Error
            ? error.message
            : "Não foi possível enviar a mídia.",
        );
    }
  };

  const uploadMaterial = async (
    moduleId: string,
    materialId: string,
    file: File,
  ) => {
    if (!user) return;
    setMaterialUploading(materialId);
    try {
      const saved = await draft.saveNow();
      if (!isPersistedPublicationDraft(saved))
        throw new Error(
          "Conecte-se à internet para anexar o material. O restante do curso continua salvo neste dispositivo.",
        );
      const previousUrl = modules
        .find((module) => module.id === moduleId)
        ?.materials.find((item) => item.id === materialId)?.fileUrl;
      const extension = file.name.split(".").pop() || "bin";
      const path = `${user.id}/materials/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage
        .from("courses")
        .upload(path, file, { cacheControl: "31536000" });
      if (error) throw error;
      const { data } = supabase.storage.from("courses").getPublicUrl(path);
      const { error: fileRecordError } = await supabase
        .from("publication_draft_files")
        .insert({
          draft_id: saved!.id,
          owner_id: user.id,
          bucket: "courses",
          object_path: path,
          file_name: file.name,
          mime_type: file.type || null,
          size_bytes: file.size,
        });
      if (fileRecordError) {
        await supabase.storage.from("courses").remove([path]);
        throw fileRecordError;
      }
      temporaryFileUrlsRef.current.add(data.publicUrl);
      updateModule(moduleId, (module) => ({
        ...module,
        materials: module.materials.map((item) =>
          item.id === materialId
            ? {
                ...item,
                title: item.title || file.name,
                fileUrl: data.publicUrl,
                fileType: file.type || "application/octet-stream",
                fileSize: file.size,
              }
            : item,
        ),
      }));
      if (previousUrl && previousUrl !== data.publicUrl)
        void removeStoredCourseFile(previousUrl);
      toast.success("Material anexado.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o material.",
      );
    } finally {
      setMaterialUploading(null);
    }
  };

  const generateTags = async () => {
    if (!title.trim()) {
      toast.error("Escreva o título antes de gerar tags.");
      return;
    }
    setIsGeneratingTags(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-tags", {
        body: { title, description, contentType: "curso" },
      });
      if (error) throw error;
      if (!Array.isArray(data?.tags) || !data.tags.length) {
        throw new Error("Não foi possível sugerir tags agora.");
      }
      setTags((current) => Array.from(new Set([...current, ...data.tags])));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível sugerir tags agora.");
    } finally {
      setIsGeneratingTags(false);
    }
  };
  const issues = useMemo(() => [
    ...getCourseDraftIssues(payload),
    ...(thumbnailUploading ? ["Aguarde o envio da capa"] : []),
    ...(compression.isCompressing || ["preparing", "uploading"].includes(mediaUpload.state)
      ? ["Conclua o envio das mídias das aulas"] : []),
    ...(materialUploading ? ["Aguarde o envio do material"] : []),
  ], [payload, thumbnailUploading, compression.isCompressing, mediaUpload.state, materialUploading]);
  const totalUnits = modules.reduce(
    (total, module) => total + module.lessons.length + module.quizzes.length,
    0,
  );
  const totalDuration = modules
    .flatMap((module) => module.lessons)
    .reduce((total, lesson) => total + lesson.duration, 0);

  const submit = async () => {
    if (issues.length) {
      toast.error(issues[0]);
      return;
    }
    setSubmitting(true);
    try {
      let submission = payload;
      if (payload.titleArtUrl && user) {
        const card = await composeCourseCard(payload.thumbnailUrl, payload.titleArtUrl);
        const path = `${user.id}/covers/${crypto.randomUUID()}.jpg`;
        const bucket = supabase.storage.from("courses");
        const { error } = await bucket.upload(path, card, { cacheControl: "31536000" });
        if (error) throw error;
        submission = { ...payload, cardSourceUrl: payload.thumbnailUrl, thumbnailUrl: bucket.getPublicUrl(path).data.publicUrl };
      }
      const saved = await draft.savePayload(submission);
      const activeId = isPersistedPublicationDraft(saved) ? saved!.id : null;
      if (!activeId)
        throw new Error(
          "Conecte-se à internet para enviar o curso para análise.",
        );
      const { data, error } = await (supabase as any).rpc(
        "submit_course_publication",
        { p_draft_id: activeId },
      );
      if (error) throw error;
      draft.clearLocal();
      toast.success(
        data?.isRevision
          ? "Revisão enviada. O curso atual continua publicado."
          : "Curso enviado para análise.",
      );
      navigate("/studio/contents");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o curso.",
      );
    } finally {
      setSubmitting(false);
    }
  };
  const discardCourseDraft = async () => {
    if (discarding) return;
    setDiscarding(true);
    try {
      modules
        .flatMap((module) => module.lessons)
        .forEach((lesson) => abandonAsset(lesson.mediaAssetId));
      await Promise.all(
        modules
          .flatMap((module) => module.materials)
          .map((material) => removeStoredCourseFile(material.fileUrl)),
      );
      await draft.discard();
      setDiscardOpen(false);
      navigate("/studio/contents");
    } catch {
      toast.error("Não foi possível descartar o rascunho. Tente novamente.");
    } finally {
      setDiscarding(false);
    }
  };
  const closeCourseWizard = async () => {
    if (
      ["preparing", "uploading"].includes(mediaUpload.state) ||
      compression.isCompressing ||
      materialUploading || thumbnailUploading || submitting
    ) {
      toast.info("Aguarde o envio terminar antes de fechar esta janela.");
      return;
    }
    const hasCourseProgress = Boolean(
      draft.draftId ||
      title.trim() ||
      description.trim() ||
      thumbnailUrl ||
      modules.some(
        (module) =>
          module.title.trim() ||
          module.description.trim() ||
          module.lessons.length ||
          module.quizzes.length ||
          module.materials.length,
      ),
    );
    if (editId) await draft.saveIfChanged();
    else if (hasCourseProgress) await draft.saveNow();
    navigate("/studio/contents");
  };

  if (loading || !sourceLoaded)
    return (
      <div className="cf-v2 studio-publish-loading">
        <LoaderCircle className="animate-spin" />
        <strong>Preparando o construtor...</strong>
      </div>
    );
  if (!user || (role !== "creator" && role !== "admin"))
    return <Navigate to="/" replace />;
  if (profile?.creator_status !== "approved" && role !== "admin")
    return (
      <AppShell
        variant="studio"
        title="Criar curso"
        contentClassName="studio-page-shell"
      >
        <div className="studio-access-state">
          <BookOpen />
          <h1>Seu Studio ainda não está liberado</h1>
          <p>Quando seu perfil for aprovado, você poderá criar cursos.</p>
        </div>
      </AppShell>
    );
  const saveIcon =
    draft.state === "offline" ? (
      <CloudOff />
    ) : draft.state === "saving" ? (
      <LoaderCircle className="animate-spin" />
    ) : (
      <Cloud />
    );

  return (
    <AppShell
      variant="studio"
      title={editId ? "Editar curso" : "Novo curso"}
      contentClassName="studio-page-shell"
    >
      <CreatorTemplate
        className="studio-template studio-publish-template"
        width="full"
        density="comfortable"
        header={
          <PageHeader
            title={editId ? "Edite seu curso." : "Construa seu curso."}
            description={
              originalStatus === "approved"
                ? "O curso publicado continua no ar enquanto esta revisão é analisada."
                : "Organize módulos, aulas, quizzes e materiais sem perder o progresso."
            }
            action={
              <div className="studio-wizard-header-actions">
                <span className="studio-draft-state" data-state={draft.state}>
                  {saveIcon}
                  {draft.label}
                </span>
                <button
                  type="button"
                  className="studio-wizard-close studio-wizard-discard"
                  aria-label="Descartar rascunho"
                  onClick={() => setDiscardOpen(true)}
                >
                  <Trash2 />
                </button>
                <button
                  type="button"
                  className="studio-wizard-close"
                  aria-label="Fechar criação do curso"
                  onClick={() => void closeCourseWizard()}
                >
                  <X />
                </button>
              </div>
            }
          />
        }
      >
        <nav
          className="studio-wizard-steps studio-wizard-steps--course"
          aria-label="Etapas da criação do curso"
        >
          <ol>
            {["Estrutura e informações", "Revisão e publicação"].map(
              (step, index) => (
                <li
                  key={step}
                  data-active={index === courseStep || undefined}
                  data-complete={index < courseStep || undefined}
                >
                  <span>{index < courseStep ? <Check /> : index + 1}</span>
                  <strong>{step}</strong>
                </li>
              ),
            )}
          </ol>
        </nav>
        <div className="course-builder-layout" data-step={courseStep}>
          <aside
            className={`course-outline ${courseStep !== 0 ? "studio-wizard-hidden" : ""}`}
          >
            <div className="course-outline-header">
              <div>
                <strong>Estrutura</strong>
                <span>
                  {modules.length} {modules.length === 1 ? "módulo" : "módulos"}
                </span>
              </div>
              <V2Button
                size="sm"
                variant="quiet"
                leadingIcon={<Plus />}
                onClick={addModule}
              >
                Módulo
              </V2Button>
            </div>
            <button
              type="button"
              className="course-outline-course"
              data-active={selection.type === "course" || undefined}
              onClick={() => setSelection({ type: "course" })}
            >
              <BookOpen />
              <span>
                <strong>Informações do curso</strong>
                <small>Capa, acesso e configurações</small>
              </span>
            </button>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleModuleDrag}
            >
              <SortableContext
                items={modules.map((module) => module.id)}
                strategy={verticalListSortingStrategy}
              >
                {modules.map((module, moduleIndex) => (
                  <section className="course-outline-module" key={module.id}>
                    <SortableItem
                      id={module.id}
                      active={
                        selection.type === "module" &&
                        selection.moduleId === module.id
                      }
                      onClick={() =>
                        setSelection({ type: "module", moduleId: module.id })
                      }
                    >
                      <Layers3 />
                      <span>
                        <strong>
                          {module.title || `Módulo ${moduleIndex + 1}`}
                        </strong>
                        <small>
                          {module.lessons.length + module.quizzes.length}{" "}
                          unidades
                        </small>
                      </span>
                    </SortableItem>
                    <div className="course-outline-units">
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleLessonDrag(module.id)}
                      >
                        <SortableContext
                          items={module.lessons.map((lesson) => lesson.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          {module.lessons.map((lesson) => (
                            <SortableItem
                              key={lesson.id}
                              id={lesson.id}
                              active={
                                selection.type === "lesson" &&
                                selection.itemId === lesson.id
                              }
                              onClick={() =>
                                setSelection({
                                  type: "lesson",
                                  moduleId: module.id,
                                  itemId: lesson.id,
                                })
                              }
                            >
                              {lesson.lessonType === "audio" ? (
                                <FileAudio />
                              ) : lesson.lessonType === "text" ? (
                                <FileText />
                              ) : (
                                <FileVideo />
                              )}
                              <span>
                                <strong>
                                  {lesson.title || "Aula sem título"}
                                </strong>
                                <small>
                                  {lesson.lessonType === "text"
                                    ? readingParts(lesson.body).external ? "Material externo" : "Texto"
                                    : formatDuration(lesson.duration)}
                                </small>
                              </span>
                            </SortableItem>
                          ))}
                        </SortableContext>
                      </DndContext>
                      {module.quizzes.map((quiz) => (
                        <button
                          key={quiz.id}
                          type="button"
                          className="course-outline-item course-outline-item--fixed"
                          data-active={
                            (selection.type === "quiz" &&
                              selection.itemId === quiz.id) ||
                            undefined
                          }
                          onClick={() =>
                            setSelection({
                              type: "quiz",
                              moduleId: module.id,
                              itemId: quiz.id,
                            })
                          }
                        >
                          <span className="course-outline-grip">
                            <Archive />
                          </span>
                          <span>
                            <strong>{quiz.title || "Quiz sem título"}</strong>
                            <small>{quiz.questions.length} questões</small>
                          </span>
                        </button>
                      ))}
                      {module.materials.map((material) => (
                        <button
                          key={material.id}
                          type="button"
                          className="course-outline-item course-outline-item--fixed"
                          data-active={
                            (selection.type === "material" &&
                              selection.itemId === material.id) ||
                            undefined
                          }
                          onClick={() =>
                            setSelection({
                              type: "material",
                              moduleId: module.id,
                              itemId: material.id,
                            })
                          }
                        >
                          <span className="course-outline-grip">
                            <File />
                          </span>
                          <span>
                            <strong>
                              {material.title || "Material sem título"}
                            </strong>
                            <small>
                              {material.fileUrl ? "Anexado" : "Pendente"}
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="course-outline-add">
                      <button
                        type="button"
                        onClick={() => addLesson(module.id)}
                      >
                        + Aula
                      </button>
                      <button type="button" onClick={() => addQuiz(module.id)}>
                        + Quiz
                      </button>
                      <button
                        type="button"
                        onClick={() => addMaterial(module.id)}
                      >
                        + Material
                      </button>
                    </div>
                  </section>
                ))}
              </SortableContext>
            </DndContext>
          </aside>

          <section
            className={`course-unit-editor ${courseStep !== 0 ? "studio-wizard-hidden" : ""}`}
          >
            {selection.type === "course" && (
              <CourseInfoEditor
                payload={payload}
                setTitle={setTitle}
                setDescription={setDescription}
                setVisibility={setVisibility}
                setMinimumTier={setMinimumTier}
                setPrice={setPrice}
                setDiscount={setDiscount}
                setLevel={setLevel}
                setRequirements={setRequirements}
                setWhatYouLearn={setWhatYouLearn}
                setTags={setTags}
                generateTags={generateTags}
                generatingTags={isGeneratingTags}
                thumbnailPreview={thumbnailPreview}
                thumbnailUploading={thumbnailUploading}
                uploadCover={uploadCover}
                removeTitleArt={() => setTitleArtUrl(null)}
                setHeroPosition={setHeroPosition}
                removeHero={() => { setHeroUrl(""); setHeroPosition(70); }}
                setIssueCertificate={setIssueCertificate}
                setAccessType={setAccessType}
                setAccessDays={setAccessDays}
                setLessonOrder={setLessonOrder}
                setAllowComments={setAllowComments}
                setAllowReviews={setAllowReviews}
                setAllowDownloads={setAllowDownloads}
              />
            )}
            {selection.type === "module" && selectedModule && (
              <V2Card elevation="panel">
                <V2CardHeader>
                  <div className="studio-publish-heading">
                    <span className="studio-icon">
                      <Layers3 />
                    </span>
                    <div>
                      <h2>Dados do módulo</h2>
                      <p>Um nome claro ajuda o aluno a entender a sequência.</p>
                    </div>
                  </div>
                  <V2Button
                    variant="quiet"
                    size="sm"
                    leadingIcon={<Trash2 />}
                    onClick={() => removeModule(selectedModule.id)}
                  >
                    Remover
                  </V2Button>
                </V2CardHeader>
                <V2CardContent className="studio-publish-fields">
                  <V2Input
                    label="Nome do módulo"
                    value={selectedModule.title}
                    onChange={(event) =>
                      updateModule(selectedModule.id, (module) => ({
                        ...module,
                        title: event.target.value,
                      }))
                    }
                    placeholder="Ex.: Fundamentos"
                  />
                  <V2Textarea
                    label="Descrição"
                    value={selectedModule.description}
                    onChange={(event) =>
                      updateModule(selectedModule.id, (module) => ({
                        ...module,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Explique o que será estudado neste módulo"
                  />
                  <div className="course-quick-add">
                    <V2Button
                      leadingIcon={<FileVideo />}
                      onClick={() => addLesson(selectedModule.id)}
                    >
                      Adicionar aula
                    </V2Button>
                    <V2Button
                      variant="secondary"
                      leadingIcon={<Archive />}
                      onClick={() => addQuiz(selectedModule.id)}
                    >
                      Adicionar quiz
                    </V2Button>
                    <V2Button
                      variant="secondary"
                      leadingIcon={<File />}
                      onClick={() => addMaterial(selectedModule.id)}
                    >
                      Anexar material
                    </V2Button>
                  </div>
                </V2CardContent>
              </V2Card>
            )}
            {selection.type === "lesson" &&
              selectedModule &&
              selectedLesson && (
                <LessonEditor
                  lesson={selectedLesson}
                  upload={uploadLessonMedia}
                  progress={
                    activeLessonUploadRef.current?.lessonId ===
                    selectedLesson.id
                      ? mediaUpload.progress
                      : 0
                  }
                  error={
                    activeLessonUploadRef.current?.lessonId ===
                    selectedLesson.id
                      ? mediaUpload.error
                      : null
                  }
                  update={(changes) =>
                    updateModule(selectedModule.id, (module) => ({
                      ...module,
                      lessons: module.lessons.map((item) =>
                        item.id === selectedLesson.id
                          ? { ...item, ...changes }
                          : item,
                      ),
                    }))
                  }
                  changeType={(type, external = false) => {
                    if (type === "text")
                      abandonAsset(selectedLesson.mediaAssetId);
                    updateModule(selectedModule.id, (module) => ({
                      ...module,
                      lessons: module.lessons.map((item) =>
                        item.id === selectedLesson.id
                          ? {
                              ...item,
                              lessonType: type,
                              body: type === "text" ? (external ? "Fonte: \n" : "") + item.body : "",
                              fileUrl: type === "text" ? "" : item.fileUrl,
                              mediaAssetId:
                                type === "text" ? null : item.mediaAssetId,
                              uploadState:
                                type === "text" ? "ready" : item.uploadState,
                            }
                          : item,
                      ),
                    }));
                  }}
                  remove={() =>
                    removeItem(selectedModule.id, "lesson", selectedLesson.id)
                  }
                  moduleId={selectedModule.id}
                />
              )}
            {selection.type === "quiz" && selectedModule && selectedQuiz && (
              <QuizEditor
                quiz={selectedQuiz}
                onUpdate={(quiz: CourseQuizDraft) =>
                  updateModule(selectedModule.id, (module) => ({
                    ...module,
                    quizzes: module.quizzes.map((item) =>
                      item.id === selectedQuiz.id ? quiz : item,
                    ),
                  }))
                }
                onClose={() =>
                  setSelection({ type: "module", moduleId: selectedModule.id })
                }
              />
            )}
            {selection.type === "material" &&
              selectedModule &&
              selectedMaterial && (
                <V2Card elevation="panel">
                  <V2CardHeader>
                    <div className="studio-publish-heading">
                      <span className="studio-icon">
                        <File />
                      </span>
                      <div>
                        <h2>Material complementar</h2>
                        <p>Anexe um arquivo real para acompanhar o módulo.</p>
                      </div>
                    </div>
                    <V2Button
                      variant="quiet"
                      size="sm"
                      leadingIcon={<Trash2 />}
                      onClick={() =>
                        removeItem(
                          selectedModule.id,
                          "material",
                          selectedMaterial.id,
                        )
                      }
                    >
                      Remover
                    </V2Button>
                  </V2CardHeader>
                  <V2CardContent className="studio-publish-fields">
                    <V2Input
                      label="Nome do material"
                      value={selectedMaterial.title}
                      onChange={(event) =>
                        updateModule(selectedModule.id, (module) => ({
                          ...module,
                          materials: module.materials.map((item) =>
                            item.id === selectedMaterial.id
                              ? { ...item, title: event.target.value }
                              : item,
                          ),
                        }))
                      }
                    />
                    <V2Textarea
                      label="Descrição"
                      value={selectedMaterial.description}
                      onChange={(event) =>
                        updateModule(selectedModule.id, (module) => ({
                          ...module,
                          materials: module.materials.map((item) =>
                            item.id === selectedMaterial.id
                              ? { ...item, description: event.target.value }
                              : item,
                          ),
                        }))
                      }
                    />
                    {selectedMaterial.fileUrl ? (
                      <div className="course-file-ready">
                        <Check />
                        <span>
                          <strong>{selectedMaterial.title}</strong>
                          <small>
                            {selectedMaterial.fileType} ·{" "}
                            {Math.ceil(selectedMaterial.fileSize / 1024)} KB
                          </small>
                        </span>
                        <label>
                          <span>Substituir</span>
                          <input
                            type="file"
                            onChange={(event) =>
                              event.target.files?.[0] &&
                              void uploadMaterial(
                                selectedModule.id,
                                selectedMaterial.id,
                                event.target.files[0],
                              )
                            }
                          />
                        </label>
                      </div>
                    ) : (
                      <label className="studio-upload-dropzone studio-upload-dropzone--compact">
                        <UploadCloud />
                        <strong>
                          {materialUploading === selectedMaterial.id
                            ? "Enviando material..."
                            : "Escolha o arquivo"}
                        </strong>
                        <span>
                          PDF, planilha, apresentação, documento ou arquivo
                          compactado.
                        </span>
                        <input
                          type="file"
                          disabled={materialUploading === selectedMaterial.id}
                          onChange={(event) =>
                            event.target.files?.[0] &&
                            void uploadMaterial(
                              selectedModule.id,
                              selectedMaterial.id,
                              event.target.files[0],
                            )
                          }
                        />
                      </label>
                    )}
                  </V2CardContent>
                </V2Card>
              )}
          </section>

          <aside
            className={`course-publish-panel ${courseStep !== 1 ? "studio-wizard-hidden" : ""}`}
          >
            <div className="course-final-review">
              <CourseExperiencePreview course={payload} />
              <V2Card className="course-readiness-card">
                <V2CardHeader>
                  <div>
                    <h2>Pronto para apresentar?</h2>
                    <p>
                      Após o envio dos arquivos, você pode concluir o curso.
                      As mídias continuam processando em segundo plano.
                    </p>
                  </div>
                  <div
                    className="studio-review-status"
                    data-complete={!issues.length || undefined}
                  >
                    {issues.length ? <CircleAlert /> : <Check />}
                    <strong>
                      {issues.length
                        ? `${issues.length} ${issues.length === 1 ? "pendência" : "pendências"}`
                        : "Tudo certo"}
                    </strong>
                  </div>
                </V2CardHeader>
                <V2CardContent>
                  <ul className="studio-review-list">
                    {issues.length ? (
                      issues.map((issue) => (
                        <li key={issue}>
                          <span />
                          {issue}
                        </li>
                      ))
                    ) : (
                      <li>
                        <Check />
                        Seu curso será enviado como uma única versão para
                        análise.
                      </li>
                    )}
                  </ul>
                  <dl className="studio-review-summary">
                    <div>
                      <dt>Acesso</dt>
                      <dd>
                        {
                          visibilityOptions.find(
                            (item) => item.id === visibility,
                          )?.label
                        }
                      </dd>
                    </div>
                    <div>
                      <dt>Ordem das aulas</dt>
                      <dd>
                        {lessonOrder === "sequential" ? "Sequencial" : "Livre"}
                      </dd>
                    </div>
                    <div>
                      <dt>Certificado</dt>
                      <dd>{issueCertificate ? "Incluído" : "Não incluído"}</dd>
                    </div>
                    <div>
                      <dt>Duração em mídia</dt>
                      <dd>{formatDuration(totalDuration)}</dd>
                    </div>
                  </dl>
                </V2CardContent>
              </V2Card>
            </div>
          </aside>
        </div>
        <footer className="studio-wizard-footer course-wizard-footer">
          <div className="studio-wizard-footer__status">
            <Layers3 />
            <div>
              <strong>
                {modules.length} {modules.length === 1 ? "módulo" : "módulos"} ·{" "}
                {totalUnits} {totalUnits === 1 ? "unidade" : "unidades"}
              </strong>
              <span>
                {courseStep === 0
                  ? "Organize o curso e preencha as informações."
                  : issues.length
                    ? "Revise as pendências antes de enviar."
                    : "Tudo pronto para enviar à análise."}
              </span>
            </div>
          </div>
          <div className="studio-wizard-footer__actions">
            <V2Button
              variant="quiet"
              leadingIcon={<Save />}
              onClick={() => void draft.saveNow()}
            >
              Salvar rascunho
            </V2Button>
            {courseStep === 1 && (
              <V2Button
                variant="secondary"
                leadingIcon={<ChevronLeft />}
                onClick={() => setCourseStep(0)}
              >
                Voltar
              </V2Button>
            )}
            {courseStep === 0 ? (
              <V2Button
                trailingIcon={<ChevronRight />}
                onClick={() => setCourseStep(1)}
              >
                Revisar curso
              </V2Button>
            ) : (
              <>
                <V2Button
                  variant="secondary"
                  leadingIcon={<Eye />}
                  onClick={() => setPreviewOpen(true)}
                >
                  Pré-visualizar
                </V2Button>
                <V2Button
                  leadingIcon={
                    submitting ? (
                      <LoaderCircle className="animate-spin" />
                    ) : (
                      <Send />
                    )
                  }
                  disabled={submitting || issues.length > 0}
                  onClick={() => void submit()}
                >
                  {submitting ? "Enviando..." : "Enviar para análise"}
                </V2Button>
              </>
            )}
          </div>
        </footer>
      </CreatorTemplate>
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent
          className="studio-preview-dialog course-preview-dialog"
          overlayClassName="studio-preview-overlay"
        >
          <DialogHeader className="course-preview-dialog__header">
            <DialogTitle>Prévia do curso</DialogTitle>
            <DialogDescription>
              Esta é a apresentação que o aluno encontrará antes de começar.
            </DialogDescription>
          </DialogHeader>
          <CourseExperiencePreview course={payload} mode="dialog" />
        </DialogContent>
      </Dialog>
      <V2ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Descartar este curso?"
        description="O rascunho e os arquivos vinculados a ele serão removidos."
        cancelLabel="Continuar editando"
        confirmLabel="Descartar rascunho"
        workingLabel="Descartando…"
        isWorking={discarding}
        layer="nested"
        onConfirm={discardCourseDraft}
      />
    </AppShell>
  );
}

export default function StudioUploadCursoRoute() {
  const location = useLocation();
  return <StudioUploadCurso key={`${location.pathname}${location.search}`} />;
}

function CourseInfoEditor(props: {
  payload: CoursePublicationDraft;
  setTitle: (value: string) => void;
  setDescription: (value: string) => void;
  setVisibility: (value: PublicationVisibility) => void;
  setMinimumTier: (value: CoursePublicationDraft["minimumTier"]) => void;
  setPrice: (value: string) => void;
  setDiscount: (value: string) => void;
  setLevel: (value: CoursePublicationDraft["level"]) => void;
  setRequirements: (value: string) => void;
  setWhatYouLearn: (value: string) => void;
  setTags: (value: string[]) => void;
  generateTags: () => void;
  generatingTags: boolean;
  thumbnailPreview: string;
  thumbnailUploading: boolean;
  uploadCover: (file: File, kind: "card" | "hero" | "title") => void;
  setHeroPosition: (position: number) => void;
  removeHero: () => void;
  removeTitleArt: () => void;
  setIssueCertificate: (value: boolean) => void;
  setAccessType: (value: CoursePublicationDraft["accessType"]) => void;
  setAccessDays: (value: string) => void;
  setLessonOrder: (value: CoursePublicationDraft["lessonOrder"]) => void;
  setAllowComments: (value: boolean) => void;
  setAllowReviews: (value: boolean) => void;
  setAllowDownloads: (value: boolean) => void;
}) {
  const { payload } = props;
  return (
    <>
      <V2Card elevation="panel">
        <V2CardHeader>
          <div className="studio-publish-heading">
            <span className="studio-icon">
              <BookOpen />
            </span>
            <div>
              <h2>Informações do curso</h2>
              <p>Diga para quem é o curso e o que será aprendido.</p>
            </div>
          </div>
        </V2CardHeader>
        <V2CardContent className="studio-publish-fields">
          <V2Input
            label="Título"
            value={payload.title}
            onChange={(event) => props.setTitle(event.target.value)}
          />
          <div className="course-title-art">
            <label>
              <ImagePlus size={18} />
              {payload.titleArtUrl ? "Trocar PNG" : "Adicionar título em PNG"}
              <input type="file" accept="image/png" disabled={props.thumbnailUploading}
                onChange={event => {
                  const file = event.target.files?.[0];
                  if (file) props.uploadCover(file, "title");
                  event.target.value = "";
                }} />
            </label>
            <span>Opcional. Use fundo transparente. O texto continua na busca.</span>
            {payload.titleArtUrl && <>
              <img src={payload.titleArtUrl} alt={payload.title} />
              <button type="button" onClick={props.removeTitleArt} disabled={props.thumbnailUploading}>Remover PNG</button>
            </>}
          </div>
          <V2Textarea
            label="Descrição"
            value={payload.description}
            onChange={(event) => props.setDescription(event.target.value)}
          />
          <div className="course-two-fields">
            <label className="cf2-field">
              <span className="cf2-field__label">Nível</span>
              <select
                className="cf2-input"
                value={payload.level}
                onChange={(event) =>
                  props.setLevel(
                    event.target.value as CoursePublicationDraft["level"],
                  )
                }
              >
                <option value="beginner">Iniciante</option>
                <option value="intermediate">Intermediário</option>
                <option value="advanced">Avançado</option>
              </select>
            </label>
            <div className="cf2-field">
              <span className="cf2-field__label">Tags</span>
              <TagsInput
                tags={payload.tags}
                onChange={props.setTags}
                onGenerateTags={props.generateTags}
                isGenerating={props.generatingTags}
              />
            </div>
          </div>
          <V2Textarea
            label="O que a pessoa vai aprender"
            value={payload.whatYouLearn}
            onChange={(event) => props.setWhatYouLearn(event.target.value)}
          />
          <V2Textarea
            label="O que é necessário antes de começar"
            value={payload.requirements}
            onChange={(event) => props.setRequirements(event.target.value)}
          />
        </V2CardContent>
      </V2Card>
      <V2Card elevation="panel">
        <V2CardHeader>
          <div className="studio-publish-heading">
            <span className="studio-icon">
              <ImagePlus />
            </span>
            <div>
              <h2>Imagens do curso</h2>
              <p>Use imagens horizontais em JPG, PNG ou WebP.</p>
            </div>
          </div>
        </V2CardHeader>
        <V2CardContent>
          <div className="course-covers">
            {(["card", "hero"] as const).map(kind => {
              const hero = kind === "hero";
              const image = hero ? payload.heroUrl : props.thumbnailPreview;
              const title = hero ? "Imagem de destaque" : "Capa do card";
              return (
                <div key={kind}>
                  <h3>{title} {hero && <small>Opcional</small>}</h3>
                  <p>{hero ? "Sem texto, com o assunto à direita. Use 16:9 ou mais largo." : "Foto com o assunto à direita. Com PNG, use uma foto sem texto."}</p>
                  <label className={`studio-cover-upload ${image ? "has-image" : ""}`}>
                    {image ? <img src={image} alt="" style={hero ? { objectPosition: `${payload.heroPosition ?? 70}% 25%` } : undefined} /> : (
                      <><ImagePlus /><strong>Adicionar imagem</strong></>
                    )}
                    {!hero && image && payload.titleArtUrl && <span className="course-card-composition">
                      <img src={payload.titleArtUrl} alt={payload.title} />
                    </span>}
                    <input type="file" aria-label={title} disabled={props.thumbnailUploading}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={event => {
                        const file = event.target.files?.[0];
                        if (file) props.uploadCover(file, kind);
                        event.target.value = "";
                      }} />
                  </label>
                  {hero && image && <div className="course-hero-controls">
                    <label>Enquadramento
                      <input type="range" min="0" max="100" value={payload.heroPosition ?? 70}
                        onChange={event => props.setHeroPosition(Number(event.target.value))} />
                    </label>
                    <button type="button" disabled={props.thumbnailUploading} onClick={props.removeHero}>Remover</button>
                  </div>}
                </div>
              );
            })}
          </div>
          {props.thumbnailUploading && <p role="status">Enviando imagem…</p>}
        </V2CardContent>
      </V2Card>
      <V2Card elevation="panel">
        <V2CardHeader>
          <div className="studio-publish-heading">
            <span className="studio-icon">
              <Settings2 />
            </span>
            <div>
              <h2>Acesso e experiência</h2>
              <p>Estas opções serão aplicadas ao curso publicado.</p>
            </div>
          </div>
        </V2CardHeader>
        <V2CardContent className="studio-publish-fields">
          <div className="studio-access-options">
            {visibilityOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                data-selected={payload.visibility === option.id || undefined}
                onClick={() => props.setVisibility(option.id)}
              >
                <span>{payload.visibility === option.id && <Check />}</span>
                <div>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </div>
              </button>
            ))}
            {payload.visibility === "pro" && (
              <MinimumPlanPicker value={payload.minimumTier} onChange={props.setMinimumTier} />
            )}
            {payload.visibility === "paid" && (
              <div className="studio-price-fields">
                <V2Input
                  label="Preço em reais"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={payload.price}
                  onChange={(event) => props.setPrice(event.target.value)}
                />
                <V2Input
                  label="Desconto (%)"
                  type="number"
                  min="0"
                  max="100"
                  value={payload.discount}
                  onChange={(event) => props.setDiscount(event.target.value)}
                />
              </div>
            )}
          </div>
          <div className="course-settings-grid">
            <Toggle
              label="Emitir certificado"
              checked={payload.issueCertificate}
              onChange={props.setIssueCertificate}
            />
            <Toggle
              label="Permitir comentários"
              checked={payload.allowComments}
              onChange={props.setAllowComments}
            />
            <Toggle
              label="Permitir avaliações"
              checked={payload.allowReviews}
              onChange={props.setAllowReviews}
            />
            <Toggle
              label="Permitir downloads"
              checked={payload.allowDownloads}
              onChange={props.setAllowDownloads}
            />
            <label className="cf2-field">
              <span className="cf2-field__label">Prazo de acesso</span>
              <select
                className="cf2-input"
                value={payload.accessType}
                onChange={(event) =>
                  props.setAccessType(
                    event.target.value as CoursePublicationDraft["accessType"],
                  )
                }
              >
                <option value="lifetime">Sem prazo</option>
                <option value="limited">Prazo definido</option>
              </select>
            </label>
            {payload.accessType === "limited" && (
              <V2Input
                label="Dias de acesso"
                type="number"
                min="1"
                value={payload.accessDays}
                onChange={(event) => props.setAccessDays(event.target.value)}
              />
            )}
            <label className="cf2-field">
              <span className="cf2-field__label">Ordem das aulas</span>
              <select
                className="cf2-input"
                value={payload.lessonOrder}
                onChange={(event) =>
                  props.setLessonOrder(
                    event.target.value as CoursePublicationDraft["lessonOrder"],
                  )
                }
              >
                <option value="free">Livre</option>
                <option value="sequential">Sequencial</option>
              </select>
            </label>
          </div>
        </V2CardContent>
      </V2Card>
    </>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="course-toggle">
      <Checkbox
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <span>{label}</span>
    </label>
  );
}

function LessonEditor({
  lesson,
  moduleId,
  update,
  changeType,
  remove,
  upload,
  progress,
  error,
}: {
  lesson: CourseLessonDraft;
  moduleId: string;
  update: (changes: Partial<CourseLessonDraft>) => void;
  changeType: (type: CourseLessonDraft["lessonType"], external?: boolean) => void;
  remove: () => void;
  upload: (moduleId: string, lesson: CourseLessonDraft, file: File) => void;
  progress: number;
  error: string | null;
}) {
  const reading = readingParts(lesson.body);
  const external = lesson.lessonType === "text" && reading.external;
  const MediaIcon = lesson.lessonType === "audio" ? FileAudio : lesson.lessonType === "text" ? FileText : FileVideo;
  return (
    <V2Card elevation="panel">
      <V2CardHeader>
        <div className="studio-publish-heading">
          <span className="studio-icon">
            <MediaIcon />
          </span>
          <div>
            <h2>Editar aula</h2>
            <p>Escolha o formato desta aula.</p>
          </div>
        </div>
        <V2Button
          variant="quiet"
          size="sm"
          leadingIcon={<Trash2 />}
          onClick={remove}
        >
          Remover
        </V2Button>
      </V2CardHeader>
      <V2CardContent className="studio-publish-fields">
        <div className="course-lesson-types">
          {(["video", "audio", "text"] as const).map((type) => (
            <button
              type="button"
              key={type}
              data-selected={lesson.lessonType === type && !external || undefined}
              onClick={() => {
                if (external && type === "text") update({ body: reading.text });
                if (lesson.lessonType !== type) changeType(type);
              }}
            >
              {type === "video" ? (
                <FileVideo />
              ) : type === "audio" ? (
                <FileAudio />
              ) : (
                <FileText />
              )}
              <span>
                {type === "video"
                  ? "Vídeo"
                  : type === "audio"
                    ? "Áudio"
                    : "Texto"}
              </span>
            </button>
          ))}
          <button type="button" data-selected={external || undefined} onClick={() => {
            if (lesson.lessonType !== "text") changeType("text", true);
            else if (!external) update({ body: "Fonte: \n" + lesson.body });
          }}>
            <ExternalLink />
            <span>Material externo</span>
          </button>
        </div>
        <V2Input
          label="Título da aula"
          value={lesson.title}
          onChange={(event) => update({ title: event.target.value })}
        />
        <V2Textarea
          label="Descrição"
          value={lesson.description}
          onChange={(event) => update({ description: event.target.value })}
        />
        {external && (
          <V2Input
            label="Link da fonte oficial"
            type="url"
            placeholder="https://…"
            value={reading.source}
            onChange={event => update({ body: "Fonte: " + event.target.value + "\n" + reading.text })}
          />
        )}
        {lesson.lessonType === "text" ? (
          <V2Textarea
            label={external ? "Apresentação do material" : "Conteúdo da aula"}
            rows={14}
            value={reading.text}
            onChange={event => update({ body: external ? "Fonte: " + reading.source + "\n" + event.target.value : event.target.value })}
            placeholder={external ? "Explique o que a pessoa vai encontrar na fonte e por que vale a pena estudar." : "Escreva a aula aqui."}
          />
        ) : lesson.mediaAssetId ? (
          <div className="course-media-ready">
            <MediaIcon />
            <span>
              <strong>
                {lesson.uploadState === "ready"
                  ? "Mídia pronta"
                  : lesson.uploadState === "failed"
                    ? "Falha no processamento"
                    : lesson.uploadState === "uploading" || lesson.uploadState === "preparing"
                      ? "Enviando mídia"
                      : lesson.uploadState === "cancelled"
                        ? "Envio cancelado"
                        : "Processando em segundo plano"}
              </strong>
              <small>{formatDuration(lesson.duration)}</small>
            </span>
            <label>
              <span>Substituir</span>
              <input
                type="file"
                accept={lesson.lessonType === "audio" ? "audio/*" : "video/*"}
                onChange={(event) =>
                  event.target.files?.[0] &&
                  upload(moduleId, lesson, event.target.files[0])
                }
              />
            </label>
          </div>
        ) : (
          <label className="studio-upload-dropzone">
            <UploadCloud />
            <strong>
              Escolha {lesson.lessonType === "audio" ? "o áudio" : "o vídeo"}
            </strong>
            <span>Você pode continuar editando o curso durante o envio.</span>
            <input
              type="file"
              accept={lesson.lessonType === "audio" ? "audio/*" : "video/*"}
              onChange={(event) =>
                event.target.files?.[0] &&
                upload(moduleId, lesson, event.target.files[0])
              }
            />
          </label>
        )}
        {progress > 0 && progress < 100 && (
          <div className="studio-upload-progress">
            <span style={{ width: `${progress}%` }} />
          </div>
        )}
        {error && (
          <p className="studio-inline-error">
            <CircleAlert />
            {error}
          </p>
        )}
        <p>A primeira lição do curso fica disponível como amostra gratuita.</p>
      </V2CardContent>
    </V2Card>
  );
}
