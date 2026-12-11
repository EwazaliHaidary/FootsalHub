import { z } from "zod";
import { useForm } from "react-hook-form";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BrandMark } from "../../components/ui";
import { authService } from "../../services/authService";
import { useAuth } from "../../hooks/useAuth";

const loginSchema = z.object({
  identifier: z.string().min(1, "Enter your username or email."),
  password: z.string().min(1, "Enter your password."),
});
const registrationSchema = z
  .object({
    username: z.string().min(3, "Username must be at least 3 characters."),
    email: z.string().email("Enter a valid email address."),
    password: z.string().min(8, "Password must be at least 8 characters."),
    password_confirm: z.string().min(1, "Confirm your password."),
  })
  .refine((data) => data.password === data.password_confirm, {
    path: ["password_confirm"],
    message: "Passwords do not match.",
  });

const destinationFor = (user) =>
  user.is_superuser
    ? "/admin"
    : user.can_manage_venues || user.role === "venue_manager"
      ? "/manager"
      : "/account";
const requestError = (error) =>
  error.response?.data?.error || {
    message: "We could not complete your request. Please try again.",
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
      const from = location.state?.from;
      const target = from?.pathname ? { pathname: from.pathname, search: from.search || "" } : destinationFor(user);
      navigate(target, {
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
        aria-label={showPassword ? "Hide password" : "Show password"}
      >
        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
  return (
    <div className="auth-page">
      <div className="auth-aside">
        <Link to="/">
          <BrandMark />
        </Link>
        <div>
          <p className="eyebrow light">A better way to play</p>
          <h1>
            Local football,
            <br />
            <em>beautifully organised.</em>
          </h1>
          <p>
            Secure sign-in keeps your session in HttpOnly cookies. FutsalHub
            never stores your password or JWTs in browser storage.
          </p>
        </div>
        <span>FutsalHub · secure session cookies</span>
      </div>
      <main className="auth-panel">
        <div className="auth-card">
          <p className="eyebrow">
            {isRegister ? "Create your account" : "Welcome back"}
          </p>
          <h2>
            {isRegister
              ? "Let’s get your team moving."
              : "Sign in to FutsalHub."}
          </h2>
          <p>
            {isRegister
              ? "Create a customer account to start finding courts."
              : "Use your username or email to continue."}
          </p>
          <form onSubmit={handleSubmit(submit)} noValidate>
            {isRegister && (
              <label>
                Username
                <input
                  autoComplete="username"
                  placeholder="Choose a username"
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
                Email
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
                Username or email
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
              Password
              {passwordInput(
                "password",
                isRegister ? "At least 8 characters" : "Your password",
                isRegister ? "new-password" : "current-password",
              )}
              {errors.password && (
                <small className="field-error">{errors.password.message}</small>
              )}
            </label>
            {isRegister && (
              <label>
                Confirm password
                {passwordInput(
                  "password_confirm",
                  "Repeat your password",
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
                ? "Please wait…"
                : isRegister
                  ? "Create account"
                  : "Sign in"}
              <ArrowRight size={17} />
            </button>
          </form>
          <p className="auth-switch">
            {isRegister ? "Already have an account?" : "New to FutsalHub?"}{" "}
            <Link to={isRegister ? "/login" : "/register"} state={location.state}>
              {isRegister ? "Log in" : "Create an account"}
            </Link>
          </p>
          {!isRegister && (
            <p className="auth-manager-link">
              Venue manager? You’ll be sent to your workspace automatically
              after secure sign-in.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
