import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import API, { getApiErrorMessage } from "../../api/axios";
import BackButton from "../../components/BackButton";

function VerifiedWork() {
  const [projects, setProjects] = useState([]);
  const [portfolio, setPortfolio] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([API.get("/projects/my-projects"), API.get("/portfolio/me")])
      .then(([projectResponse, portfolioResponse]) => {
        if (!active) return;
        setProjects(projectResponse.data.filter((project) => project.verificationStatus === "verified"));
        setPortfolio(portfolioResponse.data);
        setStatus("ready");
      })
      .catch((requestError) => {
        if (!active) return;
        setError(getApiErrorMessage(requestError, "Could not load your verified work."));
        setStatus("error");
      });
    return () => { active = false; };
  }, []);

  const certificates = useMemo(() => {
    const all = [
      ...(portfolio?.certificates || []).filter((certificate) => certificate.verificationStatus === "verified"),
      ...projects.flatMap((project) => project.certificates || []),
    ];
    const unique = new Map();
    all.forEach((certificate) => {
      const key = `${certificate.title || ""}::${certificate.fileUrl || certificate.imageUrl || ""}`.toLowerCase();
      if (!unique.has(key)) unique.set(key, certificate);
    });
    return [...unique.values()];
  }, [portfolio, projects]);
  const verifiedProjects = projects.filter((project) => project.evidenceType !== "certificate");

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <BackButton />
        <Link to="/dashboard" className="ml-3 text-sm font-semibold text-cyan-800">Dashboard</Link>
        <div className="mt-5"><p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700">Verified portfolio</p><h1 className="mt-2 text-3xl font-bold">Verified work</h1><p className="mt-2 text-slate-600">Only projects and certificates approved by a reviewer appear here.</p></div>

        {status === "loading" && <p className="mt-8 text-slate-600">Loading verified work…</p>}
        {status === "error" && <p role="alert" className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
        {status === "ready" && <div className="mt-8 grid gap-8">
          <section>
            <h2 className="text-xl font-semibold">Verified projects</h2>
            {verifiedProjects.length === 0 ? <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">No projects have been verified yet.</p> : <div className="mt-3 grid gap-4 md:grid-cols-2">
              {verifiedProjects.map((project) => <article key={project._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold">{project.title}</h3><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase text-emerald-800">Verified</span></div>
                <p className="mt-3 text-sm leading-6 text-slate-600">{project.description}</p>
                <div className="mt-4 flex flex-wrap gap-2">{project.githubLink && <a href={project.githubLink} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-sm font-medium text-cyan-800">GitHub</a>}{project.liveLink && <a href={project.liveLink} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-sm font-medium text-cyan-800">Live demo</a>}</div>
                <p className="mt-3 text-xs text-slate-500">Reviewed {project.reviewedAt ? new Date(project.reviewedAt).toLocaleDateString() : ""}</p>
              </article>)}
            </div>}
          </section>

          <section>
            <h2 className="text-xl font-semibold">Verified certificates</h2>
            {certificates.length === 0 ? <p className="mt-3 rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">No certificates have been verified yet.</p> : <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {certificates.map((certificate, index) => <article key={`${certificate.fileUrl || certificate.imageUrl || certificate.title}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{certificate.title || "Certificate"}</h3><span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold uppercase text-emerald-800">Verified</span></div>
                {certificate.issuedBy && <p className="mt-2 text-sm text-slate-600">{certificate.issuedBy}</p>}
                {certificate.imageUrl && <img src={certificate.imageUrl} alt={`${certificate.title || "Certificate"} proof`} className="mt-3 max-h-48 w-full rounded-lg border object-contain" />}
                <div className="mt-4 flex flex-wrap gap-2">{certificate.fileUrl && <a href={certificate.fileUrl} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-sm font-medium text-cyan-800">Open certificate</a>}{certificate.imageUrl && <a href={certificate.imageUrl} target="_blank" rel="noreferrer" className="rounded-lg border px-3 py-2 text-sm font-medium text-cyan-800">Open image</a>}</div>
              </article>)}
            </div>}
          </section>
        </div>}
      </div>
    </main>
  );
}

export default VerifiedWork;
