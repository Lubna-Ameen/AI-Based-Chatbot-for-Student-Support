import axios from "axios";
import { useRef, useState } from "react";
import { FaArrowLeft, FaBookOpen, FaChartLine, FaCheckCircle, FaChevronDown, FaChevronRight, FaFilePdf, FaGraduationCap, FaUpload, FaUserGraduate } from "react-icons/fa";
import { HiSparkles } from "react-icons/hi";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "./Navbar";
import PredictiveQuestion from "./PredictiveQuestion";
import { usePortalLanguage } from "../language/LanguageContext";
import "./Style.css";

const API_BASE = process.env.REACT_APP_API_BASE_URL || "http://localhost:3002";
const MAX_PDF_SIZE = 10 * 1024 * 1024;
const suggestedQuestions = [
  ["How is my cumulative GPA calculated?", "كيف يُحسب المعدل التراكمي؟", FaChartLine],
  ["How do I add or drop a course?", "كيف أضيف أو أحذف مقررًا؟", FaBookOpen],
  ["What are the graduation requirements?", "ما شروط التخرج؟", FaGraduationCap],
  ["How do I contact an academic advisor?", "كيف أتواصل مع مرشد أكاديمي؟", FaUserGraduate],
];
const predictiveQuestions = suggestedQuestions.flatMap(([english, arabic]) => [english, arabic]);

function detectLanguage(question) {
  const prose = question.replace(/\b(?:(?:semester|term|level|overall|cumulative)\s+)?[a-z]?gpa\b|\b[a-z]{2,}[- ]?\d{3,}\b/gi, "");
  const letters = prose.match(/\p{L}/gu) || [];
  const arabicLetters = letters.filter(letter => /\p{Script=Arabic}/u.test(letter)).length;
  return arabicLetters > 0 && arabicLetters * 2 >= letters.length ? "ar" : "en";
}

const inferSupportCategory = (question = "") => {
  const normalizedQuestion = String(question).toLowerCase();

  if (/(gpa|cgpa|semester.*gpa|grade|grades)/i.test(normalizedQuestion)) {
    return "GPA / Academic Performance";
  }
  if (/(register|registration|add.*course|drop.*course|schedule)/i.test(normalizedQuestion)) {
    return "Course Registration";
  }
  if (/(prerequisite|prereq|requirement)/i.test(normalizedQuestion)) {
    return "Course Prerequisites";
  }
  if (/(graduat|progress|next academic level|academic standing|eligible)/i.test(normalizedQuestion)) {
    return "Academic Progress / Graduation";
  }
  if (/(attendance|absence|missed class|missed lecture)/i.test(normalizedQuestion)) {
    return "Attendance / Absence";
  }
  return "Other Academic Issues";
};

const buildSupportTransfer = (question, answer) => {
  const trimmedQuestion = String(question || "").trim();
  const trimmedAnswer = String(answer || "").trim();
  const summary = trimmedAnswer.length > 220 ? `${trimmedAnswer.slice(0, 220).trim()}...` : trimmedAnswer;

  return {
    subject: trimmedQuestion ? (trimmedQuestion.length > 90 ? `${trimmedQuestion.slice(0, 87).trim()}...` : trimmedQuestion) : "Academic support request",
    category: inferSupportCategory(trimmedQuestion),
    priority: "Medium",
    preferredContact: "Email",
    description: [
      trimmedQuestion,
      summary ? `AI response: ${summary}` : "",
      "Reason for escalation: The student still needs academic assistance.",
    ].filter(Boolean).join("\n\n"),
    aiResponse: summary,
    reasonForEscalation: "The student still needs academic assistance.",
  };
};

