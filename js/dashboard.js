'use strict';
/* ============================================================
   DASHBOARD.JS — Portfolio dashboard (login, projects, images)
   Uses PortfolioStore for data and AdminGitHub (github-publish.js)
   for publishing to GitHub.
   ============================================================ */

const Dashboard = (() => {
  // SHA-256 of the dashboard password (the plain password is not stored here)
  const PASS_HASH = 'a93a417a4c23cbea0d9ef7985cd2d3c8f1b05323bd71f8c28af21a0904188cec';
  const AUTH_KEY  = 'pf_dashboard_authed';

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  let projects = [];
  let editingId = null;   // null = new project
  let gallery = [];       // [{ src, alt }]
  let cover = '';

  // ── Helpers ──
  const toast = (msg) => {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  };

  const openModal = (id) => {
    $(id).classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = (id) => {
    $(id).classList.remove('open');
    if (!document.querySelector('.modal.open')) document.body.style.overflow = '';
  };

  const sha256 = async (text) => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  // ── Login ──
  const showApp = () => {
    $('login').classList.add('hidden');
    $('app').classList.remove('hidden');
    render();
  };

  const showLogin = () => {
    $('app').classList.add('hidden');
    $('login').classList.remove('hidden');
  };

  const isAuthed = () => {
    try { return sessionStorage.getItem(AUTH_KEY) === '1'; } catch (_) { return false; }
  };

  // ── Project list ──
  const render = () => {
    projects = PortfolioStore.getAll();
    $('count').textContent = `${projects.length} مشروع`;
    const list = $('list');
    if (!projects.length) {
      list.innerHTML = '<p class="hint">لا توجد مشاريع بعد. اضغط "+ مشروع جديد".</p>';
      return;
    }
    list.innerHTML = projects.map((p, i) => `
      <article class="card">
        <img class="thumb" src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy" />
        <div class="body">
          <h3>${esc(p.title)}</h3>
          <div class="meta">${(p.images || []).length} صورة · ${esc((p.categories || []).join(' · '))}</div>
          <div class="row">
            <button class="btn btn-small" type="button" data-act="edit" data-id="${esc(p.id)}">تعديل الصور</button>
            <button class="btn btn-small" type="button" data-act="up" data-id="${esc(p.id)}" ${i === 0 ? 'disabled' : ''} title="تحريك لأعلى">▲</button>
            <button class="btn btn-small" type="button" data-act="down" data-id="${esc(p.id)}" ${i === projects.length - 1 ? 'disabled' : ''} title="تحريك لأسفل">▼</button>
            <button class="btn btn-small btn-danger" type="button" data-act="del" data-id="${esc(p.id)}">حذف</button>
          </div>
        </div>
      </article>`).join('');
  };

  // ── Editor ──
  const renderGallery = () => {
    const box = $('gallery');
    if (!gallery.length) {
      box.innerHTML = '<p class="hint">لا توجد صور بعد.</p>';
      return;
    }
    box.innerHTML = gallery.map((im, i) => `
      <div class="gitem ${im.src === cover ? 'is-cover' : ''}">
        <img src="${esc(im.src)}" alt="${esc(im.alt || '')}" />
        <div class="tools">
          ${im.src === cover ? '<span class="badge">الغلاف</span>' : `<button class="btn btn-small" type="button" data-g="cover" data-i="${i}">غلاف</button>`}
          <button class="btn btn-small" type="button" data-g="left" data-i="${i}" ${i === 0 ? 'disabled' : ''}>◀</button>
          <button class="btn btn-small" type="button" data-g="right" data-i="${i}" ${i === gallery.length - 1 ? 'disabled' : ''}>▶</button>
          <button class="btn btn-small btn-danger" type="button" data-g="remove" data-i="${i}">حذف</button>
        </div>
      </div>`).join('');
  };

  const renderCategories = (selected) => {
    $('fCats').innerHTML = PortfolioStore.CATEGORIES.map((c) => `
      <label><input type="checkbox" value="${esc(c.id)}" ${selected.includes(c.id) ? 'checked' : ''} /> ${esc(c.label)}</label>
    `).join('');
  };

  const openEditor = (id = null) => {
    editingId = id;
    const p = id ? PortfolioStore.getById(id) : null;
    $('editorTitle').textContent = p ? 'تعديل المشروع' : 'مشروع جديد';
    $('fTitle').value = p ? p.title : '';
    $('fEyebrow').value = p ? p.eyebrow : '';
    $('fDesc').value = p ? p.description : '';
    $('fLink').value = p ? p.link : '';
    $('fPath').value = '';
    $('fFiles').value = '';
    $('editorErr').textContent = '';
    renderCategories(p ? p.categories : ['branding']);
    gallery = p ? (p.images || []).map((im) => ({ ...im })) : [];
    cover = p ? p.cover : '';
    if (!cover && gallery.length) cover = gallery[0].src;
    renderGallery();
    openModal('editor');
  };

  const addImage = (src, alt) => {
    if (!src) return;
    if (gallery.some((g) => g.src === src)) {
      toast('هذه الصورة موجودة بالفعل.');
      return;
    }
    gallery.push({ src, alt: $('fTitle').value.trim() || 'Project image' });
    if (!cover) cover = src;
    renderGallery();
  };

  const saveProject = () => {
    const errEl = $('editorErr');
    const title = $('fTitle').value.trim();
    const desc = $('fDesc').value.trim();
    const link = $('fLink').value.trim();
    const cats = Array.from(document.querySelectorAll('#fCats input:checked')).map((i) => i.value);

    if (!title) return (errEl.textContent = 'أدخل عنوان المشروع.');
    if (!cats.length) return (errEl.textContent = 'اختر قسماً واحداً على الأقل.');
    if (!desc) return (errEl.textContent = 'أدخل وصفاً للمشروع.');
    if (!gallery.length) return (errEl.textContent = 'أضف صورة واحدة على الأقل.');
    if (link && !/^https?:\/\//i.test(link)) return (errEl.textContent = 'الرابط يجب أن يبدأ بـ https://');

    const coverSrc = gallery.some((g) => g.src === cover) ? cover : gallery[0].src;
    const payload = {
      title,
      eyebrow: $('fEyebrow').value.trim() || PortfolioStore.buildDefaultEyebrow(cats),
      categories: cats,
      description: desc,
      link,
      cover: coverSrc,
      images: gallery.map((g) => ({ src: g.src, alt: g.alt || title })),
    };

    const res = editingId ? PortfolioStore.update(editingId, payload) : PortfolioStore.create(payload);
    if (!res.ok) return (errEl.textContent = res.error || 'تعذّر الحفظ.');

    closeModal('editor');
    render();
    toast(editingId ? 'تم تحديث المشروع.' : 'تمت إضافة المشروع.');
  };

  // ── Wiring ──
  const wire = () => {
    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const ok = (await sha256($('pw').value)) === PASS_HASH;
        if (!ok) {
          $('loginErr').textContent = 'كلمة المرور غير صحيحة.';
          return;
        }
        try { sessionStorage.setItem(AUTH_KEY, '1'); } catch (_) {}
        $('loginErr').textContent = '';
        $('pw').value = '';
        showApp();
      } catch (err) {
        $('loginErr').textContent = 'تعذّر التحقق. افتح الصفحة عبر https.';
      }
    });

    $('btnLogout').addEventListener('click', () => {
      try { sessionStorage.removeItem(AUTH_KEY); } catch (_) {}
      showLogin();
    });

    $('btnNew').addEventListener('click', () => openEditor(null));

    $('list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      const act = btn.dataset.act;
      if (act === 'edit') return openEditor(id);
      if (act === 'up' || act === 'down') {
        PortfolioStore.move(id, act === 'up' ? -1 : 1);
        return render();
      }
      if (act === 'del') {
        const p = PortfolioStore.getById(id);
        if (!p || !confirm(`حذف المشروع "${p.title}"؟`)) return;
        PortfolioStore.remove(id);
        render();
        toast('تم حذف المشروع.');
      }
    });

    $('fFiles').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      for (const file of files) {
        try {
          const img = await PortfolioStore.processGalleryImage(file);
          addImage(img.dataUrl || img, $('fTitle').value.trim());
        } catch (err) {
          $('editorErr').textContent = 'تعذّر قراءة إحدى الصور.';
        }
      }
      e.target.value = '';
    });

    $('btnAddPath').addEventListener('click', () => {
      const path = $('fPath').value.trim();
      if (!path) return;
      addImage(path, $('fTitle').value.trim());
      $('fPath').value = '';
    });

    $('gallery').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-g]');
      if (!btn) return;
      const i = parseInt(btn.dataset.i, 10);
      const act = btn.dataset.g;
      if (act === 'cover') cover = gallery[i].src;
      if (act === 'remove') {
        if (gallery[i].src === cover) cover = '';
        gallery.splice(i, 1);
        if (!cover && gallery.length) cover = gallery[0].src;
      }
      if (act === 'left' && i > 0) [gallery[i - 1], gallery[i]] = [gallery[i], gallery[i - 1]];
      if (act === 'right' && i < gallery.length - 1) [gallery[i + 1], gallery[i]] = [gallery[i], gallery[i + 1]];
      renderGallery();
    });

    $('btnSave').addEventListener('click', saveProject);

    document.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => closeModal(el.dataset.close));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') document.querySelectorAll('.modal.open').forEach((m) => closeModal(m.id));
    });

    document.addEventListener('portfolio:published', render);
  };

  const init = () => {
    wire();
    if (isAuthed()) showApp();
    else showLogin();
  };

  return { init };
})();

document.addEventListener('DOMContentLoaded', Dashboard.init);
