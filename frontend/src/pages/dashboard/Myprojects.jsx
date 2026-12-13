import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API, { getApiErrorMessage } from "../../api/axios";

const STATUS_STYLES = {
  verified: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
  changes_requested: "bg-amber-100 text-amber-800",
  in_review: "bg-sky-100 text-sky-800",
  pending: "bg-slate-100 text-slate-700",
};

const label = (value = "") => value.replace(/_/g, " ");

function DecisionHistory({ projectId }) {
  const [state, setState] = useState({ status: "loading", items: [] });

  useEffect(() => {
    let active = true;
    API.get(`/projects/${projectId}/decisions`)
      .then(({ data }) => active && setState({ status: "ready", items: data }))
      .catch(() => active && setState({ status: "error", items: [] }));
    return () => {
      active = false;
    };
  }, [projectId]);

  if (state.status === "loading") return <p className="text-sm text-slate-500">Loading history...</p>;
  if (state.status === "error") return <p className="text-sm text-red-600">Unable to load decision history.</p>;
  if (!state.items.length) return <p className="text-sm text-slate-500">No decisions yet.</p>;

  return (
    <ol className="space-y-2 text-sm">
      {state.items.map((item) => (
        <li key={item._id} className="rounded border border-slate-200 bg-white p-2">
          <span className="font-semibold">
            {item.kind === "resubmission" ? "You resubmitted" : `${item.reviewer?.name || "Verifier"} decided`}:
          </span>{" "}
          {label(item.fromStatus)} to {label(item.toStatus)}{" "}
          <span className="text-slate-500">({new Date(item.createdAt).toLocaleString()})</span>
          {item.note && <p className="mt-1 text-slate-700">{item.note}</p>}
        </li>
      ))}
    </ol>
  );
}

