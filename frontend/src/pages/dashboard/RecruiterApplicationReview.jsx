import { useEffect, useState } from "react";
import API, { getApiErrorMessage } from "../../api/axios";
import BackButton from "../../components/BackButton";

function RecruiterApplicationReview() {
  const [applications, setApplications] = useState([]);
  const [notes, setNotes] = useState({});
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = async () => {
    try {
      const { data } = await API.get("/recruiter-applications?status=pending");
      setApplications(data);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Could not load recruiter applications."));
    }
  };

  useEffect(() => {
    let active = true;
    API.get("/recruiter-applications?status=pending")
      .then(({ data }) => { if (active) setApplications(data); })
      .catch((requestError) => { if (active) setError(getApiErrorMessage(requestError, "Could not load recruiter applications.")); });
    return () => { active = false; };
  }, []);

  const downloadDocument = async (application, document) => {
    setError("");
    try {
      const response = await API.get(`/recruiter-applications/${application._id}/documents/${document.fileId}`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = document.name;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Could not download this document."));
    }
  };

  const decide = async (application, status) => {
    setError("");
    if (status === "rejected" && String(notes[application._id] || "").trim().length < 10) {
      setError("Add a rejection reason of at least 10 characters.");
      return;
    }
    setBusyId(application._id);
    try {
      await API.patch(`/recruiter-applications/${application._id}`, { status, reviewNote: notes[application._id] || "" });
      setApplications((current) => current.filter((item) => item._id !== application._id));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Could not update the application."));
    } finally {
      setBusyId("");
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <BackButton />
        <div className="mt-5 flex items-end justify-between gap-4"><div><h1 className="text-3xl font-bold">Recruiter applications</h1><p className="mt-2 text-slate-600">Review company details and private affiliation documents before granting recruiter access.</p></div><button type="button" onClick={load} className="rounded-lg border px-3 py-2 text-sm font-semibold">Refresh</button></div>
        {error && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
        <div className="mt-6 grid gap-5">
          {applications.map((application) => (
            <article key={application._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-xl font-semibold">{application.companyName}</h2><p className="mt-1 text-sm text-slate-600">Applicant: {application.applicant?.name} · {application.applicant?.email}</p></div><span className="h-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase text-amber-900">Pending</span></div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Position</dt><dd className="font-medium">{application.jobTitle}</dd></div><div><dt className="text-slate-500">Work email</dt><dd className="font-medium">{application.workEmail}</dd></div><div><dt className="text-slate-500">Company website</dt><dd><a className="font-medium text-cyan-800 underline" href={application.companyWebsite} target="_blank" rel="noreferrer">{application.companyWebsite}</a></dd></div><div><dt className="text-slate-500">Submitted</dt><dd className="font-medium">{new Date(application.createdAt).toLocaleString()}</dd></div></dl>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-700">{application.reason}</p>
              <div className="mt-4 flex flex-wrap gap-2">{application.documents.map((document) => <button key={document.fileId} type="button" onClick={() => downloadDocument(application, document)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Download {document.category === "company_proof" ? "company proof" : "employment proof"} · {document.name}</button>)}</div>
              <label className="mt-5 grid gap-1 text-sm font-medium">Decision note<textarea rows={2} value={notes[application._id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [application._id]: event.target.value }))} className="rounded-lg border p-3" placeholder="Required when rejecting" /></label>
              <div className="mt-4 flex gap-3"><button disabled={busyId === application._id} onClick={() => decide(application, "approved")} className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white disabled:opacity-50">Approve recruiter</button><button disabled={busyId === application._id} onClick={() => decide(application, "rejected")} className="rounded-lg border border-rose-300 px-4 py-2 font-semibold text-rose-800 disabled:opacity-50">Reject</button></div>
            </article>
          ))}
          {applications.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">No recruiter applications are awaiting review.</div>}
        </div>
      </div>
    </main>
  );
}

export default RecruiterApplicationReview;
