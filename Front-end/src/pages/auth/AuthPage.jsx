import { z } from "zod";
import { useForm } from "react-hook-form";
import { ArrowRight, CheckCircle2, LockKeyhole } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useState } from "react";
import { BrandMark } from "../../components/ui";

const schema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export default function AuthPage({ mode = "login" }) {
  const isRegister = mode === "register";
  const location = useLocation();
  const { register, handleSubmit, setError, formState: { errors } } = useForm({ defaultValues: { email: "", password: "" } });
  const [submitted, setSubmitted] = useState(false);
  const submit = (values) => {
    const result = schema.safeParse(values);
    if (!result.success) { result.error.issues.forEach((issue) => setError(issue.path[0], { message: issue.message })); return; }
    setSubmitted(true);
  };
  return <div className="auth-page"><div className="auth-aside"><Link to="/"><BrandMark /></Link><div><p className="eyebrow light">A better way to play</p><h1>Local football,<br /><em>beautifully organised.</em></h1><p>Account features are ready for your Django authentication API. This screen never stores credentials.</p></div><span>FutsalHub prototype · no authentication request is sent</span></div><main className="auth-panel"><div className="auth-card"><p className="eyebrow">{isRegister ? "Create your account" : "Welcome back"}</p><h2>{isRegister ? "Let’s get your team moving." : "Sign in to FutsalHub."}</h2><p>{isRegister ? "Start exploring venues and organise your next game." : "Use this demo form to preview the future sign-in experience."}</p>{submitted ? <div className="auth-success"><CheckCircle2 size={26} /><strong>Form validated successfully.</strong><span>This is a prototype; no account was created and no credentials were stored.</span></div> : <form onSubmit={handleSubmit(submit)} noValidate><label>Email<input type="email" placeholder="you@example.com" {...register("email")} />{errors.email && <small className="field-error">{errors.email.message}</small>}</label><label>Password<input type="password" placeholder="At least 8 characters" {...register("password")} />{errors.password && <small className="field-error">{errors.password.message}</small>}</label>{isRegister && <label className="check-label"><input type="checkbox" required /> I agree to the demo terms and privacy notice.</label>}<button className="button button-primary button-full" type="submit"><LockKeyhole size={17} />{isRegister ? "Create demo account" : "Sign in to demo"}<ArrowRight size={17} /></button></form>}<p className="auth-switch">{isRegister ? "Already have an account?" : "New to FutsalHub?"} <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Log in" : "Create an account"}</Link></p>{location.pathname === "/login" && <p className="auth-manager-link">Venue manager? <Link to="/manager">Preview the manager workspace →</Link></p>}</div></main></div>;
}