function ResubmitPanel({ project, onDone }) {
  const [note, setNote] = useState("");
  const [description, setDescription] = useState(project.description || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (note.trim().length < 10) {
      setError("Please explain what you changed or why the decision should be reconsidered (10+ characters).");
      return;
    }
    setBusy(true);
    try {
      const { data } = await API.patch(`/projects/${project._id}/resubmit`, { note: note.trim(), description });
      onDone(data);
    } catch (requestError) {
      const details = requestError.response?.data?.errors;
      setError([getApiErrorMessage(requestError, "Unable to resubmit."), ...(Array.isArray(details) ? details : [])].join(" "));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-4 space-y-3 rounded border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm font-semibold text-amber-900">Correct this evidence and send it back for review</p>
      <label className="block text-sm">
        Updated description
        <textarea className="mt-1 w-full rounded border p-2" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="block text-sm">
        What changed / why should this be reconsidered?
        <textarea className="mt-1 w-full rounded border p-2" rows={3} value={note} onChange={(e) => setNote(e.target.value)} required minLength={10} />
      </label>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="rounded bg-slate-950 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {busy ? "Sending..." : "Resubmit for review"}
      </button>
    </form>
  );
}

function MyProjects() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [status, setStatus] = useState("loading");
  const [openPanel, setOpenPanel] = useState({}); // { [id]: "history" | "resubmit" }

  useEffect(() => {
    API.get("/projects/my-projects")
      .then(({ data }) => {
        setProjects(data);
        setStatus("ready");
      })
      .catch(() => setStatus("error"));
  }, []);

  const togglePanel = (id, panel) => setOpenPanel((current) => ({ ...current, [id]: current[id] === panel ? "" : panel }));

  const replaceProject = (updated) => {
    setProjects((current) => current.map((project) => (project._id === updated._id ? updated : project)));
    setOpenPanel((current) => ({ ...current, [updated._id]: "history" }));
  };

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-10 text-slate-950">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">My Portfolio Projects</h1>
        </div>

        {status === "loading" && <p>Loading projects...</p>}
        {status === "error" && <p className="text-red-600">Unable to load projects. Please refresh and try again.</p>}
        {status === "ready" && projects.length === 0 && (
          <div className="rounded border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="font-semibold">No evidence submitted yet.</p>
            <p className="mt-1 text-slate-600">Submit your first project so a verifier can review it.</p>
            <Link to="/upload-project" className="mt-4 inline-block rounded bg-slate-950 px-4 py-2 text-white">
              Submit evidence
            </Link>
          </div>
        )}

        <div className="grid gap-4">
          {projects.map((project) => {
            const canResubmit = ["rejected", "changes_requested"].includes(project.verificationStatus);
            const panel = openPanel[project._id];
            return (
              <article key={project._id} className="rounded border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold">{project.title}</h2>
                    {project.academicCategory && <p className="mt-1 text-sm text-slate-600">Academic category: {project.academicCategory}</p>}
                    <p className="mt-2 text-slate-700">{project.description}</p>
                  </div>
                  <div className="flex gap-2">
                    <span className={`rounded px-2 py-1 text-sm ${STATUS_STYLES[project.verificationStatus] || STATUS_STYLES.pending}`}>
                      {label(project.verificationStatus || "pending")}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-1 text-sm">{label(project.evidenceType || "repository")}</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded bg-emerald-100 px-2 py-1 text-sm text-emerald-800">Analysis {project.analysis?.score || 0}/100</span>
                  {(project.skills || []).map((skill) => (
                    <span key={skill} className="rounded bg-slate-100 px-2 py-1 text-sm">{skill}</span>
                  ))}
                </div>

                {project.analysis?.components?.length > 0 && (
                  <details className="mt-3 rounded bg-slate-50 p-3 text-sm">
                    <summary className="cursor-pointer font-semibold">How was this score calculated?</summary>
                    <ul className="mt-2 space-y-1">
                      {project.analysis.components.map((component) => (
                        <li key={component.key}>
                          <span className="font-medium">{component.label}</span> ({component.points}/{component.weight}): {component.explanation}
                        </li>
                      ))}
                    </ul>
                    {project.analysis.risks?.length > 0 && (
                      <ul className="mt-2 list-disc pl-5 text-amber-800">
                        {project.analysis.risks.map((risk) => <li key={risk}>{risk}</li>)}
                      </ul>
                    )}
                    {project.analysis.aiAssist?.suggestions?.length > 0 && (
                      <div className="mt-2">
                        <p className="font-medium">AI writing suggestions (advisory only):</p>
                        <ul className="list-disc pl-5">
                          {project.analysis.aiAssist.suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}
                        </ul>
                      </div>
                    )}
                    <p className="mt-2 text-xs text-slate-500">
                      This is a rule-based estimate to help the verifier. It never approves or rejects work on its own.
                    </p>
                  </details>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  {project.githubLink && (
                    <a className="rounded border border-slate-300 px-3 py-1 text-sm" href={project.githubLink} target="_blank" rel="noreferrer noopener">GitHub repository</a>
                  )}
                  {project.liveLink && (
                    <a className="rounded border border-slate-300 px-3 py-1 text-sm" href={project.liveLink} target="_blank" rel="noreferrer noopener">Live demo</a>
                  )}
                  {(project.proofFiles || []).map((file, index) => (
                    <a key={index} className="rounded border border-slate-300 px-3 py-1 text-sm" href={typeof file === "string" ? file : file.url} target="_blank" rel="noreferrer noopener">
                      {typeof file === "string" ? `Proof ${index + 1}` : file.title || `Proof ${index + 1}`}
                    </a>
                  ))}
                  {(project.certificates || []).map((certificate) => (
                    <span key={certificate.fileUrl || certificate.title} className="flex items-center gap-2 rounded bg-emerald-50 px-3 py-1 text-sm text-emerald-800">
                      <a href={certificate.fileUrl} target="_blank" rel="noreferrer noopener">{certificate.title || "Certificate link"}</a>
                      {certificate.imageUrl && <a href={certificate.imageUrl} target="_blank" rel="noreferrer noopener">View image</a>}
                    </span>
                  ))}
                </div>

                {project.githubData && (
                  <div className="mt-4 rounded border border-slate-200 bg-slate-50 p-3 text-sm">
                    <p className="mb-1 font-bold text-slate-900">GitHub Analysis Summary</p>
                    <p>Primary Language: {project.githubData.metadata?.language || "N/A"}</p>
                    <p>Repository activity analyzed at {new Date(project.githubData.analyzedAt).toLocaleDateString()}</p>
                  </div>
                )}

                {project.evidenceHistory?.length > 0 && (
                  <details className="mt-4 rounded-xl border border-cyan-100 bg-cyan-50/60 p-4 text-sm">
                    <summary className="cursor-pointer font-semibold text-slate-800">Evidence record · {project.evidenceHistory.length} version{project.evidenceHistory.length === 1 ? "" : "s"}</summary>
                    <p className="mt-2 text-xs leading-5 text-slate-600">Each submission version gets a SHA-256 fingerprint of the provided details and captured GitHub metadata. This records what was reviewed; it does not prove who authored the linked work.</p>
                    <ol className="mt-3 space-y-2">
                      {[...project.evidenceHistory].reverse().map((version) => (
                        <li key={`${version.version}-${version.digest}`} className="rounded-lg border border-cyan-100 bg-white/80 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium text-slate-800">Version {version.version}</span><time className="text-xs text-slate-500">{version.capturedAt ? new Date(version.capturedAt).toLocaleString() : "Timestamp unavailable"}</time></div>
                          <code className="mt-2 block break-all text-[11px] text-cyan-900">SHA-256 · {version.digest}</code>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}

                {project.reviewNote && (
                  <p className="mt-4 rounded bg-slate-50 p-3 text-sm text-slate-700">Reviewer note: {project.reviewNote}</p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="rounded border border-slate-300 px-3 py-1 text-sm" onClick={() => togglePanel(project._id, "history")}>
                    {panel === "history" ? "Hide history" : "Decision history"}
                  </button>
                  {canResubmit && (
                    <button type="button" className="rounded bg-amber-500 px-3 py-1 text-sm font-semibold text-white" onClick={() => togglePanel(project._id, "resubmit")}>
                      Fix and resubmit
                    </button>
                  )}
                </div>
                {panel === "history" && <div className="mt-3"><DecisionHistory projectId={project._id} /></div>}
                {panel === "resubmit" && canResubmit && <ResubmitPanel project={project} onDone={replaceProject} />}
              </article>
            );
          })}
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <button className="rounded border border-slate-300 px-4 py-3" type="button" onClick={() => navigate(-1)}>Back</button>
          <Link className="rounded border border-slate-300 px-4 py-3 text-center" to="/dashboard">Dashboard</Link>
        </div>
      </div>
    </div>
  );
}

export default MyProjects;
