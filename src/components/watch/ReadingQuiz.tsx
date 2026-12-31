import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, RotateCcw, Trophy, Zap } from "lucide-react";
import type { CourseQuestionDraft } from "@/lib/studio/course";

export type ReadingQuizData = { id: string; title: string; questions: CourseQuestionDraft[] };

function isChoice(question: CourseQuestionDraft) {
  return question.type === "multiple" || question.type === "true-false";
}

function matches(question: CourseQuestionDraft, answer: string) {
  if (isChoice(question)) return Number(answer) === Number(question.correctAnswer);
  return answer.trim().toLowerCase() === String(question.correctAnswer).trim().toLowerCase();
}

export function ReadingQuiz({ quiz }: { quiz: ReadingQuizData }) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState<number[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const total = quiz.questions.length;
  const question = quiz.questions[index];
  const answer = answers[index] ?? "";
  const checked = reviewed.includes(index);
  const essay = question?.type === "essay";
  const correct = question && !essay && matches(question, answer);
  const completed = index === total;
  const scored = quiz.questions.filter(q => q.type !== "essay").length;
  const score = completed ? quiz.questions.filter((q, i) => q.type !== "essay" && matches(q, answers[i] ?? "")).length : 0;

  function goTo(next: number) {
    setIndex(next);
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  }

  function change(value: string) {
    const updated = [...answers];
    updated[index] = value;
    setAnswers(updated);
    setReviewed(reviewed.filter(i => i !== index));
  }

  if (!total) return null;
  return (
    <details className="reading-quiz" onToggle={event => { if (event.currentTarget.open) setStarted(true); }}>
      <summary>
        <span className="quiz-icon"><Zap size={23} fill="currentColor" /></span>
        <span className="quiz-intro">
          <small>{total} {total === 1 ? "questão" : "questões"}</small>
          <strong>{quiz.title}</strong>
        </span>
        <span className="quiz-toggle"><span>{started ? "Retomar" : "Começar"}</span><ChevronDown size={18} /></span>
      </summary>
      <div className="quiz-stage">
        <div className="quiz-progress" aria-hidden="true">
          {quiz.questions.map((item, i) => <span key={item.id ?? i} data-active={i <= index} />)}
        </div>
        <h2 ref={heading} tabIndex={-1}>
          <small>{completed ? "Resultado" : `Questão ${index + 1} de ${total}`}</small>
          {completed ? "Quiz concluído" : question.question}
        </h2>
        {completed ? (
          <div className="quiz-result">
            <Trophy size={30} />
            <p>{scored ? `Você acertou ${score} de ${scored} questões objetivas.` : "Você respondeu a todas as perguntas."}</p>
            <button type="button" onClick={() => { setAnswers([]); setReviewed([]); goTo(0); }}>
              <RotateCcw size={17} /> Refazer quiz
            </button>
          </div>
        ) : (
          <>
            {isChoice(question) ? (
              <div className="quiz-options" role="radiogroup" aria-label={question.question}>
                {question.options.map((option, i) => (
                  <label key={i} data-selected={answer === String(i)} data-correct={checked && correct && answer === String(i)}>
                    <input type="radio" name={quiz.id} checked={answer === String(i)} onChange={() => change(String(i))} />
                    <span className="quiz-letter">{String.fromCharCode(65 + i)}</span>
                    <span>{option}</span>
                    {answer === String(i) && <Check size={19} />}
                  </label>
                ))}
              </div>
            ) : (
              <textarea aria-label="Sua resposta" placeholder="Escreva sua resposta" rows={3}
                value={answer} onChange={event => change(event.target.value)} />
            )}
            {checked && (
              <div className="quiz-feedback" role="status" data-success={Boolean(correct || essay)}>
                <strong>{essay ? "Resposta registrada nesta página" : correct ? "Resposta correta" : "Resposta incorreta. Você pode tentar novamente ou avançar."}</strong>
                {(correct || essay) && question.explanation && <p>{question.explanation}</p>}
              </div>
            )}
            <div className="quiz-actions">
              {index > 0 && <button type="button" className="quiz-back" onClick={() => goTo(index - 1)}>
                <ArrowLeft size={17} /> Anterior
              </button>}
              {checked ? (
                <button type="button" onClick={() => goTo(index + 1)}>
                  {index + 1 === total ? "Ver resultado" : "Próxima questão"} <ArrowRight size={17} />
                </button>
              ) : (
                <button type="button" disabled={!answer.trim()} onClick={() => setReviewed([...reviewed, index])}>
                  {essay ? "Refletir sobre a resposta" : "Conferir resposta"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </details>
  );
}
