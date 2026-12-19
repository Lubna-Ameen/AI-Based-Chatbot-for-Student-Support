import { usePortalLanguage } from "../language/LanguageContext";
import { Link, useNavigate } from 'react-router-dom';

import { useForm } from 'react-hook-form';

import axios from 'axios';

import Navbar from './Navbar';
import BrandLogo from './BrandLogo';
import './Style.css';

const { isUtasStudentEmail, STUDENT_EMAIL_MESSAGE } = require("../utils/studentEmail");

const Login = () => {
  const { t } = usePortalLanguage();

  const navigate = useNavigate();

  const {

    register,

    handleSubmit,

    formState: { errors, isSubmitting },

    setError,

  } = useForm();

  const onSubmit = async (data) => {

    try {

      const response = await axios.post(

        `${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/login`,

        data,
        { withCredentials: true }

      );

      if (response.data.success) {

        if (response.data.user) {
          localStorage.setItem('studentUser', JSON.stringify(response.data.user));
        }

        navigate('/student/dashboard');

        return;

      }

      setError('root', {

        type: 'server',

        message:

          response.data.message || 'Login failed',

      });

    } catch (error) {

      setError('root', {

        type: 'server',

        message:

          !error.response
            ? 'Cannot connect to the login service. Check that the backend is running and this site is allowed to connect.'
            : error.response.status >= 500
              ? 'The login service is temporarily unavailable. Please try again.'
              : error.response.data?.message || 'Unable to sign in. Please check your details and try again.',

      });

    }

  };

  return (
    <div className="login-page">

      <Navbar />

      {/* Login Section */}
      <div className="login-container">
        <div className="container">

          <form

            onSubmit={handleSubmit(onSubmit)}
          >
            <BrandLogo className="auth-form-logo" size="small" />

            <h1>

              {t("Welcome Back", "مرحبًا بعودتك")}
            </h1>
            <p>

              {t("Login securely and continue your AI learning journey.", "سجّل الدخول للوصول إلى الدعم الأكاديمي.")}
            </p>

            {/* Email */}
            <input

              type="email"

              placeholder={t("Enter your email", "أدخل بريدك الإلكتروني")}

              {...register('email', {

                required:

                  'Email is required',

                validate: (value) => isUtasStudentEmail(value) || STUDENT_EMAIL_MESSAGE,

              })}

            />

            {errors.email && (
              <p className="error-message">

                {t(errors.email.message)}
              </p>

            )}

            {/* Password */}
            <input

              type="password"

              placeholder={t("Enter your password", "أدخل كلمة المرور")}

              {...register('password', {

                required:

                  'Password is required',

              })}

            />

            {errors.password && (
              <p className="error-message">

                {t(errors.password.message)}
              </p>

            )}

            {/* Options */}
            <div className="options">
              <label className="remember">
                <input

                  type="checkbox"

                  {...register(

                    'rememberMe'

                  )}

                />

                {t("Rememberme", "تذكرني")}
              </label>
              <button

                type="button"

                className="link-button"

                onClick={() =>

                  navigate('/forget-password')

                }
              >

                {t("Forgot password?", "نسيت كلمة المرور؟")}
              </button>
            </div>

            {/* Server Error */}

            {errors.root && (
              <p className="error-message">

                {t(errors.root.message)}
              </p>

            )}

            {/* Login Button */}
            <button

              type="submit"

              className="login-btn"

              disabled={isSubmitting}
            >

              {isSubmitting

                ? t("Logging in...", "جارٍ تسجيل الدخول…")

                : t("Login", "تسجيل الدخول")}
            </button>

            {/* Signup */}
            <p className="signup">

              {t("Don't have an account?", "ليس لديك حساب؟")}
              <Link to="/register">

                {' '}{t("Sign up", "إنشاء حساب")}
              </Link>
            </p>

            {/* Back Button */}
            <button

              type="button"

              className="back-icon"

              onClick={() => navigate(-1)}

              aria-label={t("Go back")}
            >
              &larr;
            </button>
          </form>
        </div>
      </div>

      {/* Bottom Message */}
      <div className="ai-assistant-message">
        <p>

          {t("Need help? Just chat with our friendly AI assistant anytime. It can answer your questions, suggest learning plans, and guide you through your academic journey.")}
        </p>
      </div>
    </div>

  );

};

export default Login;
