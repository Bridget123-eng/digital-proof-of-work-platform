import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API, { getApiErrorMessage } from "../../api/axios";

const emptyCertificate = {
  title: "",
  fileUrl: "",
  imageUrl: "",
  issuedBy: "",
  issuedDate: "",
};

function UploadProject() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    skills: "",
    githubLink: "",
    liveLink: "",
    evidenceType: "repository",
    visibility: "public",
    proofFiles: [
      { url: "", type: "link", title: "" }
    ],
    certificates: [emptyCertificate],
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [validationErrors, setValidationErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [evidenceChoice, setEvidenceChoice] = useState("project");
  // One key per form fill: retries/double-clicks return the same record instead of a duplicate.
  const idempotencyKey = useRef(crypto.randomUUID());

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const updateProofFile = (index, field, value) => {
    setFormData((current) => ({
      ...current,
      proofFiles: current.proofFiles.map((file, currentIndex) =>
        currentIndex === index ? { ...file, [field]: value } : file
      ),
    }));
  };

  const addProofFile = () => {
    setFormData((current) => ({
      ...current,
      proofFiles: [...current.proofFiles, { url: "", type: "link", title: "" }],
    }));
  };

  const removeProofFile = (index) => {
    setFormData((current) => ({
      ...current,
      proofFiles: current.proofFiles.length === 1 
        ? [{ url: "", type: "link", title: "" }]
        : current.proofFiles.filter((_, currentIndex) => currentIndex !== index),
    }));
  };

  const updateCertificate = (index, field, value) => {
    setFormData((current) => ({
      ...current,
      certificates: current.certificates.map((certificate, currentIndex) =>
        currentIndex === index ? { ...certificate, [field]: value } : certificate
      ),
    }));
  };

  const uploadCertificateImage = async (file, index) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Certificate images must be 2 MB or smaller.");
      return;
    }
    setError("");
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read that image."));
        reader.readAsDataURL(file);
      });
      const { data } = await API.post("/projects/certificate-image", { image: dataUrl });
      updateCertificate(index, "imageUrl", data.imageUrl);
    } catch (uploadError) {
      setError(getApiErrorMessage(uploadError, "Certificate image upload failed"));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setValidationErrors([]);
    setSaving(true);

    try {
      const { data } = await API.post("/projects", {
        ...formData,
        evidenceType: evidenceChoice === "certificate" ? "certificate" : "repository",
        githubLink: evidenceChoice === "project" ? formData.githubLink : "",
        liveLink: evidenceChoice === "project" ? formData.liveLink : "",
        skills: formData.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
        proofFiles: evidenceChoice === "project" ? formData.proofFiles.filter(f => f.url) : [],
        certificates: evidenceChoice === "certificate" ? formData.certificates
          .filter((certificate) => certificate.title || certificate.fileUrl || certificate.imageUrl)
          .map((certificate) => ({
            title: formData.title,
            fileUrl: certificate.fileUrl,
            imageUrl: certificate.imageUrl,
            issuedBy: certificate.issuedBy,
            issuedDate: certificate.issuedDate || undefined,
          })) : [],
      }, { headers: { "Idempotency-Key": idempotencyKey.current } });

      idempotencyKey.current = crypto.randomUUID(); // next submission is a new one
      setResult(data);
      setEvidenceChoice("project");
      setFormData({
        title: "",
        description: "",
        skills: "",
        githubLink: "",
        liveLink: "",
        evidenceType: "repository",
        visibility: "public",
        proofFiles: [{ url: "", type: "link", title: "" }],
        certificates: [emptyCertificate],
      });
    } catch (requestError) {
      const serverErrors = requestError.response?.data?.errors || [];
      setValidationErrors(Array.isArray(serverErrors) ? serverErrors : []);
      setError(getApiErrorMessage(requestError, "Project upload failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-6 py-10 text-slate-950">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6">
          <div>
            <h1 className="text-3xl font-bold">Submit evidence</h1>
            <p className="text-slate-600">Choose what you are submitting, then add the details a reviewer needs to verify it.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4 rounded border border-slate-200 bg-white p-6">
          {error && <p className="rounded border border-red-200 bg-red-50 p-3 text-red-700">{error}</p>}
          {validationErrors.length > 0 && (
            <ul className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              {validationErrors.map((message) => (
                <li key={message} className="ml-4 list-disc">{message}</li>
              ))}
            </ul>
          )}
          {result && (
            <div className="rounded border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <p className="font-semibold">Submission created and queued for review.</p>
              <p>Analysis score: {result.analysis?.score}/100. {result.analysis?.summary}</p>
            </div>
          )}

          <fieldset className="grid gap-3">
            <legend className="font-semibold">What are you submitting?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[{ id: "project", title: "Project", note: "Share a repository and optional demo or supporting links." }, { id: "certificate", title: "Certificate", note: "Share a credential link and optionally upload its image." }].map((choice) => (
                <label key={choice.id} className={`cursor-pointer rounded-xl border p-4 transition ${evidenceChoice === choice.id ? "border-cyan-700 bg-cyan-50 ring-2 ring-cyan-100" : "border-slate-200 hover:border-slate-400"}`}>
                  <input className="sr-only" type="radio" name="evidenceChoice" value={choice.id} checked={evidenceChoice === choice.id} onChange={() => setEvidenceChoice(choice.id)} />
                  <span className="block font-semibold">{choice.title}</span>
                  <span className="mt-1 block text-sm text-slate-600">{choice.note}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="grid gap-1">
            <span className="font-medium">{evidenceChoice === "certificate" ? "Certificate name" : "Project title"}</span>
            <input required type="text" name="title" value={formData.title} className="rounded border p-3" onChange={handleChange} />
          </label>

          <label className="grid gap-1">
            <span className="font-medium">{evidenceChoice === "certificate" ? "What does this certificate cover?" : "Project description"}</span>
            <textarea required name="description" value={formData.description} className="rounded border p-3" rows="6" onChange={handleChange} />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-1">
              <span className="font-medium">Skills</span>
              <input name="skills" value={formData.skills} placeholder="React, Node.js, MongoDB" className="rounded border p-3" onChange={handleChange} />
            </label>
            {evidenceChoice === "certificate" && <label className="grid gap-1">
              <span className="font-medium">Issuing organization</span>
              <input value={formData.certificates[0]?.issuedBy || ""} placeholder="e.g. Coursera" className="rounded border p-3" onChange={(event) => updateCertificate(0, "issuedBy", event.target.value)} />
            </label>}
          </div>

          {evidenceChoice === "project" && <>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">Evidence files & links</h2>
              <button type="button" onClick={addProofFile} className="rounded-full border border-slate-300 px-3 py-1 text-sm font-semibold">+ Add evidence</button>
            </div>
            <div className="grid gap-3">
              {formData.proofFiles.map((file, index) => (
                <div key={index} className="grid gap-3 rounded border border-slate-200 bg-white p-4 md:grid-cols-3">
                  <input placeholder="Evidence URL" value={file.url} className="rounded border p-3 md:col-span-1" onChange={(e) => updateProofFile(index, "url", e.target.value)} />
                  <input placeholder="Label (e.g. Video Demo)" value={file.title} className="rounded border p-3 md:col-span-1" onChange={(e) => updateProofFile(index, "title", e.target.value)} />
                  <div className="flex gap-2 md:col-span-1">
                    <select value={file.type} className="flex-1 rounded border p-3" onChange={(e) => updateProofFile(index, "type", e.target.value)}>
                      <option value="link">Link</option>
                      <option value="image">Image</option>
                      <option value="video">Video</option>
                      <option value="document">Document</option>
                    </select>
                    <button type="button" onClick={() => removeProofFile(index)} className="rounded border border-red-100 px-3 text-red-600">×</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          </>}

          {evidenceChoice === "certificate" && <div className="rounded border border-slate-200 bg-slate-50 p-4">
            <h2 className="font-semibold">Certificate evidence</h2>
            <div className="mt-3 grid gap-4">
              {formData.certificates.map((certificate, index) => (
                <div key={index} className="grid gap-4 rounded border border-slate-200 bg-white p-4 md:grid-cols-2">
                  <label className="grid gap-1">
                    <span className="font-medium">Certificate link</span>
                    <input required type="url" placeholder="https://www.coursera.org/account/accomplishments/..."
                      value={certificate.fileUrl}
                      className="rounded border p-3"
                      onChange={(event) => updateCertificate(index, "fileUrl", event.target.value)}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className="font-medium">Issued date</span>
                    <input
                      type="date"
                      value={certificate.issuedDate}
                      className="rounded border p-3"
                      onChange={(event) => updateCertificate(index, "issuedDate", event.target.value)}
                    />
                  </label>
                  <div className="grid gap-2 md:col-span-2">
                    <span className="font-medium">Certificate image <span className="font-normal text-slate-500">(optional, JPEG/PNG/WebP, up to 2 MB)</span></span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingImage} className="rounded border bg-white p-3" onChange={(event) => uploadCertificateImage(event.target.files?.[0], index)} />
                    {uploadingImage && <span className="text-sm text-slate-600">Uploading image securely…</span>}
                    {certificate.imageUrl && <div className="flex items-center gap-3"><img src={certificate.imageUrl} alt="Certificate preview" className="h-20 rounded border bg-white object-contain" /><button type="button" className="text-sm font-semibold text-red-700" onClick={() => updateCertificate(index, "imageUrl", "")}>Remove image</button></div>}
                    <p className="text-sm text-slate-600">Add the credential link, such as a Coursera certificate URL. The image provides a visual copy to reviewers.</p>
                  </div>
                </div>
              ))}
            </div>
          </div>}

          {evidenceChoice === "project" &&
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-1">
              <span className="font-medium">GitHub repository link</span>
              <input required type="url" name="githubLink" placeholder="https://github.com/username/repository" value={formData.githubLink} className="rounded border p-3" onChange={handleChange} />
            </label>
            <label className="grid gap-1">
              <span className="font-medium">Live demo link</span>
              <input name="liveLink" value={formData.liveLink} className="rounded border p-3" onChange={handleChange} />
            </label>
          </div>}

          <label className="grid gap-1">
            <span className="font-medium">Visibility</span>
            <select name="visibility" value={formData.visibility} className="rounded border p-3" onChange={handleChange}>
              <option value="public">Public after verification</option>
              <option value="private">Private</option>
            </select>
          </label>

          <div className="grid gap-3 pt-2 md:grid-cols-3">
            <button disabled={saving || uploadingImage} className="rounded bg-slate-950 px-5 py-3 text-white disabled:opacity-60 md:col-span-1">
              {uploadingImage ? "Uploading image..." : saving ? "Submitting..." : "Submit evidence"}
            </button>
            <button className="rounded border border-slate-300 px-4 py-3" type="button" onClick={() => navigate(-1)}>
              Back
            </button>
            <Link className="rounded border border-slate-300 px-4 py-3 text-center" to="/dashboard">
              Dashboard
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default UploadProject;
