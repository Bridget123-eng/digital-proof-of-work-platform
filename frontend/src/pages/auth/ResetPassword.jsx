import { useState } from "react";
import { ArrowLeft, CheckCircle2, Fingerprint, Mail, Send } from "lucide-react";
import { Link } from "react-router-dom";
import API from "../../api/axios";

function ResetPassword() {
  const [email, setEmail] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkSent, setLinkSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      await API.post("/auth/forgot-password", { email });
      setLinkSent(true);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Unable to send a reset link right now. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07111f] px-4 py-10 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[-10rem] h-[34rem] w-[34rem] rounded-full bg-cyan-500/10 blur-[100px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-52 right-[-7rem] h-[38rem] w-[38rem] rounded-full bg-indigo-500/10 blur-[120px]" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-7 inline-flex items-center gap-3" aria-label="WorkCreda home">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Fingerprint size={20} /></span>
          <span className="text-lg font-semibold tracking-tight text-white">WorkCreda<span className="text-cyan-300">.</span></span>
        </Link>

        <section className="rounded-[2rem] border border-white/10 bg-slate-900/80 p-6 shadow-[0_35px_100px_-35px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-9">
          {linkSent ? (
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-300"><CheckCircle2 size={27} /></div>
              <p className="mt-6 text-sm font-medium text-cyan-300">Check your inbox</p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Reset link requested</h1>
              <p className="mt-3 text-sm leading-6 text-slate-400">If an account exists for <span className="font-medium text-slate-200">{email}</span>, we’ve sent a password reset link. Check your inbox and spam folder.</p>
              <button type="button" onClick={() => setLinkSent(false)} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-cyan-200"><Send size={15} /> Try another email</button>
            </div>
          ) : (
            <>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200"><Mail size={21} /></div>
              <p className="mt-6 text-sm font-medium text-cyan-300">Account recovery</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Forgot your password?</h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">Enter the email address you registered with. We’ll send you a secure link to create a new password.</p>

              <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                <div>
                  <label htmlFor="reset-email" className="mb-2 block text-sm font-medium text-slate-300">Registered email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                    <input id="reset-email" type="email" autoComplete="email" placeholder="you@example.com" className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={email} required onChange={(event) => setEmail(event.target.value)} />
                  </div>
                </div>
                {errorMessage && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.08] px-4 py-3 text-sm text-rose-200">{errorMessage}</p>}
                <button disabled={isSubmitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60">{isSubmitting ? "Sending reset link…" : "Send reset link"}<Send size={16} /></button>
              </form>
            </>
          )}
        </section>

        <Link to="/login" className="mx-auto mt-6 flex w-fit items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white"><ArrowLeft size={15} /> Back to sign in</Link>
      </div>
    </main>
  );
}

export default ResetPassword;
