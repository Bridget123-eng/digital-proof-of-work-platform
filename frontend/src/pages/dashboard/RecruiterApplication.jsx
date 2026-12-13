import { useEffect, useState } from "react";
import API, { getApiErrorMessage } from "../../api/axios";
import BackButton from "../../components/BackButton";

const initialForm = { companyName: "", jobTitle: "", workEmail: "", companyWebsite: "", reason: "" };
const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
  reader.readAsDataURL(file);
});

function RecruiterApplication() {
  const [application, setApplication] = useState(undefined);
  const [form, setForm] = useState(initialForm);
  const [documents, setDocuments] = useState({ company_proof: null, employment_proof: null });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    API.get("/recruiter-applications/mine")
      .then(({ data }) => setApplication(data || null))
      .catch((requestError) => setError(getApiErrorMessage(requestError, "Could not load your application.")));
  }, []);

  const selectDocument = (category, file) => {
    setError("");
    if (!file) return;
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) return setError("Upload PDF, JPEG, or PNG documents only.");
    if (file.size > 4 * 1024 * 1024) return setError("Each document must be 4 MB or smaller.");
    setDocuments((current) => ({ ...current, [category]: file }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!documents.company_proof || !documents.employment_proof) {
      setError("Please attach both company identity proof and proof of your employment or affiliation.");
      return;
    }
    setSaving(true);
    try {
      const uploadedDocuments = [];
      for (const category of ["company_proof", "employment_proof"]) {
        const file = documents[category];
        const { data } = await API.post("/recruiter-applications/documents", {
          category,
          name: file.name,
          fileData: await readFile(file),
        });
        uploadedDocuments.push(data.document);
      }
      const { data } = await API.post("/recruiter-applications", { ...form, documents: uploadedDocuments });
      setApplication(data);
      setMessage("Your recruiter access application has been submitted for administrator review.");
    } catch (requestError) {
      const serverErrors = requestError.response?.data?.errors;
      const details = Array.isArray(serverErrors)
        ? serverErrors.map((item) => typeof item === "string" ? item : item?.message).filter(Boolean)
        : [];
      setError([getApiErrorMessage(requestError, "Could not submit your application."), ...details].join("\n"));
    } finally {
      setSaving(false);
    }
  };

  const downloadOwnDocument = async (fileId) => {
    try {
      const response = await API.get(`/recruiter-applications/${application._id}/documents/${fileId}`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = application.documents.find((item) => item.fileId === fileId)?.name || "supporting-document";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Could not download the document."));
    }
  };

  if (application === undefined) return <main className="min-h-screen bg-slate-50 p-8 text-slate-700">Loading recruiter application…</main>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <BackButton />
        <h1 className="mt-5 text-3xl font-bold">Apply for recruiter access</h1>
        <p className="mt-2 leading-7 text-slate-600">Every account starts with student access. Tell us where you work and provide documents that confirm your organization and affiliation. An administrator will review them before recruiter tools are enabled.</p>
        {error && <p role="alert" className="mt-5 whitespace-pre-wrap rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}</p>}
        {message && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">{message}</p>}

        {application?.status === "pending" ? (
          <section className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <h2 className="text-xl font-semibold">Application under review</h2>
            <p className="mt-2 text-slate-700">{application.companyName} · {application.jobTitle}. We’ll update the status here after review.</p>
            <div className="mt-4 flex flex-wrap gap-3">{application.documents.map((doc) => <button key={doc.fileId} type="button" onClick={() => downloadOwnDocument(doc.fileId)} className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold">Download {doc.name}</button>)}</div>
          </section>
        ) : application?.status === "approved" ? (
          <section className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
            <h2 className="text-xl font-semibold">Recruiter access approved</h2>
            <p className="mt-2 text-slate-700">Sign out and back in to refresh your account view and open recruiter tools.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-slate-950 px-4 py-2 font-semibold text-white">Refresh account permissions</button>
          </section>
        ) : (
          <form onSubmit={submit} className="mt-7 grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {application?.status === "rejected" && <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">Previous application was not approved: {application.reviewNote || "You may submit updated details and documents."}</div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-medium">Organization name<input required maxLength={160} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} className="rounded-lg border p-3" /></label>
              <label className="grid gap-1.5 text-sm font-medium">Your job title<input required maxLength={120} value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className="rounded-lg border p-3" /></label>
              <label className="grid gap-1.5 text-sm font-medium">Work email<input required type="email" value={form.workEmail} onChange={(e) => setForm({ ...form, workEmail: e.target.value })} className="rounded-lg border p-3" /></label>
              <label className="grid gap-1.5 text-sm font-medium">Company website<input required type="url" placeholder="https://company.com" value={form.companyWebsite} onChange={(e) => setForm({ ...form, companyWebsite: e.target.value })} className="rounded-lg border p-3" /></label>
            </div>
            <label className="grid gap-1.5 text-sm font-medium">How will you use WorkCreda?<textarea required minLength={30} maxLength={2000} rows={4} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className="rounded-lg border p-3" /></label>
            <section className="grid gap-4 rounded-xl bg-slate-50 p-4">
              <div><h2 className="font-semibold">Supporting documents</h2><p className="mt-1 text-sm text-slate-600">Documents are stored privately and can only be downloaded by you and administrators reviewing the application. PDF, JPEG, PNG · max 4 MB each.</p></div>
              {[{ id: "company_proof", label: "Company identity proof", help: "Company registration, official company profile, or business document" }, { id: "employment_proof", label: "Employment or affiliation proof", help: "Work ID, employment letter, or organization email confirmation" }].map((item) => <label key={item.id} className="grid gap-1.5 text-sm font-medium">{item.label}<span className="text-xs font-normal text-slate-500">{item.help}</span><input required type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => selectDocument(item.id, e.target.files?.[0])} className="rounded-lg border bg-white p-3" />{documents[item.id] && <span className="text-xs text-emerald-700">Selected: {documents[item.id].name}</span>}</label>)}
            </section>
            <button disabled={saving} className="rounded-xl bg-slate-950 px-5 py-3 font-semibold text-white disabled:opacity-50">{saving ? "Uploading and submitting…" : "Submit recruiter application"}</button>
          </form>
        )}
      </div>
    </main>
  );
}

export default RecruiterApplication;
