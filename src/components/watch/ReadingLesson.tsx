import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, Globe2, Quote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { readingParts, sourceUrl } from "@/lib/studio/reading";
import { ReadingQuiz, type ReadingQuizData } from "./ReadingQuiz";
import "./reading-lesson.css";

type ReadingProps = {
  lesson: { title: string; description?: string; body?: string; module_id: string };
  cover?: string | null;
  titleArt?: string | null;
  hero?: string | null;
  position?: number;
  canReadModule: boolean;
};

function ModuleQuestions({ moduleId }: { moduleId: string }) {
  const [quizzes, setQuizzes] = useState<ReadingQuizData[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.from("course_quizzes").select("id,title,questions")
      .eq("module_id", moduleId).order("order_index").then(({ data, error }) => {
        if (!active) return;
        setFailed(Boolean(error));
        setQuizzes((data ?? []).map(quiz => ({
          ...quiz, questions: Array.isArray(quiz.questions) ? quiz.questions as unknown as ReadingQuizData["questions"] : [],
        })));
      });
    return () => { active = false; };
  }, [moduleId]);
  if (failed) return <p role="alert">Não foi possível carregar as perguntas deste módulo.</p>;
  return quizzes.map(quiz => <ReadingQuiz key={quiz.id} quiz={quiz} />);
}

function ReadingCopy({ description, text }: { description?: string; text: string }) {
  const [intro, recommendation] = (description || "").split(/(?=Por que a Classfy selecionou:)/i);
  const paragraphs = intro.split(/\n+|(?<=\.)\s+(?=Curso gratuito|Login gratuito)/i);
  return (
    <section className="reading-copy">
      {paragraphs.filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      {recommendation && (
        <aside>
          <h2><Quote size={20} /> Por que a Classfy selecionou</h2>
          <p>{recommendation.replace(/^Por que a Classfy selecionou:\s*/i, "")}</p>
        </aside>
      )}
      {text && text !== description && <p className="reading-body">{text}</p>}
    </section>
  );
}

export function ReadingLesson({ lesson, cover, hero, titleArt, position = 70, canReadModule }: ReadingProps) {
  const { text, source } = readingParts(lesson.body ?? "");
  const url = sourceUrl(source);
  const [failedHero, setFailedHero] = useState(false);
  const [failedTitle, setFailedTitle] = useState(false);
  const showHero = hero && !failedHero;
  const banner = showHero || (url && cover);
  const external = Boolean(banner && url);
  const hasArtwork = Boolean(titleArt && !failedTitle);
  const sourceLink = url && <>
    <a href={url.href} target="_blank" rel="noopener noreferrer">
      Abrir fonte oficial <ArrowUpRight size={20} />
    </a>
    <small>Fonte: {url.hostname}</small>
  </>;
  return (
    <div className="reading-content">
      <article className="reading-lesson">
        <header className={banner ? "reading-hero" : undefined}
          data-external={external} data-artwork={external && hasArtwork}>
          {showHero ? (
            <img src={hero} alt="" style={{ objectPosition: `${position}% 25%` }}
              onError={() => setFailedHero(true)} />
          ) : cover && <img src={cover} alt="" className={banner ? "reading-card-art" : undefined} />}
          <div>
            {!external && <span className="reading-kind">
              {url ? <Globe2 size={17} /> : <BookOpen size={17} />}
              {url ? "Material externo" : "Aula em texto"}
            </span>}
            <h1>{titleArt && !failedTitle
              ? <img className="reading-title-art" src={titleArt} alt={lesson.title} onError={() => setFailedTitle(true)} />
              : lesson.title}</h1>
            {!external && sourceLink}
          </div>
          {external && <div className="reading-source">
            <div>{sourceLink}</div>
            <span className="reading-kind">
              <Globe2 size={17} /> Material externo
            </span>
          </div>}
        </header>
        <ReadingCopy description={lesson.description} text={text} />
      </article>
      {canReadModule && <ModuleQuestions key={lesson.module_id} moduleId={lesson.module_id} />}
    </div>
  );
}
