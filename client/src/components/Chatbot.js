import axios from "axios";
import { useRef, useState } from "react";
import { FaArrowLeft, FaBookOpen, FaChartLine, FaCheckCircle, FaChevronDown, FaChevronRight, FaFilePdf, FaGraduationCap, FaUpload, FaUserGraduate } from "react-icons/fa";
import { HiSparkles } from "react-icons/hi";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "./Navbar";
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
  const { hash } = useLocation();
  const { language: portalLanguage, t } = usePortalLanguage();
  const inputRef = useRef(null);
  const [pdf, setPdf] = useState(null);
  const [question, setQuestion] = useState("");
  const [language, setLanguage] = useState("auto");
  const [chatHistory, setChatHistory] = useState([]);
  const [message, setMessage] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedPdf, setUploadedPdf] = useState(null);
  const currentLanguage = language === "auto"
    ? (question.trim() ? detectLanguage(question) : chatHistory.at(-1)?.language || portalLanguage)
    : language;
  const direction = value => value === "ar" ? "rtl" : "ltr";

  const acceptFile = (file) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setFeedbackMessage(t("Only PDF files are supported.", "يُسمح بملفات PDF فقط.")); return;
    }
    if (file.size > MAX_PDF_SIZE) {
      setFeedbackMessage(t("PDF files must be 10 MB or smaller.", "يجب ألا يتجاوز حجم الملف 10 ميغابايت.")); return;
    }
    setPdf(file); setFeedbackMessage("");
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
      if (pdf && pdf !== uploadedPdf) {
        const upload = await axios.post(`${API_BASE}/student/chatbot/document`, pdf, {
          withCredentials: true, headers: { "Content-Type": "application/pdf" },
        });
        setUploadedPdf(pdf);
        if (!upload.data.extractable) setFeedbackMessage(currentLanguage === "ar" ? "تعذر استخراج نص قابل للقراءة من الملف." : upload.data.message);
      }
      const response = await axios.post(`${API_BASE}/student/chatbot`, {
        question: trimmedQuestion,
        language,
      }, {
        withCredentials: true,
      });

      const rawAnswer = response.data?.answer || response.data?.message || t("No response was returned by the chatbot.", "لم يرد المساعد على السؤال.");
      const outdatedBackend = /no ai provider.*configured/i.test(rawAnswer);
      const answer = outdatedBackend
        ? t("The academic advisor API is running an outdated backend. Restart the project's backend to load the local advisor. You can use Need Academic Support for this issue.", "تعمل خدمة الإرشاد بإصدار قديم. أعد تشغيل الخادم أو تواصل مع الدعم الأكاديمي.")
        : rawAnswer;
      setChatHistory((current) => [...current, { question: trimmedQuestion, answer, language: response.data.language || currentLanguage, needsSupport: outdatedBackend || response.data.needsSupport }]);
      setMessage(answer);
      setQuestion("");
    } catch (error) {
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
      setChatHistory([]); setMessage(""); setFeedbackMessage(""); setPdf(null); setUploadedPdf(null);
      setQuestion("");
      if (inputRef.current) inputRef.current.value = "";
    } catch { setFeedbackMessage(t("Unable to clear the conversation. Please try again.", "تعذر مسح المحادثة. حاول مرة أخرى.")); }
  };

  const removeDocument = async () => {
    try {
      await axios.delete(`${API_BASE}/student/chatbot/document`, { withCredentials: true });
      setPdf(null); setUploadedPdf(null);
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
        <button type="button" className="chatbot-action-button" disabled={isLoading} onClick={clearConversation}>{t("New conversation / Clear document", "محادثة جديدة / مسح الملف")}</button>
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
          <div className="pdf-drop-zone" role="button" tabIndex="0" onClick={() => inputRef.current?.click()} onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); acceptFile(e.dataTransfer.files[0]); }}>
            <FaUpload /><strong>{t("Drag and drop a PDF here", "اسحب ملف PDF وأفلته هنا")}</strong><span>{t("or click to select (maximum 10 MB)", "أو انقر للاختيار (10 ميغابايت كحد أقصى)")}</span>
            <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => acceptFile(e.target.files[0])} />
          </div>
          {pdf && <p className="selected-pdf"><FaFilePdf /> {pdf.name} ({(pdf.size / 1024 / 1024).toFixed(2)} MB) <button type="button" disabled={isLoading} onClick={removeDocument}>{t("Remove PDF", "إزالة الملف")}</button></p>}
          <label htmlFor="student-question">{t("Your question", "سؤالك")}</label>
          <textarea id="student-question" lang={currentLanguage} dir="auto" maxLength={4000} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder={t("What would you like help with?", "كيف يمكنني مساعدتك؟")} rows="5" />
          <button type="submit" className="register-btn" disabled={isLoading}>{isLoading ? t("Processing...", "جارٍ المعالجة…") : t("Submit question", "إرسال السؤال")}</button>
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
                  <span className="chatbot-label">{t("Local Academic Advisor", "المساعد الأكاديمي")}</span>
                  <p lang={entry.language} dir={direction(entry.language)} style={{ whiteSpace: "pre-wrap" }}>{entry.answer}</p>
                  {entry.needsSupport && <small>{t("More information or advisor confirmation is needed. You can use Academic Support below.", "تحتاج إلى معلومات إضافية أو تأكيد من مرشدك. يمكنك التواصل مع الدعم الأكاديمي أدناه.")}</small>}
                </div>
              </div>
            ))}
          </div>
        )}

        {message && (
          <div className="chatbot-response-actions">
            <button type="button" className="chatbot-action-button success" onClick={handleSolved}>
              <FaCheckCircle /> {t("This Solved My Issue", "تم حل المشكلة")}
            </button>
            <button type="button" className="chatbot-action-button primary" onClick={handleNeedAcademicSupport}>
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
