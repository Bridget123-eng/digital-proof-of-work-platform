import { useState } from "react";
import { ArrowLeft, CheckCircle2, Fingerprint, Mail } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import API from "../../api/axios";

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);

  const handleVerify = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const { data } = await API.post("/auth/verify-email", { token });
      setMessage(data.message || "Email verified. You can now sign in.");
      setComplete(true);
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "This verification link is invalid or expired. Request a new one.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const { data } = await API.post("/auth/resend-verification", { email });
      setMessage(data.message || "If this account needs verification, a new link has been sent.");
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Unable to send a verification link right now.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07111f] px-4 py-10 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[-10rem] h-[34rem] w-[34rem] rounded-full bg-cyan-500/10 blur-[100px]" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-7 inline-flex items-center gap-3" aria-label="WorkCreda home"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Fingerprint size={20} /></span><span className="text-lg font-semibold tracking-tight text-white">WorkCreda<span className="text-cyan-300">.</span></span></Link>
        <section className="rounded-[2rem] border border-white/10 bg-slate-900/80 p-6 shadow-[0_35px_100px_-35px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-9">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200">{complete ? <CheckCircle2 size={22} /> : <Mail size={21} />}</div>
          <p className="mt-6 text-sm font-medium text-cyan-300">Account verification</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">{complete ? "Email verified" : token ? "Confirm your email" : "Resend verification link"}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">{complete ? message : token ? "Confirm below to activate your WorkCreda account. This link can only be used once." : "Enter the email you registered with and we’ll send a fresh verification link if it still needs one."}</p>

          {!complete && (token ? (
            <form onSubmit={handleVerify} className="mt-7"><button disabled={isSubmitting} className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-60">{isSubmitting ? "Verifying…" : "Verify email"}</button></form>
          ) : (
            <form onSubmit={handleResend} className="mt-7 space-y-5">
              <div><label htmlFor="verify-email" className="mb-2 block text-sm font-medium text-slate-300">Registered email</label><input id="verify-email" type="email" autoComplete="email" placeholder="you@example.com" className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={email} required onChange={(event) => setEmail(event.target.value)} /></div>
              <button disabled={isSubmitting} className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-60">{isSubmitting ? "Sending…" : "Send verification link"}</button>
            </form>
          ))}
          {errorMessage && <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.08] px-4 py-3 text-sm text-rose-200">{errorMessage}</p>}
          {message && !complete && <p role="status" className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-4 py-3 text-sm text-emerald-200">{message}</p>}
          {complete && <Link to="/login" className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950">Continue to sign in <ArrowLeft className="rotate-180" size={15} /></Link>}
        </section>
        {!complete && <Link to="/login" className="mx-auto mt-6 flex w-fit items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white"><ArrowLeft size={15} /> Back to sign in</Link>}
      </div>
    </main>
  );
}

export default VerifyEmail;
