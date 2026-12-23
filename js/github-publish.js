'use strict';
/* ============================================================
   GITHUB-PUBLISH.JS — Publish portfolio data to GitHub
   Admin-only helper. Uses the GitHub REST Contents/Git APIs to:
     1. create (or reuse) a branch from the repo's default branch
     2. upload any locally-added images (data: URLs) as real files
        under assets/projects/uploads/
     3. commit data/projects.json pointing at those files
   SECURITY: the token is kept in sessionStorage only (cleared when
   the tab closes) and is never written to the repo or localStorage.
   Use a fine-grained token limited to this single repository with
   "Contents: read & write" permission.
   ============================================================ */

const AdminGitHub = (() => {
  const CFG_KEY   = 'abdelhakim_github_cfg_v1';        // repo + branch only (no secrets)
  const TOKEN_KEY = 'abdelhakim_github_token_session'; // sessionStorage only
  const DATA_PATH = 'data/projects.json';
  const IMG_DIR   = 'assets/projects/uploads';
  const API       = 'https://api.github.com';
  const REPO_RE   = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

  const DEFAULT_CFG = { repo: '', branch: 'portfolio-update' };

  const getCfg = () => {
    try {
      return { ...DEFAULT_CFG, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') };
    } catch (_) {
      return { ...DEFAULT_CFG };
    }
  };

  const saveCfg = (cfg) => {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (_) { /* ignore */ }
  };

  const getToken = () => {
    try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  };

  const setToken = (token) => {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch (_) { /* ignore */ }
  };

  // Small wrapper: returns { notFound: true } on 404, throws on other errors.
  const api = async (token, method, path, body) => {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (body) headers['Content-Type'] = 'application/json';

    const res = await fetch(API + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404) return { notFound: true };

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new Error('رمز GitHub غير صالح أو منتهي الصلاحية.');
      if (res.status === 403) throw new Error('الرمز لا يملك صلاحية الكتابة في المستودع (Contents: read & write).');
      throw new Error(`خطأ من GitHub (${res.status}): ${json.message || res.statusText}`);
    }
    return json;
  };

  // UTF-8 safe base64 (projects.json contains Arabic text)
  const utf8ToBase64 = (str) => {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  };

  const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');

  const putFile = async (token, repo, branch, path, base64, message) => {
    const current = await api(
      token, 'GET',
      `/repos/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`
    );
    const body = { message, content: base64, branch };
    if (!current.notFound && current.sha) body.sha = current.sha;
    return api(token, 'PUT', `/repos/${repo}/contents/${encodePath(path)}`, body);
  };

  // Creates the branch from the default branch if it does not exist yet.
  const ensureBranch = async (token, repo, branch) => {
    const info = await api(token, 'GET', `/repos/${repo}`);
    if (info.notFound) {
      throw new Error('المستودع غير موجود أو الرمز لا يملك صلاحية الوصول إليه.');
    }
    const base = info.default_branch;

    const existing = await api(token, 'GET', `/repos/${repo}/git/ref/heads/${encodePath(branch)}`);
    if (!existing.notFound) return base;

    const baseRef = await api(token, 'GET', `/repos/${repo}/git/ref/heads/${encodePath(base)}`);
    if (baseRef.notFound) {
      throw new Error('المستودع فارغ. ارفع ملفات الموقع إلى الفرع الرئيسي أولاً.');
    }
    await api(token, 'POST', `/repos/${repo}/git/refs`, {
      ref: `refs/heads/${branch}`,
      sha: baseRef.object.sha,
    });
    return base;
  };

  const EXT_BY_MIME = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };

  const isDataUrl = (s) => typeof s === 'string' && s.startsWith('data:');

  /**
   * Publishes projects to the given repo/branch.
   * Returns the list of projects with repo-relative image paths.
   */
  const publish = async ({ repo, branch, token, projects, onProgress = () => {} }) => {
    onProgress('التحقق من المستودع والفرع…');
    const base = await ensureBranch(token, repo, branch);

    const uploaded = new Map(); // dataUrl -> repo path (avoids uploading duplicates)
    const uploadImage = async (dataUrl, label) => {
      if (uploaded.has(dataUrl)) return uploaded.get(dataUrl);

      const m = /^data:(image\/[a-z+]+);base64,(.*)$/i.exec(dataUrl);
      if (!m) throw new Error('صيغة صورة غير مدعومة.');

      const ext = EXT_BY_MIME[m[1].toLowerCase()] || 'jpg';
      const safeLabel = String(label || 'image').replace(/[^A-Za-z0-9_-]/g, '-');
      const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const path = `${IMG_DIR}/${safeLabel}-${stamp}.${ext}`;

      onProgress(`رفع الصورة ${uploaded.size + 1}…`);
      await putFile(token, repo, branch, path, m[2], `Add portfolio image: ${path}`);
      uploaded.set(dataUrl, path);
      return path;
    };

    const out = [];
    for (const original of projects) {
      const p = JSON.parse(JSON.stringify(original));
      if (isDataUrl(p.cover)) p.cover = await uploadImage(p.cover, p.id);
      p.images = [];
      for (const im of original.images || []) {
        const src = isDataUrl(im.src) ? await uploadImage(im.src, p.id) : im.src;
        p.images.push({ ...im, src });
      }
      out.push(p);
    }

    const normalized = out.map((p, i) => ({ ...p, order: i + 1 }));
    onProgress('رفع data/projects.json…');
    const json = JSON.stringify(normalized, null, 2) + '\n';
    await putFile(
      token, repo, branch, DATA_PATH, utf8ToBase64(json),
      'Update portfolio projects from admin dashboard'
    );

    return { base, normalized, uploadedCount: uploaded.size };
  };

  return {
    REPO_RE,
    getCfg,
    saveCfg,
    getToken,
    setToken,
    publish,
    compareUrl: (repo, base, branch) => `https://github.com/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(branch)}`,
  };
})();

