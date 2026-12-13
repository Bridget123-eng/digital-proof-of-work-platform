import { useState } from "react";
import { ArrowRight, Fingerprint, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import API from "../../api/axios";

function Register() {
  const [formData, setFormData] = useState({ name: "", email: "", password: "" });
  const [errorMessage, setErrorMessage] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [verificationNotice, setVerificationNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));

  const handleRegister = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const { data } = await API.post("/auth/register", formData);
      setVerificationNotice(data.message || "Check your email for a verification link.");
      setRegisteredEmail(formData.email.trim());
    } catch (error) {
      if (error.response?.data?.accountCreated) {
        setVerificationNotice(error.response.data.message || "Your account was created. Request a verification link to continue.");
        setRegisteredEmail(formData.email.trim());
      }
      else setErrorMessage(error.response?.data?.message || "Cannot create account. Please check the backend and try again.");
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
          {registeredEmail ? (
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200"><Mail size={25} /></div>
              <p className="mt-6 text-sm font-medium text-cyan-300">One last step</p>
              <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Verify your email</h1>
              <p className="mt-3 text-sm leading-6 text-slate-400">{verificationNotice || <>We sent a verification link to <span className="font-medium text-slate-200">{registeredEmail}</span>. Open it to activate your account, then sign in.</>}</p>
              <Link to={`/verify-email?email=${encodeURIComponent(registeredEmail)}`} className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-cyan-200 transition hover:bg-white/5">Resend verification link <ArrowRight size={15} /></Link>
            </div>
          ) : (
            <>
              <p className="text-sm font-medium text-cyan-300">Create your account</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Join WorkCreda</h1>
              <p className="mt-2 text-sm leading-6 text-slate-400">Create your student account. You can apply for recruiter access later with company details and supporting documents.</p>
              <form onSubmit={handleRegister} className="mt-7 space-y-4">
                <div><label htmlFor="register-name" className="mb-2 block text-sm font-medium text-slate-300">Full name</label><input id="register-name" type="text" name="name" autoComplete="name" placeholder="Your name" className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={formData.name} required onChange={handleChange} /></div>
                <div><label htmlFor="register-email" className="mb-2 block text-sm font-medium text-slate-300">Email address</label><input id="register-email" type="email" name="email" autoComplete="email" placeholder="you@example.com" className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={formData.email} required onChange={handleChange} /></div>
                <div><label htmlFor="register-password" className="mb-2 block text-sm font-medium text-slate-300">Password</label><input id="register-password" type="password" name="password" autoComplete="new-password" minLength={8} maxLength={72} pattern="(?=.*[A-Za-z])(?=.*\d).{8,72}" title="Use 8 to 72 characters, including at least one letter and one number." placeholder="At least 8 characters" className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={formData.password} required onChange={handleChange} /><p className="mt-1.5 text-xs text-slate-500">Use at least 8 characters, including a letter and a number.</p></div>
                {errorMessage && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.08] px-4 py-3 text-sm text-rose-200">{errorMessage}</p>}
                <button disabled={isSubmitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60">{isSubmitting ? "Creating accountâ€¦" : "Create account"}<ArrowRight size={16} /></button>
              </form>
              <p className="mt-6 text-center text-sm text-slate-400">Already registered? <Link className="font-semibold text-cyan-300 hover:text-cyan-200" to="/login">Sign in</Link></p>
            </>
          )}
        </section>
        {registeredEmail && <Link to="/login" className="mx-auto mt-6 flex w-fit items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white">Already verified? Sign in <ArrowRight size={14} /></Link>}
      </div>
    </main>
  );
}

export default Register;
