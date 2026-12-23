'use strict';
/* ============================================================
   MAIN.JS — Abdelhakim Portfolio
   Theme · Navigation · Scroll Reveal · Portfolio · Lightbox · Contact
   ============================================================ */

const escapeHTML = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// ══════════════════════════════════════
// THEME MANAGER
// ══════════════════════════════════════
const ThemeManager = (() => {
  const root = document.documentElement;
  const btn  = document.getElementById('themeBtn');
  const icon = document.getElementById('themeIcon');
  const KEY  = 'abdelhakim-theme';

  const apply = (theme) => {
    root.setAttribute('data-theme', theme);
    if (icon) icon.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
    if (btn)  btn.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
    try { localStorage.setItem(KEY, theme); } catch (_) {}
  };

  const init = () => {
    let saved;
    try { saved = localStorage.getItem(KEY); } catch (_) {}
    const pref = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    apply(saved || pref);

    if (btn) {
      btn.addEventListener('click', () => {
        apply(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
      });
    }
  };

  return { init };
})();

// ══════════════════════════════════════
// SCROLL PROGRESS
// ══════════════════════════════════════
const ScrollProgress = (() => {
  const bar = document.getElementById('scrollBar');

  const update = () => {
    if (!bar) return;
    const { scrollTop, scrollHeight, clientHeight } = document.documentElement;
    const pct = scrollHeight > clientHeight ? (scrollTop / (scrollHeight - clientHeight)) * 100 : 0;
    bar.style.width = `${Math.min(pct, 100)}%`;
  };

  const init = () => {
    window.addEventListener('scroll', update, { passive: true });
    update();
  };

  return { init };
})();

// ══════════════════════════════════════
// NAVIGATION
// ══════════════════════════════════════
let drawerOpen = false;

const closeDrawer = () => {
  const drawer  = document.getElementById('navDrawer');
  const menuBtn = document.getElementById('menuBtn');
  if (!drawer || !menuBtn) return;
  drawer.classList.remove('open');
  menuBtn.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
  drawerOpen = false;
};

const Navigation = (() => {
  const nav      = document.getElementById('mainNav');
  const menuBtn  = document.getElementById('menuBtn');
  const drawer   = document.getElementById('navDrawer');
  const scrim    = document.getElementById('drawerScrim');
  const sections = Array.from(document.querySelectorAll('section[id]'));
  const links    = document.querySelectorAll('.nav-link');

  const setActive = () => {
    let current = '';
    sections.forEach(s => {
      if (s.getBoundingClientRect().top <= 130) current = s.id;
    });
    links.forEach(l => l.classList.toggle('active', l.dataset.target === current));
  };

  const scrollTo = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const openDrawer = () => {
    drawer.classList.add('open');
    menuBtn.classList.add('open');
    menuBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    drawerOpen = true;
  };

  const init = () => {
    window.addEventListener('scroll', () => {
      nav.classList.toggle('scrolled', window.scrollY > 48);
      setActive();
    }, { passive: true });

    nav.classList.toggle('scrolled', window.scrollY > 48);
    setActive();

    document.querySelectorAll('[data-target]').forEach(el => {
      el.addEventListener('click', () => {
        scrollTo(el.dataset.target);
        if (drawerOpen) closeDrawer();
      });
    });

    menuBtn.addEventListener('click', () => drawerOpen ? closeDrawer() : openDrawer());
    scrim.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && drawerOpen) closeDrawer();
    });
  };

  return { init };
})();

