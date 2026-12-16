import { z } from "zod";
import { useForm } from "react-hook-form";
import { ArrowLeft, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BrandMark } from "../../components/ui";
import { authService } from "../../services/authService";
import { useAuth } from "../../hooks/useAuth";
import { markAndroidAccountUsed } from "../../mobile/accountHint";
import { ThemeButton } from "../../mobile/theme";
import AndroidServerButton from "../../mobile/AndroidServerButton";
import { normalizeAfghanMobile } from "../../utils/afghanMobile";
import { androidClient, demoClient, canUseAndroidManager } from "../../mobile/platform";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "شماره تماس، ایمیل یا نام کاربری را وارد کنید.").max(254),
  password: z.string().min(1, "رمز عبور را وارد کنید.").max(4096),
});
const registrationSchema = z.object({
  first_name: z.string().trim().min(1, "نام را وارد کنید.").max(150).regex(/\p{L}/u, "نام معتبر وارد کنید."),
  last_name: z.string().trim().min(1, "نام خانوادگی را وارد کنید.").max(150).regex(/\p{L}/u, "نام خانوادگی معتبر وارد کنید."),
  phone_number: z.string().trim().min(1, "شماره تماس را وارد کنید.").max(32).refine((value) => Boolean(normalizeAfghanMobile(value)), "شمارهٔ موبایل افغانستان معتبر نیست."),
  email: z.union([z.literal(""), z.email("ایمیل معتبر وارد کنید.")]),
  password: z.string().min(8, "رمز عبور باید دست‌کم ۸ حرف داشته باشد.").max(128),
  password_confirm: z.string().min(1, "رمز عبور را تکرار کنید.").max(128),
}).refine((data) => data.password === data.password_confirm, {
  path: ["password_confirm"], message: "رمزهای عبور یکسان نیستند.",
});
const destinationFor = (user) =>
  androidClient ? (canUseAndroidManager(user) ? "/manager" : "/") : user.is_superuser ? "/admin" : user.can_manage_venues ? "/manager" : "/account";

const details = [
  ["first_name","نام","given-name","text"],
  ["last_name","نام خانوادگی","family-name","text"],
  ["phone_number","شماره تماس","tel","tel"],
  ["email","ایمیل (اختیاری)","email","email"],
];

