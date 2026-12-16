import jwt from 'jsonwebtoken';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptSecret, encryptSecret } from '../utils/secret.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';

const GITHUB_API = 'https://api.github.com';

export function parseRepoSlug(raw) {
  const input = String(raw || '').trim();
  if (!input) return '';
  let slug = input
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^git@github\.com:/i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = slug.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  if (parts[0] === '.' || parts[0] === '..' || parts[1] === '.' || parts[1] === '..') return '';
  slug = `${parts[0]}/${parts[1]}`;
  return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(slug) ? slug : '';
}

function isOAuthConfigured() {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
}

function getCallbackUrl() {
  return process.env.GITHUB_CALLBACK_URL || `http://localhost:${process.env.PORT || 5000}/api/github/callback`;
}

function getClientOrigin() {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');
}

function safeReturnPath(raw) {
  const value = String(raw || '/github').trim();
  return value.startsWith('/') && !value.startsWith('//') ? value : '/github';
}

function relativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

async function githubFetch(url, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Tusk-App',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message || `GitHub API error (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const getConnectUrl = asyncHandler(async (req, res) => {
  if (!isOAuthConfigured()) {
    throw new AppError(
      'GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to backend/.env.',
      503,
    );
  }
  const returnTo = safeReturnPath(req.query.returnTo);
  const state = jwt.sign(
    { sub: req.user._id.toString(), purpose: 'github-oauth', returnTo },
    process.env.JWT_SECRET,
    { expiresIn: '10m' },
  );

  const params = new URLSearchParams({
    client_id: process.env.GITHUB_CLIENT_ID,
    redirect_uri: getCallbackUrl(),
    scope: 'repo read:user',
    state,
  });

  res.json({ url: `https://github.com/login/oauth/authorize?${params.toString()}` });
});

export const oauthCallback = asyncHandler(async (req, res) => {
  const origin = getClientOrigin();
  const { code, state, error: oauthError } = req.query;

  let payload;
  try {
    payload = jwt.verify(String(state || ''), process.env.JWT_SECRET);
  } catch {
    return res.redirect(`${origin}/github?github=error&reason=invalid_state`);
  }

  const returnTo = safeReturnPath(payload?.returnTo);
  if (payload?.purpose !== 'github-oauth' || !payload?.sub) {
    return res.redirect(`${origin}${returnTo}?github=error&reason=invalid_state`);
  }
  if (oauthError || !code) {
    return res.redirect(`${origin}${returnTo}?github=error&reason=${encodeURIComponent(String(oauthError || 'cancelled'))}`);
  }

  try {
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code: String(code),
        redirect_uri: getCallbackUrl(),
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenData?.access_token) {
      return res.redirect(`${origin}${returnTo}?github=error&reason=token_exchange_failed`);
    }

    const ghUser = await githubFetch(`${GITHUB_API}/user`, tokenData.access_token);
    await User.findByIdAndUpdate(payload.sub, {
      githubUsername: ghUser.login || '',
      githubAccessToken: encryptSecret(tokenData.access_token),
    });

    return res.redirect(`${origin}${returnTo}?github=connected`);
  } catch {
    return res.redirect(`${origin}${returnTo}?github=error&reason=github_api_failed`);
  }
});

export const disconnect = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, {
    githubUsername: '',
    githubAccessToken: '',
  });
  res.json({ ok: true });
});

export const listRepos = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+githubAccessToken');
  const token = decryptSecret(user?.githubAccessToken);
  if (!token) {
    throw new AppError('Connect your GitHub account first to browse repositories.', 400);
  }

  const page = Math.min(20, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
  const raw = await githubFetch(
    `${GITHUB_API}/user/repos?affiliation=owner,collaborator,organization_member&visibility=all&sort=updated&per_page=100&page=${page}`,
    token,
  );
  const myLogin = (user.githubUsername || '').toLowerCase();
  const repos = (Array.isArray(raw) ? raw : []).map((repo) => ({
    fullName: repo.full_name,
    description: repo.description || '',
    defaultBranch: repo.default_branch || 'main',
    private: Boolean(repo.private),
    language: repo.language || 'Unknown',
    isCollaborator: Boolean(myLogin && repo.owner?.login && repo.owner.login.toLowerCase() !== myLogin),
    updatedAt: repo.updated_at,
  }));

  res.json({ repos, page, hasMore: repos.length === 100 });
});