// ══════════════════════════════════════
// SCROLL REVEAL
// ══════════════════════════════════════
const ScrollReveal = (() => {
  const init = () => {
    const els = document.querySelectorAll('.reveal');

    if (!('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('visible'));
      return;
    }

    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -48px 0px' });

    els.forEach(el => obs.observe(el));

    setTimeout(() => {
      els.forEach(el => {
        if (el.getBoundingClientRect().top < window.innerHeight * 0.9) {
          el.classList.add('visible');
        }
      });
    }, 80);
  };

  return { init };
})();

// ══════════════════════════════════════
// PORTFOLIO RENDERER & FILTER
// ══════════════════════════════════════
const PortfolioManager = (() => {
  const grid      = document.getElementById('portfolioGrid');
  const filterBar = document.getElementById('portfolioFilter');
  let projects    = [];
  let activeCat   = 'all';

  const getCategoryCount = (catId) => {
    if (catId === 'all') return projects.length;
    return projects.filter(p => p.categories.includes(catId)).length;
  };

  const renderFilterTabs = () => {
    if (!filterBar) return;
    const tabs = [
      { id: 'all', label: 'All Projects' },
      ...PortfolioStore.CATEGORIES.map(c => ({ id: c.id, label: c.label })),
    ];

    filterBar.innerHTML = tabs.map(t => {
      const isActive = activeCat === t.id;
      const count = getCategoryCount(t.id);
      return `
        <button
          class="chip chip-filter${isActive ? ' active' : ''}"
          role="tab"
          aria-selected="${isActive}"
          data-filter="${escapeHTML(t.id)}"
        >
          <span>${escapeHTML(t.label)}</span>
          <span class="chip-count">(${count})</span>
        </button>
      `;
    }).join('');

    filterBar.querySelectorAll('[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.filter;
        applyFilter();
      });
    });
  };

  const applyFilter = () => {
    if (!filterBar || !grid) return;
    filterBar.querySelectorAll('[data-filter]').forEach(btn => {
      const isActive = btn.dataset.filter === activeCat;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    const cards = grid.querySelectorAll('.project-card');
    let visibleIdx = 0;

    cards.forEach(card => {
      const cats = (card.dataset.categories || '').split(',').filter(Boolean);
      const show = activeCat === 'all' || cats.includes(activeCat);

      card.classList.remove('is-entering');
      if (show) {
        card.classList.remove('is-hidden');
        card.style.animationDelay = `${Math.min(visibleIdx * 45, 280)}ms`;
        void card.offsetWidth; // restart keyframe cleanly
        card.classList.add('is-entering');
        visibleIdx++;
      } else {
        card.classList.add('is-hidden');
      }
    });

    const emptyEl = grid.querySelector('.portfolio-empty');
    if (emptyEl) emptyEl.hidden = visibleIdx > 0;
  };

  const renderCards = () => {
    if (!grid) return;
    const cardsHtml = projects.map((proj) => {
      const coverSrc = proj.cover || proj.images?.[0]?.src || '';
      const imgCount = proj.images?.length || (coverSrc ? 1 : 0);
      const catsAttr = proj.categories.join(',');

      return `
        <article
          class="project-card"
          data-categories="${escapeHTML(catsAttr)}"
          data-project="${escapeHTML(proj.id)}"
          tabindex="0"
          role="button"
          aria-label="View ${escapeHTML(proj.title)} project"
        >
          <div class="project-thumb-wrap">
            <img
              src="${escapeHTML(coverSrc)}"
              alt="${escapeHTML(proj.title)}"
              class="project-thumb"
              loading="lazy"
            />
            ${imgCount > 1 ? `
              <span class="project-badge-count" aria-label="${imgCount} images">
                <span class="icon" style="font-size:0.875rem;">photo_library</span>
                ${imgCount}
              </span>
            ` : ''}
            <div class="project-hover" aria-hidden="true">
              <span class="project-hover-cta">
                View Project <span class="icon">arrow_forward</span>
              </span>
            </div>
          </div>
          <div class="project-info">
            <div class="project-cat" dir="auto">${escapeHTML(proj.eyebrow)}</div>
            <h3 class="project-name" dir="auto">${escapeHTML(proj.title)}</h3>
            <p class="project-desc" dir="auto">${escapeHTML(proj.description)}</p>
          </div>
        </article>
      `;
    }).join('');

    const emptyHtml = `
      <div class="portfolio-empty" hidden>
        <span class="icon" style="font-size:2rem; opacity:.5; margin-bottom:8px;">folder_open</span>
        <p>No projects found in this category yet.</p>
      </div>
    `;

    grid.innerHTML = cardsHtml + emptyHtml;

    grid.querySelectorAll('.project-card[data-project]').forEach(card => {
      card.addEventListener('click', () => Lightbox.open(card.dataset.project));
      card.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          Lightbox.open(card.dataset.project);
        }
      });
    });

    applyFilter();
  };

  const refresh = () => {
    projects = PortfolioStore.getAll();
    renderFilterTabs();
    renderCards();
  };

  const getProject = (id) => projects.find(p => p.id === id) || null;

  const getVisibleProjects = () => {
    if (activeCat === 'all') return projects;
    return projects.filter(p => p.categories.includes(activeCat));
  };

  const init = async () => {
    projects = await PortfolioStore.hydrateFromJsonIfEmpty();
    renderFilterTabs();
    renderCards();

    // Live sync when changes are saved in Admin Dashboard in another tab
    window.addEventListener('storage', (e) => {
      if (e.key === PortfolioStore.STORAGE_KEY) {
        refresh();
      }
    });
  };

  return { init, refresh, getProject, getVisibleProjects };
})();