export default function AuthPage({ mode = "login" }) {
  const isRegister = mode === "register";
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { isLoading, setAuthenticatedUser } = useAuth();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    defaultValues: isRegister
      ? { ...Object.fromEntries(details.map(([field]) => [field, ""])), password: "", password_confirm: "" }
      : { identifier: "", password: "" },
  });
  const submit = async (values) => {
    if (isLoading) return;
    const parsed = (isRegister ? registrationSchema : loginSchema).safeParse(values);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => setError(issue.path[0] || "root", { message: issue.message }));
      return;
    }
    try {
      const user = await (isRegister ? authService.register(parsed.data) : authService.login(parsed.data));
      markAndroidAccountUsed();
      setAuthenticatedUser(user);
      const from = location.state?.from;
      const androidManagerLanding = canUseAndroidManager(user) && ["/", "/account"].includes(from?.pathname);
      navigate(from && !androidManagerLanding ? from : destinationFor(user), { replace: true });
    } catch (error) {
      const api = error.response?.data?.error;
      if (api?.fields) for (const [field, messages] of Object.entries(api.fields)) {
        setError(field === "non_field_errors" ? "root" : field, {message: Array.isArray(messages) ? messages[0] : messages});
      }
      if (!api?.fields?.non_field_errors) {
        setError("root", { message: error.response?.status === 429 ? "تعداد تلاش‌ها زیاد است. کمی بعد دوباره کوشش کنید."
          : api?.message || "ارتباط با سرور برقرار نشد. دوباره کوشش کنید." });
      }
    }
  };

  const errorFor = (field) => errors[field] && <small className="field-error" id={`err-${field}`}>{errors[field].message}</small>;
  const errorProps = (field) => ({ "aria-invalid": Boolean(errors[field]), "aria-describedby": errors[field] ? `err-${field}` : undefined });
  const passwordInput = (field, autoComplete) => (
    <div className="password-field">
      <input autoComplete={demoClient ? "off" : autoComplete} type={showPassword ? "text" : "password"} maxLength={isRegister ? 128 : 4096}
        {...register(field)} {...errorProps(field)} />
      {field === "password" && <button type="button" onClick={() => setShowPassword((current) => !current)}
        aria-label={showPassword ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"} aria-pressed={showPassword}>
        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>}
    </div>
  );

  return <div className={androidClient ? "auth-page auth-app" : "auth-page"} dir="rtl">
    {!androidClient && <div className="auth-aside">
      <Link to="/" aria-label="صفحهٔ اصلی"><BrandMark /></Link>
      <div><p className="eyebrow light">فوتسال هاب</p><h1>زمین پیدا کنید.<br /><em>زمان بازی‌تان را بگیرید.</em></h1>
        <p>یک حساب برای رزروهای شما، هم در وب و هم در اپ اندروید.</p></div>
      <span>فوتسال هاب</span>
    </div>}
    <main className="auth-panel">
      {androidClient && <div className="app-auth-bar"><BrandMark /><div className="app-top-end"><AndroidServerButton /><ThemeButton /></div></div>}
      <div className="auth-card">
        {demoClient && <p role="note" className="app-demo">این حساب آزمایشی است. نام و شمارهٔ ساختگی وارد کنید؛ معلومات به سرور فرستاده نمی‌شود.</p>}
        <p className="eyebrow">{isRegister ? "حساب تازه" : "خوش آمدید"}</p>
        <h2>{isRegister ? "حساب خود را بسازید" : "ورود به فوتسال هاب"}</h2>
        <p>{isRegister ? "یک بار ثبت‌نام کنید تا رزروهایتان را در یک‌جا ببینید." : "شماره تماس، ایمیل یا نام کاربری و رمز عبور را وارد کنید."}</p>
        <form onSubmit={handleSubmit(submit)} noValidate>
          {isRegister ? details.map(([name, label, autoComplete, type]) =>
            <label key={name}>{label}
              <input type={type} inputMode={type === "tel" ? "tel" : undefined} autoComplete={demoClient ? "off" : autoComplete} dir={type === "text" ? "auto" : "ltr"}
                placeholder={name === "phone_number" ? "0791234567" : undefined}
                {...register(name)} {...errorProps(name)} />
              {errorFor(name)}
            </label>
          ) : <label>شماره تماس، ایمیل یا نام کاربری
            <input autoComplete="username" autoCapitalize="none" dir="auto" {...register("identifier")} {...errorProps("identifier")} />
            {errorFor("identifier")}
          </label>}
          <label>رمز عبور{passwordInput("password", isRegister ? "new-password" : "current-password")}{errorFor("password")}</label>
          {isRegister && <label>تکرار رمز عبور{passwordInput("password_confirm", "new-password")}{errorFor("password_confirm")}</label>}
          {errors.root && <p className="form-error" role="alert">{errors.root.message}</p>}
          <button className="button button-primary button-full" disabled={isLoading || isSubmitting} type="submit">
            <LockKeyhole size={17} aria-hidden="true" />
            {isLoading ? "در حال آماده‌سازی…" : isSubmitting ? "لطفاً صبر کنید…" : isRegister ? "ساخت حساب" : "ورود"}
            <ArrowLeft size={17} aria-hidden="true" />
          </button>
        </form>
        <p className="auth-switch">
          {isRegister ? "قبلاً حساب ساخته‌اید؟" : "حساب ندارید؟"}{" "}
          <Link state={location.state} to={isRegister ? "/login" : "/register"}>{isRegister ? "ورود" : "ساخت حساب"}</Link>
        </p>
      </div>
    </main>
  </div>;
}