const Chatbot = () => {
  const navigate = useNavigate();
  const { hash, state } = useLocation();
  const { language: portalLanguage, t } = usePortalLanguage();
  const inputRef = useRef(null);
  const [pdfs, setPdfs] = useState({});
  const [pdfType, setPdfType] = useState("general");
  const pdfLabels = {
    general: t("Other PDF", "ملف PDF آخر"),
    outline: t("Course Outline", "خطة المقرر"),
    assignment: t("Assignment Brief", "وصف التكليف"),
    quiz: t("Quiz or assessment", "اختبار أو تقييم"),
  };
  const [question, setQuestion] = useState(() => state?.studyCoaching
    ? t("Help me make a study plan", "ساعدني في وضع خطة مذاكرة") : "");
  const [language, setLanguage] = useState("auto");
  const [chatHistory, setChatHistory] = useState([]);
  const [message, setMessage] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedPdfs, setUploadedPdfs] = useState({});
  const conversationId = useRef(null);
  const currentLanguage = language === "auto"
    ? (question.trim() ? detectLanguage(question) : chatHistory.at(-1)?.language || portalLanguage)
    : language;
  const direction = value => value === "ar" ? "rtl" : "ltr";

  const acceptFile = (file) => {
    if (!file || isLoading) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setFeedbackMessage(t("Only PDF files are supported.", "يُسمح بملفات PDF فقط.")); return;
    }
    if (file.size > MAX_PDF_SIZE) {
      setFeedbackMessage(t("PDF files must be 10 MB or smaller.", "يجب ألا يتجاوز حجم الملف 10 ميغابايت.")); return;
    }
    if (!pdfs[pdfType] && Object.keys(pdfs).length >= 2) {
      setFeedbackMessage(t("Two PDFs are already attached. Clear the attachments before adding another.", "أُرفق ملفان بالفعل. امسح المرفقات قبل إضافة ملف آخر.")); return;
    }
    setPdfs(current => ({ ...current, [pdfType]: file })); setFeedbackMessage("");
  };

  const submitQuestion = async (event) => {
    event.preventDefault();
    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) { setFeedbackMessage(t("Enter your question before submitting.", "أدخل سؤالك قبل الإرسال.")); return; }

    const storedStudent = (() => {
      try { return JSON.parse(localStorage.getItem("studentUser") || "null"); }
      catch { return null; }
    })();

    if (!storedStudent?.email) {
      setMessage(t("Please log in to ask the chatbot about your academic record.", "سجّل الدخول لطرح سؤال عن سجلك الأكاديمي."));
      navigate("/login");
      return;
    }

    setIsLoading(true);
    setMessage("");
    setFeedbackMessage("");

    try {
      const uploads = {};
      const uploadPdf = async (type, pdf) => {
        const endpoint = `${API_BASE}/student/chatbot/document${type === "general" ? "" : `?type=${type}`}`;
        const upload = await axios.post(endpoint, pdf, {
          withCredentials: true, headers: { "Content-Type": "application/pdf" },
        });
        const entry = { pdf, id: upload.data.attachmentId };
        uploads[type] = entry;
        setUploadedPdfs(current => ({ ...current, [type]: entry }));
        if (!upload.data.extractable) setFeedbackMessage(currentLanguage === "ar" ? "تعذر استخراج نص قابل للقراءة من الملف." : upload.data.message);
      };
      for (const [type, pdf] of Object.entries(pdfs)) {
        if (pdf === uploadedPdfs[type]?.pdf) uploads[type] = uploadedPdfs[type];
        else await uploadPdf(type, pdf);
      }
      const sendQuestion = () => {
        const attachmentIds = Object.values(uploads).map(entry => entry.id).filter(Boolean);
        return axios.post(`${API_BASE}/student/chatbot`, {
          question: trimmedQuestion,
          language,
          ...(conversationId.current ? { conversationId: conversationId.current } : {}),
          ...(attachmentIds.length ? { attachmentIds } : {}),
        }, { withCredentials: true });
      };
      let response;
      try {
        response = await sendQuestion();
      } catch (error) {
        const missing = error.response?.data;
        if (missing?.code !== "chat_documents_missing") throw error;
        const recovery = Object.entries(uploads).filter(([, entry]) => missing.missingAttachmentIds?.includes(entry.id));
        if (!recovery.length) throw error;
        for (const [type, { pdf }] of recovery) await uploadPdf(type, pdf);
        response = await sendQuestion();
      }
      conversationId.current = response.data?.conversationId || null;

      const rawAnswer = response.data?.answer || response.data?.message || t("No response was returned by the chatbot.", "لم يرد المساعد على السؤال.");
      const outdatedBackend = /no ai provider.*configured/i.test(rawAnswer);
      const answer = outdatedBackend
        ? t("The academic advisor is temporarily unavailable. Try again or use Need Academic Support.", "خدمة الإرشاد الأكاديمي غير متاحة مؤقتًا. حاول مرة أخرى أو تواصل مع الدعم الأكاديمي.")
        : rawAnswer;
      setChatHistory((current) => [...current, { question: trimmedQuestion, answer, ollamaAssisted: response.data.ollamaAssisted === true, language: response.data.language || currentLanguage, needsSupport: outdatedBackend || response.data.needsSupport }]);
      setMessage(answer);
      setQuestion("");
    } catch (error) {
      if (error.response?.data?.code === "chat_documents_missing") {
        const { message: clarification, language: responseLanguage } = error.response.data;
        setUploadedPdfs({});
        setChatHistory(current => [...current, { question: trimmedQuestion, answer: clarification, language: responseLanguage }]);
        setMessage(clarification);
        setQuestion("");
        return;
      }
      const errorMessage = currentLanguage === "ar"
        ? (error.response?.data?.language === "ar" ? error.response.data.message : t("Unable to process your question right now.", "تعذرت معالجة سؤالك الآن. حاول مرة أخرى."))
        : error.response?.data?.message || "Unable to process your question right now.";
      setChatHistory((current) => [...current, { question: trimmedQuestion, answer: errorMessage, language: currentLanguage }]);
      setMessage(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const clearConversation = async () => {
    try {
      await axios.delete(`${API_BASE}/student/chatbot/context`, { withCredentials: true });
      conversationId.current = null;
      setChatHistory([]); setMessage(""); setFeedbackMessage(""); setPdfs({}); setUploadedPdfs({});
      setQuestion("");
      if (inputRef.current) inputRef.current.value = "";
    } catch { setFeedbackMessage(t("Unable to clear the conversation. Please try again.", "تعذر مسح المحادثة. حاول مرة أخرى.")); }
  };

  const removeDocument = async () => {
    try {
      await axios.delete(`${API_BASE}/student/chatbot/document`, { withCredentials: true });
      setPdfs({}); setUploadedPdfs({});
      if (inputRef.current) inputRef.current.value = "";
    } catch { setFeedbackMessage(t("Unable to remove the document. Please try again.", "تعذر إزالة الملف. حاول مرة أخرى.")); }
  };

  const handleSolved = () => {
    setFeedbackMessage(t("Thanks for letting us know. The conversation remains available in the chat.", "شكرًا لإبلاغنا. يمكنك الرجوع إلى المحادثة هنا."));
  };

  const handleNeedAcademicSupport = () => {
    if (!chatHistory.length) return;
    const latestEntry = chatHistory[chatHistory.length - 1];
    const transferPayload = buildSupportTransfer(latestEntry.question, latestEntry.answer);
    navigate("/student/dashboard#academic-support", { state: { supportTransfer: transferPayload } });
  };

  return (
    <main className="search-page" lang={portalLanguage} dir={direction(portalLanguage)}>
      <Navbar variant="dashboard" />
      <section className="search-dashboard-shell feature-page-shell">
        <button type="button" className="feature-back" onClick={() => navigate("/student/dashboard")}><FaArrowLeft /> {t("Dashboard", "لوحة الطالب")}</button>
        <h1>{t("Ask the Student Support Chatbot", "اسأل مساعد الدعم الطلابي")}</h1>
        <label htmlFor="chatbot-language">{t("Response language", "لغة الإجابة")}</label>
        <select id="chatbot-language" value={language} onChange={(event) => setLanguage(event.target.value)}>
          <option value="auto">{t("Automatic", "تلقائي")}</option>
          <option value="en" lang="en">English</option>
          <option value="ar" lang="ar">العربية</option>
        </select>
        <p>{t("Ask academic questions in English or Arabic. Conversation context and PDF text expire after 30 minutes of inactivity or when the server restarts.", "اطرح أسئلتك الأكاديمية بالعربية أو الإنجليزية. ينتهي سياق المحادثة ونص الملف بعد 30 دقيقة من عدم النشاط أو عند إعادة تشغيل الخادم.")}</p>
        <button type="button" className="portal-action-button" disabled={isLoading} onClick={clearConversation}>{t("New conversation / Clear document", "محادثة جديدة / مسح الملف")}</button>
        <details id="suggested-questions" className="chatbot-suggestions" open={hash === "#suggested-questions" || undefined}>
          <summary>
            <HiSparkles aria-hidden="true" />
            <span>{t("Suggested Questions", "أسئلة مقترحة")}</span>
            <FaChevronDown className="chatbot-suggestion-disclosure" aria-hidden="true" />
          </summary>
          <ul>
            {suggestedQuestions.map(([english, arabic, Icon]) => (
              <li key={english}>
                <button type="button" className="chatbot-suggestion-row" disabled={isLoading} onClick={() => {
                  setQuestion(t(english, arabic));
                  document.getElementById("student-question")?.focus();
                }}>
                  <Icon aria-hidden="true" />
                  <span>{t(english, arabic)}</span>
                  <FaChevronRight className="chatbot-suggestion-chevron" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </details>
        <form className="chatbot-form" onSubmit={submitQuestion}>
          <h2>{t("AI Course & Assignment Assistant", "مساعد المقرر والتكليفات بالذكاء الاصطناعي")}</h2>
          <label htmlFor="chatbot-pdf-type">{t("PDF type", "نوع ملف PDF")}</label>
          <select id="chatbot-pdf-type" disabled={isLoading} value={pdfType} onChange={event => setPdfType(event.target.value)}>
            {Object.entries(pdfLabels).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
          </select>
          <p>{t("To use both documents, select each type and attach its PDF separately.", "لاستخدام الوثيقتين، اختر نوع كل ملف وأرفقه على حدة.")}</p>
          <div className="pdf-drop-zone" role="button" tabIndex="0" onClick={() => inputRef.current?.click()} onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); acceptFile(e.dataTransfer.files[0]); }}>
            <FaUpload /><strong>{t("Drag and drop a PDF here", "اسحب ملف PDF وأفلته هنا")}</strong><span>{t("or click to select (maximum 10 MB)", "أو انقر للاختيار (10 ميغابايت كحد أقصى)")}</span>
            <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => acceptFile(e.target.files[0])} />
          </div>
          {Object.keys(pdfs).length > 0 && (
            <div className="selected-pdf">
              {Object.entries(pdfs).map(([type, file]) => <p key={type}><FaFilePdf /> {pdfLabels[type]}: <bdi>{file.name}</bdi></p>)}
              <button type="button" className="portal-action-button" disabled={isLoading} onClick={removeDocument}>{t("Remove PDF", "إزالة الملف")}</button>
            </div>
          )}
          <label htmlFor="student-question">{t("Your question", "سؤالك")}</label>
          <PredictiveQuestion id="student-question" lang={currentLanguage} maxLength={4000}
            value={question} onChange={setQuestion} suggestedQuestions={predictiveQuestions}
            acceptLabel={t("Accept completion", "قبول الإكمال")}
            placeholder={t("What would you like help with?", "كيف يمكنني مساعدتك؟")} rows="5" />
          <button type="submit" className="portal-action-button is-primary" disabled={isLoading}>{isLoading ? t("Processing...", "جارٍ المعالجة…") : t("Submit question", "إرسال السؤال")}</button>
        </form>

        {chatHistory.length > 0 && (
          <div className="chatbot-thread" aria-live="polite">
            {chatHistory.map((entry, index) => (
              <div className="chatbot-message-pair" key={`${entry.question}-${index}`}>
                <div className="chatbot-question-bubble">
                  <span className="chatbot-label">{t("You", "أنت")}</span>
                  <p dir="auto">{entry.question}</p>
                </div>
                <div className="chatbot-answer-bubble">
                  <span className="chatbot-label">{t("Local Academic Advisor", "المساعد الأكاديمي")}{entry.ollamaAssisted && " · Ollama"}</span>
                  <p lang={entry.language} dir={direction(entry.language)} style={{ whiteSpace: "pre-wrap" }}>{entry.answer}</p>
                  {entry.needsSupport && <small>{t("More information or advisor confirmation is needed. You can use Academic Support below.", "تحتاج إلى معلومات إضافية أو تأكيد من مرشدك. يمكنك التواصل مع الدعم الأكاديمي أدناه.")}</small>}
                </div>
              </div>
            ))}
          </div>
        )}

        {message && (
          <div className="chatbot-response-actions">
            <button type="button" className="portal-action-button" onClick={handleSolved}>
              <FaCheckCircle /> {t("This Solved My Issue", "تم حل المشكلة")}
            </button>
            <button type="button" className="portal-action-button is-primary" onClick={handleNeedAcademicSupport}>
              {t("Need Academic Support", "أحتاج إلى دعم أكاديمي")}
            </button>
          </div>
        )}

        {feedbackMessage && <p className="message-box" role="status" aria-live="polite">{feedbackMessage}</p>}
      </section>
    </main>
  );
};
export default Chatbot;