export const getActivity = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+githubAccessToken');
  const token = decryptSecret(user?.githubAccessToken);

  const filter = { owner: req.user._id };
  if (req.query.projectId) filter._id = req.query.projectId;
  const projects = await Project.find(filter).sort({ updatedAt: -1 });

  const repos = await Promise.all(
    projects
      .filter((p) => parseRepoSlug(p.repoUrl))
      .map(async (project) => {
        const slug = parseRepoSlug(project.repoUrl);
        try {
          const [repoInfo, commitsRaw, pullsRaw, issuesRaw] = await Promise.all([
            githubFetch(`${GITHUB_API}/repos/${slug}`, token),
            githubFetch(`${GITHUB_API}/repos/${slug}/commits?per_page=15`, token),
            githubFetch(`${GITHUB_API}/repos/${slug}/pulls?state=all&per_page=15`, token),
            githubFetch(`${GITHUB_API}/repos/${slug}/issues?state=all&per_page=20`, token),
          ]);

          const commits = (Array.isArray(commitsRaw) ? commitsRaw : []).map((c) => ({
            sha: String(c.sha || '').slice(0, 7),
            message: String(c.commit?.message || '').split('\n')[0],
            author: c.author?.login || c.commit?.author?.name || 'unknown',
            stats: c.commit?.author?.date ? new Date(c.commit.author.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '',
            time: relativeTime(c.commit?.author?.date),
            url: c.html_url || '',
          }));

          const pulls = (Array.isArray(pullsRaw) ? pullsRaw : []).map((pr) => ({
            number: pr.number,
            title: pr.title,
            branch: pr.head?.ref || 'main',
            author: pr.user?.login || 'unknown',
            stats: pr.draft ? 'Draft' : pr.base?.ref ? `→ ${pr.base.ref}` : '',
            state: pr.merged_at ? 'Merged' : pr.state === 'open' ? 'Open' : 'Closed',
            checks: pr.merged_at || pr.state === 'open' ? 'Passing' : 'Closed',
            updated: relativeTime(pr.updated_at),
            url: pr.html_url || '',
          }));

          const issues = (Array.isArray(issuesRaw) ? issuesRaw : [])
            .filter((item) => !item.pull_request)
            .map((issue) => ({
              number: issue.number,
              title: issue.title,
              author: issue.user?.login || 'unknown',
              state: issue.state === 'open' ? 'Open' : 'Closed',
              labels: (issue.labels || []).map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean),
              updated: relativeTime(issue.updated_at),
              url: issue.html_url || '',
            }));

          return {
            projectId: project._id.toString(),
            name: slug,
            branch: repoInfo?.default_branch || 'main',
            language: repoInfo?.language || 'Code',
            private: Boolean(repoInfo?.private),
            commits,
            pulls,
            issues,
            error: null,
          };
        } catch (err) {
          return {
            projectId: project._id.toString(),
            name: slug,
            branch: 'main',
            language: 'Unknown',
            private: false,
            commits: [],
            pulls: [],
            issues: [],
            error: err.status === 404 && !token
              ? 'Repository not found or private — connect your GitHub account to access private repos.'
              : err.message,
          };
        }
      }),
  );

  res.json({
    githubConnected: Boolean(user?.githubUsername && token),
    githubUsername: user?.githubUsername || '',
    oauthConfigured: isOAuthConfigured(),
    repos,
  });
});
