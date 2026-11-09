import { FaArrowLeft, FaCheckCircle, FaCommentDots, FaUserGraduate } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import Navbar from "./Navbar";
import "./Style.css";

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="home-page">
      <button
        type="button"
        className="home-back-button"
        onClick={() => navigate(-1)}
        aria-label="Go back"
      >
        <FaArrowLeft />
      </button>

      <Navbar />

      <main className="home-landing">
        <section className="home-hero-content">
          <span className="home-kicker">AI-powered academic support</span>
          <h1>Ask, Learn, and Succeed with AI</h1>
          <p>
            Get instant academic guidance, personalized study support, and
            trusted answers that help students move forward with confidence.
          </p>
          <button
            type="button"
            className="home-primary-cta"
            onClick={() => navigate("/login")}
          >
            Get Started
          </button>
        </section>

        <section className="home-chat-preview" aria-label="Academic chatbot preview">
          <div className="home-chat-preview-header">
            <span className="home-chat-preview-icon"><FaCommentDots aria-hidden="true" /></span>
            <div>
              <strong>Academic Advisor</strong>
              <span>Student support chatbot</span>
            </div>
            <span className="home-chat-status" aria-label="Available" />
          </div>
          <div className="home-chat-preview-body">
            <div className="home-chat-message advisor">
              <FaCommentDots aria-hidden="true" />
              <p>Ask about courses, your study plan, or academic progress.</p>
            </div>
            <div className="home-chat-message student">
              <FaUserGraduate aria-hidden="true" />
              <p>Can you help me plan my next semester?</p>
            </div>
            <div className="home-chat-prompt">Start a conversation to get guidance based on your academic information.</div>
          </div>
        </section>
      </main>

      <section className="home-feature-strip" aria-label="Platform features">
        {["Instant Answers", "Personalized Support", "Save Time", "Trusted & Secure"].map(
          (feature) => (
            <div className="home-feature-item" key={feature}>
              <FaCheckCircle />
              <span>{feature}</span>
            </div>
          )
        )}
      </section>
    </div>
  );
};

export default Home;
