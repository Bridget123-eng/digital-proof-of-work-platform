// Allow-listed public view models (guide 3.4.1): public pages never receive the raw DB object.
export const toPublicAnalysis = (analysis) =>
  analysis
    ? {
        score: analysis.score,
        summary: analysis.summary,
        strengths: analysis.strengths || [],
        components: (analysis.components || []).map(({ key, label, weight, score, points }) => ({ key, label, weight, score, points })),
        method: analysis.method,
        version: analysis.version,
      }
    : null;

export const toPublicCertificate = (certificate) => ({
  title: certificate.title,
  issuedBy: certificate.issuedBy,
  issuedDate: certificate.issuedDate,
  fileUrl: certificate.fileUrl,
  imageUrl: certificate.imageUrl,
  verificationStatus: certificate.verificationStatus || "verified",
});

export const toPublicGithubData = (githubData) =>
  githubData
    ? {
        metadata: {
          name: githubData.metadata?.name,
          description: githubData.metadata?.description,
          stars: githubData.metadata?.stars,
          forks: githubData.metadata?.forks,
          language: githubData.metadata?.language,
          updated_at: githubData.metadata?.updated_at,
          license: githubData.metadata?.license,
          topics: githubData.metadata?.topics || [],
        },
        languages: githubData.languages || {},
        activity: (githubData.activity || []).slice(0, 5).map(({ date, message }) => ({
          date,
          message: String(message || "").split("\n")[0].slice(0, 120),
        })),
        analyzedAt: githubData.analyzedAt,
      }
    : null;