// ══════════════════════════════════════
// LIGHTBOX
// ══════════════════════════════════════
const Lightbox = (() => {
  const lb         = document.getElementById('lightbox');
  const panel      = document.getElementById('lbPanel');
  const scrim      = document.getElementById('lbScrim');
  const closeB     = document.getElementById('lbClose');
  const viewer     = document.getElementById('lbViewer');
  const img        = document.getElementById('lbImg');
  const title      = document.getElementById('lbTitle');
  const eye        = document.getElementById('lbEyebrow');
  const desc       = document.getElementById('lbDesc');
  const catsEl     = document.getElementById('lbCats');
  const linkEl     = document.getElementById('lbLink');
  const counter    = document.getElementById('lbCounter');
  const dimsEl     = document.getElementById('lbDims');
  const thumbsWrap = document.getElementById('lbThumbsWrap');
  const thumbs     = document.getElementById('lbThumbs');
  const prev       = document.getElementById('lbPrev');
  const next       = document.getElementById('lbNext');
  const zoomBtn    = document.getElementById('lbZoomBtn');
  const zoomIcon   = document.getElementById('lbZoomIcon');
  const zoomLabel  = document.getElementById('lbZoomLabel');
  const infoBtn    = document.getElementById('lbInfoBtn');
  const miniTitle  = document.getElementById('lbMiniTitle');
  const miniCat    = document.getElementById('lbMiniCat');
  const prevProjB  = document.getElementById('lbPrevProj');
  const nextProjB  = document.getElementById('lbNextProj');

  let project   = null;
  let gallery   = [];
  let idx       = 0;
  let zoomed    = false;
  let lastFocus = null;

  const setZoom = (state) => {
    zoomed = Boolean(state);
    if (viewer) {
      viewer.classList.toggle('is-zoomed', zoomed);
      viewer.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
    if (zoomBtn) zoomBtn.classList.toggle('active', zoomed);
    if (zoomIcon) zoomIcon.textContent = zoomed ? 'zoom_out' : 'zoom_in';
    if (zoomLabel) zoomLabel.textContent = zoomed ? 'Fit' : 'Zoom';
  };

  const toggleSidebar = (forceState) => {
    if (!panel || !infoBtn) return;
    const collapsed = typeof forceState === 'boolean'
      ? forceState
      : !panel.classList.contains('sidebar-collapsed');
    panel.classList.toggle('sidebar-collapsed', collapsed);
    infoBtn.classList.toggle('active', !collapsed);
    infoBtn.setAttribute('aria-expanded', String(!collapsed));
  };

  const updateDimensionsBadge = (w, h) => {
    if (!dimsEl) return;
    if (w && h) {
      dimsEl.textContent = `${w} × ${h}`;
      dimsEl.hidden = false;
    } else {
      dimsEl.hidden = true;
    }
  };

  const setImage = (i) => {
    if (!gallery.length) return;
    idx = (i + gallery.length) % gallery.length;
    const { src, alt } = gallery[idx];

    setZoom(false);
    img.classList.add('loading');

    const tmp = new Image();
    tmp.onload = () => {
      img.src = src;
      img.alt = alt;
      img.classList.remove('loading');
      updateDimensionsBadge(tmp.naturalWidth, tmp.naturalHeight);
    };
    tmp.onerror = () => {
      img.src = src;
      img.alt = alt;
      img.classList.remove('loading');
      updateDimensionsBadge(0, 0);
    };
    tmp.src = src;

    if (counter) {
      counter.hidden = gallery.length <= 1;
      counter.textContent = `${idx + 1} / ${gallery.length}`;
    }

    document.querySelectorAll('.lightbox-thumb').forEach((t, j) => {
      t.classList.toggle('active', j === idx);
      if (j === idx) t.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    });
  };

  const stepProject = (delta) => {
    if (!project) return;
    const list = PortfolioManager.getVisibleProjects();
    if (list.length <= 1) return;
    const cur = list.findIndex(p => p.id === project.id);
    if (cur === -1) return;
    const nextIdx = (cur + delta + list.length) % list.length;
    open(list[nextIdx].id, true);
  };

  const open = (projectId, preserveFocus = false) => {
    project = PortfolioManager.getProject(projectId) || PortfolioStore.getById(projectId);
    if (!project) return;

    gallery = (project.images && project.images.length)
      ? project.images
      : (project.cover ? [{ src: project.cover, alt: project.title }] : []);

    if (!gallery.length) return;

    if (!preserveFocus) lastFocus = document.activeElement;
    idx = 0;
    setZoom(false);

    title.textContent = project.title;
    eye.textContent   = project.eyebrow;
    desc.textContent  = project.description;
    if (miniTitle) miniTitle.textContent = project.title;
    if (miniCat)   miniCat.textContent   = project.eyebrow;

    // Category pills
    if (catsEl) {
      catsEl.innerHTML = (project.categories || []).map(catId => {
        const meta = PortfolioStore.CATEGORIES.find(c => c.id === catId);
        return `<span class="lightbox-cat-pill">${escapeHTML(meta ? meta.label : catId)}</span>`;
      }).join('');
    }

    // External project link
    if (linkEl) {
      if (project.link && /^https?:\/\//i.test(project.link)) {
        linkEl.href = project.link;
        linkEl.hidden = false;
      } else {
        linkEl.hidden = true;
        linkEl.removeAttribute('href');
      }
    }

    const multi = gallery.length > 1;
    prev.hidden = !multi;
    next.hidden = !multi;
    if (thumbsWrap) thumbsWrap.hidden = !multi;
    if (counter) {
      counter.hidden = !multi;
      counter.textContent = `1 / ${gallery.length}`;
    }

    const visibleProjects = PortfolioManager.getVisibleProjects();
    const hasMultiProj = visibleProjects.length > 1;
    if (prevProjB) prevProjB.disabled = !hasMultiProj;
    if (nextProjB) nextProjB.disabled = !hasMultiProj;

    thumbs.innerHTML = multi ? gallery.map((im, i) => `
      <div class="lightbox-thumb${i === 0 ? ' active' : ''}" role="listitem" tabindex="0"
           aria-label="View image ${i + 1}" data-idx="${i}">
        <img src="${escapeHTML(im.src)}" alt="${escapeHTML(im.alt)}" loading="lazy" />
      </div>
    `).join('') : '';

    thumbs.querySelectorAll('.lightbox-thumb').forEach(t => {
      t.addEventListener('click', () => setImage(parseInt(t.dataset.idx, 10)));
      t.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setImage(parseInt(t.dataset.idx, 10));
        }
      });
    });

    setImage(0);

    if (!lb.classList.contains('open')) {
      lb.classList.add('open');
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => closeB.focus());
    }
  };

  const close = () => {
    lb.classList.remove('open');
    document.body.style.overflow = '';
    setZoom(false);
    if (lastFocus) lastFocus.focus();
    project = null;
    gallery = [];
  };

  const init = () => {
    closeB.addEventListener('click', close);
    scrim.addEventListener('click', close);
    prev.addEventListener('click', (e) => { e.stopPropagation(); setImage(idx - 1); });
    next.addEventListener('click', (e) => { e.stopPropagation(); setImage(idx + 1); });

    if (img) {
      img.addEventListener('click', (e) => {
        e.stopPropagation();
        setZoom(!zoomed);
      });
    }

    if (zoomBtn) {
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setZoom(!zoomed);
      });
    }

    if (infoBtn) {
      infoBtn.classList.add('active');
      infoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleSidebar();
      });
    }

    if (prevProjB) prevProjB.addEventListener('click', () => stepProject(-1));
    if (nextProjB) nextProjB.addEventListener('click', () => stepProject(1));

    document.addEventListener('keydown', e => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') {
        if (zoomed) setZoom(false);
        else close();
      }
      if (e.key === 'ArrowLeft') {
        if (gallery.length > 1) setImage(idx - 1);
        else stepProject(-1);
      }
      if (e.key === 'ArrowRight') {
        if (gallery.length > 1) setImage(idx + 1);
        else stepProject(1);
      }
    });
  };

  return { init, open };
})();

