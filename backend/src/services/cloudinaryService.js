import crypto from "node:crypto";

const getCloudinaryConfig = () => ({
  cloudName: String(process.env.CLOUDINARY_CLOUD_NAME || "").trim(),
  apiKey: String(process.env.CLOUDINARY_API_KEY || "").trim(),
  apiSecret: String(process.env.CLOUDINARY_API_SECRET || "").trim(),
});

export const isCloudinaryConfigured = () => Object.values(getCloudinaryConfig()).every(Boolean);

export const uploadCertificateImageToCloudinary = async (buffer, mimeType) => {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Certificate image uploads are not configured. Set the Cloudinary credentials on the backend.");

  const timestamp = String(Math.floor(Date.now() / 1000));
  const folder = "workcreda/certificates";
  const signatureBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(signatureBase).digest("hex");
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), `certificate.${mimeType.split("/")[1]}`);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("folder", folder);
  form.append("signature", signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.secure_url) {
    throw new Error(payload.error?.message || "The certificate image could not be stored.");
  }
  return payload.secure_url;
};
