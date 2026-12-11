import { z } from "zod";
import { useForm } from "react-hook-form";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BrandMark } from "../../components/ui";
import { authService } from "../../services/authService";
import { ThemeButton } from "../../mobile/theme";
import { androidClient } from "../../mobile/platform";
import { useAuth } from "../../hooks/useAuth";

const loginSchema = z.object({
  identifier: z.string().min(1, "نام کاربری یا ایمیل را وارد کنید."),
  password: z.string().min(1, "رمز عبور را وارد کنید."),
});
const registrationSchema = z
  .object({
    username: z.string().min(3, "نام کاربری باید دست‌کم ۳ حرف داشته باشد."),
    email: z.string().email("ایمیل معتبر وارد کنید."),
    password: z.string().min(8, "رمز عبور باید دست‌کم ۸ حرف داشته باشد."),
    password_confirm: z.string().min(1, "رمز عبور را تکرار کنید."),
  })
  .refine((data) => data.password === data.password_confirm, {
    path: ["password_confirm"],
    message: "رمزهای عبور یکسان نیستند.",
  });

const destinationFor = (user) =>
  androidClient ? "/account" : user.is_superuser
    ? "/admin"
    : user.can_manage_venues
      ? "/manager"
      : "/account";
const requestError = (error) =>
  error.response?.data?.error || {
    message: "درخواست انجام نشد. لطفاً دوباره تلاش کنید.",
  };

export default function AuthPage({ mode = "login" }) {
  const isRegister = mode === "register";
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuthenticatedUser } = useAuth();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: isRegister
      ? { username: "", email: "", password: "", password_confirm: "" }
      : { identifier: "", password: "" },
  });
  const schema = isRegister ? registrationSchema : loginSchema;
  const submit = async (values) => {
    const validated = schema.safeParse(values);
    if (!validated.success) {
      validated.error.issues.forEach((issue) =>
        setError(issue.path[0] || "root", { message: issue.message }),
      );
      return;
    }
    try {
      const user = isRegister
        ? await authService.register(validated.data)
        : await authService.login(validated.data);
      setAuthenticatedUser(user);
      navigate(location.state?.from || destinationFor(user), {
        replace: true,
      });
    } catch (error) {
      const apiError = requestError(error);
      if (apiError.fields)
        Object.entries(apiError.fields).forEach(([field, messages]) =>
          setError(field === "non_field_errors" ? "root" : field, {
            message: Array.isArray(messages) ? messages[0] : messages,
          }),
        );
      setError("root", { message: apiError.message });
    }
  };

  const passwordInput = (field, placeholder, autoComplete) => (
    <div className="password-field">
      <input
        autoComplete={autoComplete}
        type={showPassword ? "text" : "password"}
        placeholder={placeholder}
        {...register(field)}
      />
      <button
        type="button"
        onClick={() => setShowPassword((visible) => !visible)}
        aria-label={showPassword ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
      >
        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
  return (
    <div className={androidClient ? "auth-page auth-app" : "auth-page"} dir="rtl">
      {!androidClient && <div className="auth-aside">
        <Link to="/">
          <BrandMark />
        </Link>
        <div>
          <p className="eyebrow light">فوتسال هاب</p>
          <h1>
            مدیریت سالن،
            <br />
            <em>ساده و روشن.</em>
          </h1>
          <p>
            برای مدیریت سالن و رزروها وارد حساب خود شوید. مشتریان برای رزرو زمین به حساب کاربری نیاز ندارند.
          </p>
        </div>
        <span>فوتسال هاب · ورود امن مدیران</span>
      </div>}
      <main className="auth-panel">
        {androidClient && <div className="app-auth-bar"><Link className="app-back" to="/">بازگشت به خانه</Link><ThemeButton /></div>}
        <div className="auth-card">
          <p className="eyebrow">
            {isRegister ? "ساخت حساب" : "خوش آمدید"}
          </p>
          <h2>
            {isRegister
              ? "حساب خود را بسازید."
              : "ورود به فوتسال هاب"}
          </h2>
          <p>
            {isRegister
              ? "یک بار حساب بسازید تا رزروهایتان را در یک‌جا ببینید."
              : "نام کاربری یا ایمیل و رمز عبور خود را وارد کنید."}
          </p>
          <form onSubmit={handleSubmit(submit)} noValidate>
            {isRegister && (
              <label>
                نام کاربری
                <input
                  autoComplete="username"
                  placeholder="نام کاربری"
                  {...register("username")}
                />
                {errors.username && (
                  <small className="field-error">
                    {errors.username.message}
                  </small>
                )}
              </label>
            )}
            {isRegister ? (
              <label>
                ایمیل
                <input
                  autoComplete="email"
                  type="email"
                  placeholder="you@example.com"
                  {...register("email")}
                />
                {errors.email && (
                  <small className="field-error">{errors.email.message}</small>
                )}
              </label>
            ) : (
              <label>
                نام کاربری یا ایمیل
                <input
                  autoComplete="username"
                  placeholder="you@example.com"
                  {...register("identifier")}
                />
                {errors.identifier && (
                  <small className="field-error">
                    {errors.identifier.message}
                  </small>
                )}
              </label>
            )}
            <label>
              رمز عبور
              {passwordInput(
                "password",
                isRegister ? "دست‌کم ۸ حرف" : "رمز عبور شما",
                isRegister ? "new-password" : "current-password",
              )}
              {errors.password && (
                <small className="field-error">{errors.password.message}</small>
              )}
            </label>
            {isRegister && (
              <label>
                تکرار رمز عبور
                {passwordInput(
                  "password_confirm",
                  "رمز عبور را تکرار کنید",
                  "new-password",
                )}
                {errors.password_confirm && (
                  <small className="field-error">
                    {errors.password_confirm.message}
                  </small>
                )}
              </label>
            )}
            {errors.root && (
              <p className="form-error" role="alert">
                {errors.root.message}
              </p>
            )}
            <button
              className="button button-primary button-full"
              disabled={isSubmitting}
              type="submit"
            >
              <LockKeyhole size={17} />
              {isSubmitting
                ? "لطفاً صبر کنید…"
                : isRegister
                  ? "ساخت حساب"
                  : "ورود"}
              <ArrowRight size={17} />
            </button>
          </form>
          <p className="auth-switch">
            {isRegister ? "حساب دارید؟" : "می‌خواهید حساب بسازید؟"}{" "}
            <Link state={location.state} to={isRegister ? "/login" : "/register"}>
              {isRegister ? "ورود" : "ساخت حساب"}
            </Link>
          </p>
          {!isRegister && !androidClient && (
            <p className="auth-manager-link">
              اگر مدیر سالن هستید، پس از ورود به بخش مدیریت هدایت می‌شوید.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
