import { usePortalLanguage } from "../language/LanguageContext";
import { Link, useNavigate } from "react-router-dom";
import { FaArrowLeft, FaCheckCircle, FaClock, FaLock, FaRegLightbulb } from "react-icons/fa";
import { useForm } from "react-hook-form";
import axios from "axios";
import Navbar from "./Navbar";
import BrandLogo from "./BrandLogo";
import "./Style.css";

const { isUtasStudentEmail, STUDENT_EMAIL_MESSAGE } = require("../utils/studentEmail");

const Register = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const departments = [
    "Business Studies",
    "Engineering",
    "Information Technology (IT)",
    "Applied Sciences",
    "Pharmacy",
    "Fashion Design",
  ];

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm();
  const phoneRegistration = register("phoneNumber", {
    required: "Phone number is required",
    validate: (value) =>
      value.length === 8 || "Phone number must be exactly 8 digits",
  });

  const onSubmit = async (data) => {
    if (data.password !== data.confirmPassword) {
      setError("confirmPassword", {
        type: "validate",
        message: "Passwords do not match",
      });
      return;
    }

    try {
      const response = await axios.post(`${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/register`, {
        name: data.name,
        email: data.email,
        password: data.password,
        studentId: data.studentId,
        phoneNumber: `+968${data.phoneNumber}`,
        program: data.program,
        academicYear: data.academicYear,
        department: data.department,
      }, { withCredentials: true });

      if (response.data.success) {
        if (response.data.user) {
          localStorage.setItem("studentUser", JSON.stringify(response.data.user));
        }

        navigate("/student/dashboard");
      } else {
        setError("root", {
          type: "server",
          message: response.data.message || "Registration failed",
        });
      }
    } catch (error) {
      setError("root", {
        type: "server",
        message:
          error.response?.data?.message ||
          "Unable to register. Please try again.",
      });
    }
  };

  return (
    <div className="register-page">
      <button
        type="button"
        className="register-back-button"
        onClick={() => navigate(-1)}
        aria-label={t("Go back")}
      >
        <FaArrowLeft />
      </button>

      <Navbar />

      <main className="register-layout">
        <section className="register-marketing">
          <span className="register-kicker">{t("Student support made smarter")}</span>
          <h1>{t("Create Your Account", "إنشاء حساب")}</h1>
          <p>
            {t("Join an AI-powered learning workspace built to help students get answers faster, stay organized, and feel supported throughout their academic journey.")}
          </p>

          <div className="register-features">
            <div className="register-feature-item">
              <FaRegLightbulb />
              <div>
                <h3>{t("Personalized guidance", "إرشاد مخصص")}</h3>
                <p>{t("Get study support that adapts to your questions and goals.")}</p>
              </div>
            </div>
            <div className="register-feature-item">
              <FaClock />
              <div>
                <h3>{t("Fast answers", "إجابات سريعة")}</h3>
                <p>{t("Find useful academic help without wasting time searching.")}</p>
              </div>
            </div>
            <div className="register-feature-item">
              <FaLock />
              <div>
                <h3>{t("Trusted access", "وصول آمن")}</h3>
                <p>{t("Use a clean, secure experience designed for student support.")}</p>
              </div>
            </div>
          </div>

          <div className="register-trust-line">
            <FaCheckCircle />
            <span>{t("Built for modern AI student support platforms")}</span>
          </div>
        </section>

        <section className="register-form-section">
        <form className="register-card" onSubmit={handleSubmit(onSubmit)}>
          <BrandLogo className="auth-form-logo" size="small" />
          <h2>{t("Register", "التسجيل")}</h2>
          <p>{t("Start your AI student support experience.", "سجّل للوصول إلى الدعم الطلابي.")}</p>

          <input
            type="text"
            placeholder={t("Name is required", "أدخل الاسم")}
            {...register("name", { required: "Name is required" })}
          />
          {errors.name && (
            <p className="error-message">{t(errors.name.message)}</p>
          )}

          <input
            type="email"
            placeholder={t("Email is required", "أدخل البريد الإلكتروني")}
            {...register("email", {
              required: "Email is required",
              validate: (value) => isUtasStudentEmail(value) || STUDENT_EMAIL_MESSAGE,
            })}
          />
          {errors.email && (
            <p className="error-message">{t(errors.email.message)}</p>
          )}

          <input type="text" placeholder={t("Student ID", "الرقم الجامعي")} {...register("studentId", { required: "Student ID is required" })} />
          {errors.studentId && <p className="error-message">{t(errors.studentId.message)}</p>}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              width: "100%",
              height: 58,
              marginBottom: 15,
              padding: "0 18px",
              border: "1px solid rgba(18, 130, 77, 0.13)",
              borderRadius: 18,
              background: "rgba(255, 255, 255, 0.82)",
              boxShadow: "0 14px 32px rgba(17, 84, 50, 0.07)",
            }}
          >
            <span
              aria-hidden="true"
              style={{ color: "#173728", fontSize: 15, whiteSpace: "nowrap" }}
            >
              +968
            </span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={8}
              aria-label={t("Phone number (8 digits)")}
              placeholder={t("Phone number", "رقم الهاتف")}
              {...phoneRegistration}
              onChange={(event) => {
                event.target.value = event.target.value.replace(/\D/g, "").slice(0, 8);
                phoneRegistration.onChange(event);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                width: "100%",
                height: "100%",
                margin: 0,
                padding: "0 0 0 10px",
                border: 0,
                borderRadius: 0,
                background: "transparent",
                boxShadow: "none",
                transform: "none",
              }}
            />
          </div>
          {errors.phoneNumber && (
            <p className="error-message">{t(errors.phoneNumber.message)}</p>
          )}
          <input type="text" placeholder={t("Program", "البرنامج")} {...register("program", { required: "Program is required" })} />
          {errors.program && <p className="error-message">{t(errors.program.message)}</p>}
          <input type="text" placeholder={t("Academic year", "السنة الأكاديمية")} {...register("academicYear", { required: "Academic year is required" })} />
          {errors.academicYear && <p className="error-message">{t(errors.academicYear.message)}</p>}
          <select
            aria-label={t("Department", "القسم")}
            defaultValue=""
            {...register("department", {
              required: "Department is required",
              validate: (value) =>
                departments.includes(value) || "Select a valid department",
            })}
          >
            <option value="" disabled>
              {t("Select Your Department")}
            </option>
            {departments.map((department) => (
              <option value={department} key={department}>
                {department}
              </option>
            ))}
          </select>
          {errors.department && <p className="error-message">{t(errors.department.message)}</p>}

          <input
            type="password"
            placeholder={t("Password is required", "أدخل كلمة المرور")}
            {...register("password", {
              required: "Password is required",
              minLength: { value: 6, message: "Password must be at least 6 characters" },
            })}
          />
          {errors.password && (
            <p className="error-message">{t(errors.password.message)}</p>
          )}

          <input
            type="password"
            placeholder={t("Confirm your password", "أكّد كلمة المرور")}
            {...register("confirmPassword", {
              required: "Confirm Password is required",
            })}
          />
          {errors.confirmPassword && (
            <p className="error-message">{t(errors.confirmPassword.message)}</p>
          )}

          {errors.root && (
            <p className="error-message">{t(errors.root.message)}</p>
          )}

          <button className="register-btn" type="submit" disabled={isSubmitting}>
            {isSubmitting ? t("Creating...", "جارٍ إنشاء الحساب…") : t("Register", "التسجيل")}
          </button>

          <p className="register-link">
            {t("Already have an account?", "لديك حساب بالفعل؟")} <Link to="/login">{t("Login", "تسجيل الدخول")}</Link>
          </p>
        </form>
        </section>
      </main>
    </div>
  );
};

export default Register;
