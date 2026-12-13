import axios from "axios";

/**
 * Extract owner and repo name from a GitHub URL
 * @param {string} url GitHub URL
 * @returns {{owner: string, repo: string} | null}
 */
export const parseGithubUrl = (url) => {
  try {
    const parsedUrl = new URL(String(url || "").trim());
    const hostname = parsedUrl.hostname.toLowerCase();
    const pathParts = parsedUrl.pathname.split("/").filter(Boolean);

    if (!["github.com", "www.github.com"].includes(hostname) || pathParts.length < 2) {
      return null;
    }

    const [owner, rawRepo] = pathParts;
    const repo = rawRepo.replace(/\.git$/, "");
    if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
      return null;
    }

    return { owner, repo };
  } catch {
    return null;
  }
};

const githubRequest = (url, token = null) =>
  axios.get(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    timeout: 8000,
    maxContentLength: 1_000_000,
  });

/**
 * Fetch repository metadata from GitHub API
 * @param {string} owner Repository owner
 * @param {string} repo Repository name
 * @param {string} token GitHub personal access token (optional)
 * @returns {Promise<Object>}
 */
// Canonical key used for duplicate-repository detection across students.
export const repoKeyFromUrl = (url) => {
  const parsed = parseGithubUrl(url);
  return parsed ? `${parsed.owner}/${parsed.repo}`.toLowerCase() : undefined;
};

// Pull "username" from https://github.com/username (profile) or a repo URL.
export const githubUsernameFromUrl = (url) => {
  try {
    const parsed = new URL(String(url || "").trim());
    if (!["github.com", "www.github.com"].includes(parsed.hostname.toLowerCase())) return "";
    return (parsed.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
  } catch {
    return "";
  }
};

export const fetchRepoMetadata = async (owner, repo, token = null) => {
  const { data } = await githubRequest(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, token);
  return {
    name: data.name,
    owner: data.owner?.login,
    fork: Boolean(data.fork),
    archived: Boolean(data.archived),
    pushed_at: data.pushed_at,
    description: data.description,
    stars: data.stargazers_count,
    forks: data.forks_count,
    language: data.language,
    languages_url: data.languages_url,
    updated_at: data.updated_at,
    created_at: data.created_at,
    license: data.license?.name,
    topics: data.topics,
  };
};

/**
 * Fetch repository languages from GitHub API
 * @param {string} languagesUrl URL to fetch languages
 * @param {string} token GitHub personal access token (optional)
 * @returns {Promise<Object>}
 */
export const fetchRepoLanguages = async (languagesUrl, token = null) => {
  if (!String(languagesUrl || "").startsWith("https://api.github.com/")) return {};
  const { data } = await githubRequest(languagesUrl, token);
  return data;
};

/**
 * Fetch repository activity (commits) from GitHub API
 * @param {string} owner Repository owner
 * @param {string} repo Repository name
 * @param {string} token GitHub personal access token (optional)
 * @returns {Promise<Array>}
 */
export const fetchRepoActivity = async (owner, repo, token = null) => {
  const { data } = await githubRequest(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?per_page=10`, token);
  return data.map((commit) => ({
    sha: commit.sha,
    author: commit.commit.author.name,
    date: commit.commit.author.date,
    message: commit.commit.message,
  }));
};

/**
 * Analyze a GitHub repository and return summary data
 * @param {string} url GitHub repository URL
 * @returns {Promise<Object>}
 */
export const analyzeGithubRepo = async (url) => {
  const parsed = parseGithubUrl(url);
  if (!parsed) return null;

  try {
    const { owner, repo } = parsed;
    const token = process.env.GITHUB_TOKEN || null;
    const metadata = await fetchRepoMetadata(owner, repo, token);
    const languages = await fetchRepoLanguages(metadata.languages_url, token);
    const activity = await fetchRepoActivity(owner, repo, token);

    return {
      metadata,
      languages,
      activity,
      analyzedAt: new Date(),
    };
  } catch (error) {
    console.error(JSON.stringify({ level: "warn", context: "github", message: error.message }));
    return null;
  }
};
