import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, Globe2, MessageCircleQuestion } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { readingParts, sourceUrl } from "@/lib/studio/reading";
import type { CourseQuestionDraft } from "@/lib/studio/course";
import "./reading-lesson.css";

type ReadingProps = {
  lesson: { title: string; description?: string; body?: string; module_id: string };
  cover?: string | null;
  courseTitle: string;
  canReadModule: boolean;
};

function Question({ question }: { question: CourseQuestionDraft }) {
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState(false);
  const choices = question.type === "multiple" || question.type === "true-false";
  const correct = choices ? Number(answer) === Number(question.correctAnswer)
    : answer.trim().toLowerCase() === String(question.correctAnswer).trim().toLowerCase();
  return (
    <fieldset className="reading-question">
      <legend>{question.question}</legend>
      {choices ? question.options.map((option, index) => (
        <label key={index}>
          <input type="radio" name={question.id} checked={answer === String(index)}
            onChange={() => { setAnswer(String(index)); setChecked(false); }} />
          {option}
        </label>
      )) : (
        <textarea aria-label="Sua resposta" rows={3} value={answer}
          onChange={event => { setAnswer(event.target.value); setChecked(false); }} />
      )}
      <button type="button" disabled={!answer.trim()} onClick={() => setChecked(true)}>
        {question.type === "essay" ? "Refletir sobre a resposta" : "Conferir resposta"}
      </button>
      {checked && <p role="status">
        {question.type === "essay" ? "Resposta registrada nesta página." : correct ? "Resposta correta." : "Tente novamente."}
        {(correct || question.type === "essay") && question.explanation && " " + question.explanation}
      </p>}
    </fieldset>
  );
}

function ModuleQuestions({ moduleId }: { moduleId: string }) {
  const [quizzes, setQuizzes] = useState<{ id: string; title: string; questions: CourseQuestionDraft[] }[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.from("course_quizzes").select("id,title,questions")
      .eq("module_id", moduleId).order("order_index").then(({ data, error }) => {
        if (!active) return;
        setFailed(Boolean(error));
        setQuizzes((data ?? []).map(quiz => ({
          ...quiz, questions: Array.isArray(quiz.questions) ? quiz.questions as unknown as CourseQuestionDraft[] : [],
        })));
      });
    return () => { active = false; };
  }, [moduleId]);
  if (failed) return <p role="alert">Não foi possível carregar as perguntas deste módulo.</p>;
  return quizzes.map(quiz => (
    <details key={quiz.id} className="reading-quiz">
      <summary><MessageCircleQuestion size={19} /> {quiz.title} · {quiz.questions.length} questões</summary>
      {quiz.questions.map(question => <Question key={question.id} question={question} />)}
    </details>
  ));
}

export function ReadingLesson({ lesson, cover, courseTitle, canReadModule }: ReadingProps) {
  const { text, source } = readingParts(lesson.body ?? "");
  const url = sourceUrl(source);
  return (
    <article className="reading-lesson">
      <header>
        {cover && <img src={cover} alt="" />}
        <div>
          <span className="reading-kind">
            {url ? <Globe2 size={17} /> : <BookOpen size={17} />}
            {url ? "Material externo" : "Aula em texto"}
          </span>
          <h1>{lesson.title}</h1>
          {url && <a href={url.href} target="_blank" rel="noopener noreferrer">
            Abrir fonte oficial <ArrowUpRight size={20} />
          </a>}
          {url && <small>{url.hostname} · Abre em outra aba</small>}
        </div>
      </header>
      <section>
        {lesson.description && <p className="reading-summary">{lesson.description}</p>}
        <p className="reading-body">{text}</p>
        {canReadModule && <ModuleQuestions key={lesson.module_id} moduleId={lesson.module_id} />}
      </section>
      <footer>{courseTitle}</footer>
    </article>
  );
}
