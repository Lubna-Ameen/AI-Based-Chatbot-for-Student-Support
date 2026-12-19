import { useLayoutEffect, useRef, useState } from "react";
import "./PredictiveQuestion.css";

// Curated from public Dataset 2 topics and the existing academic advisor questions.
const questions = [
  "How can I improve my GPA?",
  "كيف أرفع معدلي التراكمي؟",
  "كيف أحسب المعدل التراكمي؟",
  "كيف أسجل المقررات؟",
  "ما متطلبات التخرج؟",
  "كيف أراجع GPA الفصل؟",
  "Can I improve my المعدل التراكمي؟",
  "How can I create a weekly study plan?",
  "How do I check my academic standing?",
  "How many credits do I need to graduate?",
  "How do I change my program?",
  "ما شروط تغيير البرنامج؟",
];
const terms = [
  "registration", "cumulative GPA", "semester GPA", "academic probation",
  "graduation requirements", "academic advisor", "credit hours", "study plan",
  "course prerequisites", "add/drop period",
  "التسجيل", "المعدل التراكمي", "المعدل الفصلي", "الإنذار الأكاديمي",
  "متطلبات التخرج", "المرشد الأكاديمي", "الساعات المعتمدة", "الخطة الدراسية",
  "المتطلبات السابقة", "فترة الحذف والإضافة",
];

export function getQuestionCompletion(value, suggestedQuestions = []) {
  const line = value.slice(value.lastIndexOf("\n") + 1);
  const prefix = line.trimStart().toLowerCase();
  if (prefix.length < 2) return "";
  const phrase = [...questions, ...suggestedQuestions].find(
    (entry) => entry.length > prefix.length && entry.toLowerCase().startsWith(prefix)
  );
  if (phrase) return phrase.slice(prefix.length);
  const word = prefix.match(/(?:^|\s)([\p{L}\p{M}]{2,})$/u)?.[1];
  if (!word) return "";
  const term = terms.find((entry) => entry.length > word.length && entry.toLowerCase().startsWith(word));
  return term?.slice(word.length) || "";
}

export default function PredictiveQuestion({ value, onChange, suggestedQuestions, acceptLabel, ...props }) {
  const textarea = useRef(null);
  const mirror = useRef(null);
  const breakPoint = useRef(null);
  const ghost = useRef(null);
  const [atEnd, setAtEnd] = useState(false);
  const [composing, setComposing] = useState(false);
  const [dismissed, setDismissed] = useState(null);
  const [engaged, setEngaged] = useState(false);
  const candidate = engaged && atEnd && !composing && dismissed !== value
    ? getQuestionCompletion(value, suggestedQuestions) : "";
  const suffix = value.length + candidate.length <= props.maxLength ? candidate : "";

  const updateSelection = (element) => {
    setAtEnd(element.selectionStart === element.value.length && element.selectionEnd === element.value.length);
  };
  const syncMirror = () => {
    const overlay = mirror.current;
    if (!overlay || !textarea.current) return;
    const { clientWidth, clientHeight, clientLeft, clientTop, scrollTop, scrollLeft } = textarea.current;
    overlay.style.width = `${clientWidth}px`;
    overlay.style.height = `${clientHeight}px`;
    overlay.style.left = `${clientLeft}px`;
    overlay.style.top = `${clientTop}px`;
    overlay.scrollTop = scrollTop;
    overlay.scrollLeft = scrollLeft;
  };
  useLayoutEffect(() => {
    if (!suffix) return;
    const alignMirror = () => {
      if (!mirror.current || !ghost.current || !breakPoint.current) return;
      syncMirror();
      const prefix = mirror.current.firstChild;
      const range = document.createRange();
      if (prefix?.nodeType !== 3 || typeof range.getBoundingClientRect !== "function") return;
      range.setStart(prefix, prefix.length - 1);
      range.setEnd(prefix, prefix.length);

      // Keep the typed fragment on its current line if adding the tail would wrap the whole word.
      mirror.current.scrollTop = 0;
      breakPoint.current.style.display = "none";
      ghost.current.style.display = "none";
      const typedLine = range.getBoundingClientRect().top;
      ghost.current.style.display = "";
      if (range.getBoundingClientRect().top !== typedLine) breakPoint.current.style.display = "";
      syncMirror();
    };
    alignMirror();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(alignMirror);
    observer.observe(textarea.current);
    return () => observer.disconnect();
  }, [value, suffix]);

  const accept = () => {
    if (!suffix || !atEnd) return;
    setDismissed(value + suffix);
    onChange(value + suffix);
    textarea.current.focus();
  };

  return (
    <div className="predictive-question" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setEngaged(false);
    }}>
      <div className="predictive-question-field">
        <textarea {...props} ref={textarea} value={value} dir="auto"
          onFocus={(event) => { setEngaged(true); updateSelection(event.currentTarget); }}
          onSelect={(event) => updateSelection(event.currentTarget)}
          onPointerUp={(event) => updateSelection(event.currentTarget)}
          onKeyUp={(event) => updateSelection(event.currentTarget)}
          onScroll={syncMirror}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(event) => { setComposing(false); updateSelection(event.currentTarget); }}
          onChange={(event) => {
            setDismissed(null);
            updateSelection(event.currentTarget);
            onChange(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (!suffix || event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              setDismissed(value);
            }
            if (event.key === "Tab" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey &&
              event.currentTarget.selectionStart === value.length && event.currentTarget.selectionEnd === value.length) {
              event.preventDefault();
              accept();
            }
          }} />
        {suffix && (
          <>
            <div className="predictive-question-mirror" ref={mirror} aria-hidden="true" dir="auto">
              {value}<wbr ref={breakPoint} /><span ref={ghost}>{suffix}</span>
            </div>
            <kbd className="predictive-question-hint" aria-hidden="true" dir="ltr">Tab ↹</kbd>
            <button type="button" className="predictive-question-accept" aria-label={acceptLabel}
              onPointerDown={(event) => event.preventDefault()} onClick={accept}>
              <span aria-hidden="true">✓</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