// ══════════════════════════════════════
// CONTACT FORM
// ══════════════════════════════════════
const ContactForm = (() => {
  const form   = document.getElementById('contactForm');
  const status = document.getElementById('formStatus');
  const btn    = document.getElementById('submitBtn');

  const showFieldError = (id, input, message) => {
    const el = document.getElementById(id);
    if (el) { el.textContent = message; el.classList.add('show'); }
    input.classList.add('error');
  };

  const clearFieldError = (id, input) => {
    const el = document.getElementById(id);
    if (el) { el.textContent = ''; el.classList.remove('show'); }
    input.classList.remove('error');
  };

  const validate = () => {
    const name  = document.getElementById('fullName');
    const email = document.getElementById('email');
    const msg   = document.getElementById('message');
    let valid   = true;

    if (!name.value.trim() || name.value.trim().length < 2) {
      showFieldError('nameError', name, 'Please enter your full name (at least 2 characters)');
      valid = false;
    } else { clearFieldError('nameError', name); }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
      showFieldError('emailError', email, 'Please enter a valid email address');
      valid = false;
    } else { clearFieldError('emailError', email); }

    if (!msg.value.trim() || msg.value.trim().length < 10) {
      showFieldError('messageError', msg, 'Please enter a message (at least 10 characters)');
      valid = false;
    } else { clearFieldError('messageError', msg); }

    return valid;
  };

  const showStatus = (msg, type) => {
    status.textContent = msg;
    status.className = `form-status ${type}`;
    setTimeout(() => { status.className = 'form-status'; }, 6000);
  };

  const init = () => {
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validate()) { showStatus('Please correct the errors above.', 'error'); return; }

      btn.disabled = true;
      btn.querySelector('span:last-child').textContent = 'Sending…';

      try {
        await new Promise(r => setTimeout(r, 1500));
        showStatus('Thank you! Your message has been sent. I\'ll get back to you soon.', 'success');
        form.reset();
      } catch (_) {
        showStatus('Something went wrong. Please try again later.', 'error');
      } finally {
        btn.disabled = false;
        btn.querySelector('span:last-child').textContent = 'Send Message';
      }
    });

    ['fullName', 'email', 'message'].forEach(id => {
      const input = document.getElementById(id);
      if (input) input.addEventListener('blur', () => {
        if (input.value.trim()) validate();
      });
    });
  };

  return { init };
})();

