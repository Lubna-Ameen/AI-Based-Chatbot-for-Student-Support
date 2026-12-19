import { usePortalLanguage } from "../language/LanguageContext";
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { FaArrowLeft } from 'react-icons/fa';
import axios from 'axios';
import Navbar from './Navbar';
import BrandLogo from './BrandLogo';
import './Style.css';

const Emailver = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const isPasswordReset = location.state?.isPasswordReset === true;
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
    setError,
  } = useForm();

  useEffect(() => {
    if (location.state?.email) {
      setValue('email', location.state.email);
    }
  }, [location.state, setValue]);

  const onSubmit = async (data) => {
    try {
      const response = await axios.post(`${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/verify-otp`, {
        email: data.email,
        otp: data.otp,
      });

      if (response.data.success) {
        if (isPasswordReset) {
          navigate('/reset-password', {
            state: {
              email: data.email,
              resetToken: response.data.resetToken,
            },
          });
          return;
        }

        navigate('/student/dashboard');
        return;
      }

      setError('root', {
        type: 'server',
        message: response.data.message || 'Verification failed',
      });
    } catch (error) {
      setError('root', {
        type: 'server',
        message: error.response?.data?.message || 'Unable to verify code. Please try again.',
      });
    }
  };

  const resendOtp = async () => {
    const email = getValues('email');

    if (!email) {
      setError('email', {
        type: 'required',
        message: 'Email or phone number is required to resend OTP',
      });
      return;
    }

    try {
      const endpoint = isPasswordReset
        ? `${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/send-reset-otp`
        : `${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/send-otp`;
      const response = await axios.post(endpoint, { email });

      if (!response.data.success) {
        setError('root', {
          type: 'server',
          message: response.data.message || 'Unable to resend OTP email',
        });
        return;
      }

      setError('root', {
        type: 'success',
        message: 'A new OTP has been sent successfully.',
      });
    } catch (error) {
      setError('root', {
        type: 'server',
        message: error.response?.data?.message || 'Unable to resend OTP email. Please try again.',
      });
    }
  };

  return (
    <div className="emailver-page">
      <Navbar />

      <div className="container emailver-container">
        <form className="form-box" onSubmit={handleSubmit(onSubmit)}>
          <BrandLogo className="verification-logo" size="medium" />

          <h2>{isPasswordReset ? t("Verify Reset Code", "تحقق من رمز إعادة التعيين") : t("Email Verification", "التحقق من البريد الإلكتروني")}</h2>
          <p className="emailver-description">
            {t("Enter the OTP code sent to your account contact to continue securely.")}
          </p>

        <input
          type="text"
          placeholder={t("Email address or phone number", "البريد الإلكتروني أو رقم الهاتف")}
          {...register('email', {
            required: 'Email or phone number is required',
          })}
        />
        {errors.email && <p className="error-message">{t(errors.email.message)}</p>}

        <input
          type="text"
          placeholder={t("OTP Code", "رمز التحقق")}
          {...register('otp', {
            required: 'OTP is required',
            minLength: {
              value: 6,
              message: 'OTP must be 6 digits',
            },
            maxLength: {
              value: 6,
              message: 'OTP must be 6 digits',
            },
          })}
        />
        {errors.otp && <p className="error-message">{t(errors.otp.message)}</p>}

        {errors.root && <p className="error-message">{t(errors.root.message)}</p>}

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t("Verifying...", "جارٍ التحقق…")
            : isPasswordReset ? t("Verify Code", "تحقق من الرمز") : t("Verify Email", "تحقق من البريد الإلكتروني")}
        </button>

        <button type="button" className="link-button" onClick={resendOtp}>
          {t("Resend OTP", "إعادة إرسال الرمز")}
        </button>

        <p>
          {t("Already verified?", "تم التحقق بالفعل؟")} <button type="button" className="link-button" onClick={() => navigate('/login')}>
            {t("Go to Login")}
          </button>
        </p>
        </form>

        <button
          type="button"
          className="back-icon"
          onClick={() => navigate(-1)}
          aria-label={t("Go back")}
        >
          <FaArrowLeft />
        </button>
      </div>
    </div>
  );
};

export default Emailver;
