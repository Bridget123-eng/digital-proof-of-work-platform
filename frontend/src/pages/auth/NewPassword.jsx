import { useState } from "react";
import { ArrowLeft, Fingerprint, LockKeyhole } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import API from "../../api/axios";

function NewPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const resetToken = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorMessage("");

    if (!resetToken) {
      setErrorMessage("This reset link is missing or incomplete. Request a new one to continue.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Your passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      await API.post("/auth/reset-password", { token: resetToken, password });
      navigate("/login", { replace: true, state: { message: "Password updated. Sign in with your new password." } });
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "This reset link is invalid or expired. Request a new link and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#07111f] px-4 py-10 text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[-10rem] h-[34rem] w-[34rem] rounded-full bg-cyan-500/10 blur-[100px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-52 right-[-7rem] h-[38rem] w-[38rem] rounded-full bg-indigo-500/10 blur-[120px]" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-7 inline-flex items-center gap-3" aria-label="WorkCreda home"><span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200"><Fingerprint size={20} /></span><span className="text-lg font-semibold tracking-tight text-white">WorkCreda<span className="text-cyan-300">.</span></span></Link>
        <section className="rounded-[2rem] border border-white/10 bg-slate-900/80 p-6 shadow-[0_35px_100px_-35px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-9">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200"><LockKeyhole size={21} /></div>
          <p className="mt-6 text-sm font-medium text-cyan-300">Secure account recovery</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Create a new password</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">Choose a password with at least 8 characters, including a letter and a number.</p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            <div><label htmlFor="new-password" className="mb-2 block text-sm font-medium text-slate-300">New password</label><input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} pattern="(?=.*[A-Za-z])(?=.*\d).{8,72}" title="Use 8 to 72 characters, including at least one letter and one number." placeholder="At least 8 characters" className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={password} required onChange={(event) => setPassword(event.target.value)} /></div>
            <div><label htmlFor="confirm-password" className="mb-2 block text-sm font-medium text-slate-300">Confirm new password</label><input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} placeholder="Enter the password again" className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-cyan-300/60 focus:ring-4 focus:ring-cyan-300/10" value={confirmPassword} required onChange={(event) => setConfirmPassword(event.target.value)} /></div>
            {errorMessage && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/[0.08] px-4 py-3 text-sm leading-5 text-rose-200">{errorMessage}</p>}
            <button disabled={isSubmitting || !resetToken} className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 px-4 py-3.5 font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? "Updating password…" : "Update password"}</button>
          </form>
          {!resetToken && <p className="mt-4 text-center text-sm text-slate-400">Need a new link? <Link className="font-semibold text-cyan-300 hover:text-cyan-200" to="/reset-password">Request a reset</Link></p>}
        </section>
        <Link to="/login" className="mx-auto mt-6 flex w-fit items-center gap-2 text-sm font-medium text-slate-400 transition hover:text-white"><ArrowLeft size={15} /> Back to sign in</Link>
      </div>
    </main>
  );
}

export default NewPassword;