// ══════════════════════════════════════
// HERO PARALLAX (subtle)
// ══════════════════════════════════════
const Parallax = (() => {
  const grid = document.querySelector('.hero-grid');
  const glow = document.querySelector('.hero-bg-glow');

  const init = () => {
    if (!grid) return;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (y > window.innerHeight) return;
      grid.style.transform = `perspective(800px) rotateX(12deg) scale(1.3) translateY(${y * 0.12}px)`;
      if (glow) glow.style.transform = `translateY(${y * 0.07}px)`;
    }, { passive: true });
  };

  return { init };
})();

// ══════════════════════════════════════
// SOCIAL LINKS SYNC
// ══════════════════════════════════════
const SocialLinksManager = (() => {
  const apply = () => {
    const links = PortfolioStore.getSocialLinks();
    document.querySelectorAll('[data-social]').forEach(el => {
      const key = el.dataset.social;
      const url = (links[key] || '').trim();
      if (url && /^https?:\/\//i.test(url)) {
        el.href = url;
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
  };

  const init = () => {
    apply();
    window.addEventListener('storage', (e) => {
      if (e.key === PortfolioStore.SOCIAL_KEY) apply();
    });
  };

  return { init, apply };
})();

// ══════════════════════════════════════
// INIT
// ══════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  ThemeManager.init();
  Navigation.init();
  ScrollProgress.init();
  ScrollReveal.init();
  Lightbox.init();
  PortfolioManager.init();
  SocialLinksManager.init();
  ContactForm.init();
  Parallax.init();
});
