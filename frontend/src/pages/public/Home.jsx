import { ArrowRight, BadgeCheck, BriefcaseBusiness, Check, FileCheck2, Fingerprint, ShieldCheck, Upload, Users } from "lucide-react";
import { Link } from "react-router-dom";

const steps = [
  { number: "01", icon: Upload, title: "Add your work", text: "Submit a project with links, documents, and the evidence that shows how it was made." },
  { number: "02", icon: FileCheck2, title: "Get it reviewed", text: "A human reviewer checks the evidence and records a clear decision with feedback." },
  { number: "03", icon: BadgeCheck, title: "Share what’s verified", text: "Build a public portfolio that helps others see your work and its review status." },
];

function Home() {
  return (
    <div className="min-h-screen bg-[#f7f9fc] text-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur-xl">
        <nav className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12" aria-label="Main navigation">
          <Link to="/" className="inline-flex items-center gap-3" aria-label="WorkCreda home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-cyan-300"><Fingerprint size={21} /></span>
            <span className="text-lg font-bold tracking-tight">WorkCreda<span className="text-cyan-600">.</span></span>
          </Link>
          <div className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#how-it-works" className="transition hover:text-slate-950">How it works</a>
            <a href="#for-teams" className="transition hover:text-slate-950">For students & recruiters</a>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link to="/login" className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">Sign in</Link>
            <Link to="/register" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-950/10 transition hover:bg-slate-800">Get started <ArrowRight size={15} /></Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="relative isolate overflow-hidden bg-white">
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_5%_2%,_rgba(99,102,241,0.06),_transparent_28%)]" />
          <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3.5 py-2 text-xs font-bold uppercase tracking-[0.13em] text-cyan-800"><ShieldCheck size={15} /> Proof you can show</div>
              <h1 className="mt-7 max-w-2xl text-5xl font-semibold leading-[1.08] tracking-[-0.045em] text-slate-950 sm:text-6xl xl:text-[4.25rem]">Your skills, shown through <span className="text-cyan-700">real work.</span></h1>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">WorkCreda helps students turn projects into credible career signals: attach evidence, get a human review, and share a portfolio with the context recruiters need.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/register" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white shadow-xl shadow-slate-900/15 transition hover:-translate-y-0.5 hover:bg-slate-800">Create your portfolio <ArrowRight size={17} /></Link>
              </div>
              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-500">
                <span className="inline-flex items-center gap-2"><Check size={16} className="text-emerald-600" /> Human review</span>
                <span className="inline-flex items-center gap-2"><Check size={16} className="text-emerald-600" /> Evidence attached to projects</span>
                <span className="inline-flex items-center gap-2"><Check size={16} className="text-emerald-600" /> Public portfolio when ready</span>
              </div>
            </div>

          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
          <div className="mx-auto max-w-2xl text-center"><p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">A simple, transparent process</p><h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">From doing the work to proving it</h2><p className="mt-4 text-base leading-7 text-slate-600">Keep the evidence, review, and portfolio connected so your accomplishments have context.</p></div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map(({ number, icon: Icon, title, text }) => <article key={number} className="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-cyan-200 hover:shadow-lg hover:shadow-cyan-950/5 sm:p-7"><div className="flex items-center justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-950 text-cyan-300 transition group-hover:bg-cyan-700 group-hover:text-white"><Icon size={21} /></span><span className="text-sm font-semibold tabular-nums text-slate-300">{number}</span></div><h3 className="mt-6 text-lg font-semibold text-slate-900">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{text}</p></article>)}
          </div>
        </section>

        <section id="for-teams" className="border-y border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:px-12 lg:py-20">
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">Built for both sides</p><h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">Better signals for growing talent.</h2><p className="mt-4 leading-7 text-slate-600">Students can show how they build. Recruiters can explore work with review context and evidence attached.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <article className="rounded-3xl bg-slate-950 p-6 text-white"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-300/10 text-cyan-200"><Users size={21} /></div><h3 className="mt-5 text-lg font-semibold">For students</h3><p className="mt-2 text-sm leading-6 text-slate-400">Submit projects, follow review feedback, earn badges, and curate a portfolio around work you can demonstrate.</p><Link to="/register" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-cyan-100">Start your portfolio <ArrowRight size={15} /></Link></article>
              <article className="rounded-3xl border border-slate-200 bg-[#f7f9fc] p-6"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700"><BriefcaseBusiness size={21} /></div><h3 className="mt-5 text-lg font-semibold text-slate-900">For recruiters</h3><p className="mt-2 text-sm leading-6 text-slate-600">Explore public student work and assess projects with evidence and verification status in view.</p></article>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          <div className="flex flex-col items-start justify-between gap-7 rounded-[2rem] bg-gradient-to-br from-slate-950 via-slate-900 to-[#12324a] p-7 text-white sm:p-10 lg:flex-row lg:items-center lg:p-12">
            <div className="max-w-2xl"><div className="inline-flex items-center gap-2 text-sm font-medium text-cyan-300"><ShieldCheck size={17} /> Work with evidence. Share with confidence.</div><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Let your work speak clearly.</h2><p className="mt-3 text-sm leading-6 text-slate-300">Create an account to submit your first project, or browse public work to see how portfolios come together.</p></div>
            <div className="flex w-full flex-wrap gap-3 lg:w-auto"><Link to="/register" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 sm:flex-none">Create account <ArrowRight size={16} /></Link></div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12"><Link to="/" className="inline-flex items-center gap-2 font-semibold text-slate-800"><Fingerprint size={17} className="text-cyan-700" /> WorkCreda</Link><p>Evidence-backed portfolios for skills you can demonstrate.</p><div className="flex gap-5"><Link to="/login" className="hover:text-slate-900">Sign in</Link></div></div>
      </footer>
    </div>
  );
}

export default Home;
