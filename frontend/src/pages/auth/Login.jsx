import { useContext, useState } from "react";
import { ArrowRight, Eye, EyeOff, Fingerprint, LockKeyhole, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthContext } from "../../context/authContextValue";
import API from "../../api/axios";

function Login() {
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { setUser } = useContext(AuthContext);
  const navigate = useNavigate();

  const finishLogin = (data) => {
    setUser(data);
    navigate(location.state?.from || "/dashboard", { replace: true });
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const { data } = await API.post("/auth/login", { email, password });
      finishLogin(data);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Unable to sign in. Check your details and confirm the backend is running.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#07111f] text-slate-100 selection:bg-cyan-300/30">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[-10rem] h-[34rem] w-[34rem] rounded-full bg-cyan-500/10 blur-[100px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-52 right-[-7rem] h-[38rem] w-[38rem] rounded-full bg-indigo-500/10 blur-[120px]" />

      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-5 py-6 sm:px-8 lg:px-12">
        <header className="flex items-center justify-between">
          <Link to="/" className="group inline-flex items-center gap-3" aria-label="WorkCreda home">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200 transition group-hover:bg-cyan-300/20"><Fingerprint size={21} /></span>
            <span className="text-lg font-semibold tracking-tight text-white">WorkCreda<span className="text-cyan-300">.</span></span>
          </Link>
          <p className="text-sm text-slate-400">New to WorkCreda? <Link to="/register" className="ml-1 font-semibold text-cyan-300 hover:text-cyan-200">Create account <ArrowRight className="ml-1 inline" size={14} /></Link></p>
        </header>

        <div className="grid flex-1 items-center gap-12 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-20 lg:py-16">
          <section className="hidden lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/15 bg-cyan-300/[0.06] px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200"><Sparkles size={14} /> Evidence-backed achievement</div>
            <h1 className="mt-7 max-w-xl text-5xl font-semibold leading-[1.12] tracking-tight text-white xl:text-6xl">Your work deserves to be <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">trusted.</span></h1>
            <p className="mt-6 max-w-lg text-lg leading-8 text-slate-400">Bring your projects, credentials, and verified accomplishments together in one portfolio built on real proof.</p>

            <div className="mt-12 max-w-lg rounded-3xl border border-white/[0.08] bg-white/[0.035] p-5 shadow-2xl shadow-black/20 backdrop-blur">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300"><ShieldCheck size={22} /></div>
                <div><p className="font-semibold text-white">Proof you can stand behind</p><p className="mt-1.5 text-sm leading-6 text-slate-400">Human-reviewed evidence gives recruiters a clearer view of what you can do.</p></div>
              </div>
              <div className="mt-5 flex items-center gap-2 border-t border-white/[0.08] pt-4 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Secure sign-in · Verified work · Your portfolio</div>
            </div>
          </section>

          <section className="mx-auto w-full max-w-md">
            <div className="rounded-[2rem] border border-white/10 bg-slate-900/75 p-6 shadow-[0_35px_100px_-35px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-9">
              <div className="mb-8">
                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200 lg:hidden"><Fingerprint size={24} /></div>
                <p className="text-sm font-medium text-cyan-300">Welcome back</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">Sign in to your account</h2>
                <p className="mt-2 text-sm leading-6 text-slate-400">Already registered? Sign in with the email and password you used to create your account.</p>
              </div>

              {location.state?.message && <div role="status" className="mb-5 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-4 py-3 text-sm text-emerald-200">{location.state.message}</div>}

              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label htmlFor="login-email" className="mb-2 block text-sm font-medium text-slate-300">Email address</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                    <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={email} required onChange={(event) => setEmail(event.target.value)} />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between"><label htmlFor="login-password" className="text-sm font-medium text-slate-300">Password</label><Link className="text-xs font-medium text-cyan-300 hover:text-cyan-200" to="/reset-password">Forgot password?</Link></div>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                    <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-3.5 pl-11 pr-12 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={password} required onChange={(event) => setPassword(event.target.value)} />
                    <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:bg-white/5 hover:text-slate-200" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                  </div>
                </div>

                {errorMessage && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.08] px-4 py-3 text-sm leading-5 text-rose-200">{errorMessage}</p>}

                <button disabled={isSubmitting} className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950 shadow-lg shadow-cyan-950/40 transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-cyan-300/20 disabled:cursor-wait disabled:opacity-60">
                  {isSubmitting ? "Signing you in…" : "Sign in"}<ArrowRight className="transition group-hover:translate-x-0.5" size={17} />
                </button>
              </form>

              {errorMessage.toLowerCase().includes("verify your email") && <Link to={`/verify-email?email=${encodeURIComponent(email)}`} className="mt-4 block text-center text-sm font-semibold text-cyan-300 hover:text-cyan-200">Resend verification link</Link>}

              <p className="mt-7 text-center text-xs leading-5 text-slate-500">By signing in, you agree to use verified evidence responsibly and keep your account secure.</p>
            </div>
            <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-500"><LockKeyhole size={13} /> Your account and portfolio stay protected</div>
          </section>
        </div>

        <footer className="flex items-center justify-between border-t border-white/[0.07] pt-5 text-xs text-slate-600"><span>© {new Date().getFullYear()} WorkCreda</span><Link to="/" className="hover:text-slate-300">Back to home <ArrowRight className="ml-1 inline" size={12} /></Link></footer>
      </div>
    </main>
  );
}

export default Login;