/* ── UI wiring (admin dashboard only) ───────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  const modal    = document.getElementById('githubModal');
  if (!modal) return;

  const form     = document.getElementById('githubForm');
  const errEl    = document.getElementById('githubError');
  const statusEl = document.getElementById('githubStatus');
  const repoIn   = document.getElementById('githubRepo');
  const branchIn = document.getElementById('githubBranch');
  const tokenIn  = document.getElementById('githubToken');
  const submitBtn = document.getElementById('btnGithubPublish');
  const linkEl   = document.getElementById('githubCompareLink');

  const showErr = (msg) => { errEl.textContent = msg; errEl.classList.add('show'); };

  const openModal = () => {
    const cfg = AdminGitHub.getCfg();
    repoIn.value   = cfg.repo;
    branchIn.value = cfg.branch;
    tokenIn.value  = '';
    tokenIn.placeholder = AdminGitHub.getToken()
      ? 'محفوظ لهذه الجلسة — اتركه فارغاً لاستخدامه'
      : 'github_pat_…';
    errEl.classList.remove('show');
    statusEl.textContent = '';
    linkEl.hidden = true;
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  document.getElementById('btnGithubOpen').addEventListener('click', openModal);

  document.getElementById('btnGithubForget').addEventListener('click', () => {
    AdminGitHub.setToken('');
    tokenIn.placeholder = 'github_pat_…';
    statusEl.textContent = 'تم مسح الرمز من هذه الجلسة.';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const repo = repoIn.value.trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '');
    const branch = branchIn.value.trim();
    const typedToken = tokenIn.value.trim();
    const token = typedToken || AdminGitHub.getToken();

    if (!AdminGitHub.REPO_RE.test(repo)) return showErr('أدخل المستودع بالصيغة owner/repo.');
    if (!branch || !/^[A-Za-z0-9._\/-]+$/.test(branch) || branch.includes('..')) {
      return showErr('اسم الفرع غير صالح.');
    }
    if (!token) return showErr('أدخل رمز GitHub للمتابعة.');

    errEl.classList.remove('show');
    AdminGitHub.saveCfg({ repo, branch });
    if (typedToken) AdminGitHub.setToken(typedToken); // this tab session only

    submitBtn.disabled = true;
    linkEl.hidden = true;
    statusEl.textContent = 'جارٍ النشر…';
    try {
      const res = await AdminGitHub.publish({
        repo,
        branch,
        token,
        projects: PortfolioStore.getAll(),
        onProgress: (msg) => { statusEl.textContent = msg; },
      });
      // Local copy now mirrors the published data (image paths, no base64).
      PortfolioStore.saveAll(res.normalized);
      document.dispatchEvent(new CustomEvent('portfolio:published'));
      statusEl.textContent = `تم النشر على الفرع "${branch}" — صور جديدة: ${res.uploadedCount}. افتح الفرع لمراجعته ثم ادمجه في الفرع الرئيسي.`;
      linkEl.href = AdminGitHub.compareUrl(repo, res.base, branch);
      linkEl.hidden = false;
    } catch (err) {
      statusEl.textContent = '';
      showErr(err && err.message ? err.message : 'تعذّر النشر إلى GitHub.');
    } finally {
      submitBtn.disabled = false;
    }
  });
});
