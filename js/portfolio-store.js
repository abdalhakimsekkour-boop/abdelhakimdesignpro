'use strict';
/* ============================================================
   PORTFOLIO-STORE.JS — Shared Data Layer & Image Processor
   Handles LocalStorage persistence, JSON seed hydration,
   CRUD operations, reordering, and 1080x1440 (3:4) cropping.

   BACKEND INTEGRATION NOTE:
   To connect a real backend (REST API / Supabase / Firebase),
   replace the LocalStorage calls inside getAll / saveAll /
   create / update / remove / reorder with async fetch() calls
   to your API endpoints while keeping the same return shapes.
   ============================================================ */

const PortfolioStore = (() => {
  const STORAGE_KEY = 'abdelhakim_portfolio_projects_v1';
  const SOCIAL_KEY  = 'abdelhakim_social_links_v1';
  const JSON_URL    = 'data/projects.json';

  const DEFAULT_SOCIALS = {
    behance:   'https://www.behance.net/abdelhasekkour',
    instagram: 'https://www.instagram.com/abdelhakim.design/',
    facebook:  'https://www.facebook.com/7akim.pro/',
    tiktok:    'https://www.tiktok.com/@7akim.pro',
    x:         'https://x.com/sekkour_prod',
    linkedin:  'https://www.linkedin.com/in/abdelhakim-sekkour-b70768369/',
    github:    'https://github.com/abdelhakimsekkour-dev',
  };

  const SOCIAL_PLATFORMS = [
    { id: 'behance',   label: 'Behance',     placeholder: 'https://www.behance.net/abdelhasekkour' },
    { id: 'instagram', label: 'Instagram',   placeholder: 'https://www.instagram.com/username/' },
    { id: 'facebook',  label: 'Facebook',    placeholder: 'https://www.facebook.com/username/' },
    { id: 'tiktok',    label: 'TikTok',      placeholder: 'https://www.tiktok.com/@username' },
    { id: 'x',         label: 'X (Twitter)', placeholder: 'https://x.com/username' },
    { id: 'linkedin',  label: 'LinkedIn',    placeholder: 'https://www.linkedin.com/in/username/' },
    { id: 'github',    label: 'GitHub',      placeholder: 'https://github.com/username' },
  ];

  const CATEGORIES = [
    { id: 'branding', label: 'Branding',     labelAr: 'البراندينغ' },
    { id: 'social',   label: 'Social Media', labelAr: 'سوشيال ميديا' },
    { id: 'uiux',     label: 'UI/UX',        labelAr: 'UI/UX' },
    { id: 'campaign', label: 'Campaigns',    labelAr: 'حملات إعلانية' },
  ];

  // Fallback seed data (mirrors data/projects.json for offline / file:// usage)
  const DEFAULT_PROJECTS = [
    {
      id: 'branding_4go',
      title: '4GO — Delivery Brand Identity',
      eyebrow: 'Branding · Visual Identity',
      categories: ['branding', 'uiux'],
      description: 'Complete visual identity for 4GO delivery service — logo mark, mobile app UI, packaging, courier gear, vehicle wrap, and brand color palette (#FF6A00, #111111, #FFE3CC).',
      cover: 'assets/projects/branding_4go.webp',
      link: '',
      order: 1,
      images: [
        { src: 'assets/projects/branding_4go.webp', alt: '4GO — Complete Brand Identity Board' },
      ],
    },
    {
      id: 'branding_waslah',
      title: 'Waslah Agency — Visual Identity',
      eyebrow: 'Branding · Agency Identity',
      categories: ['branding'],
      description: 'Comprehensive brand identity system for Waslah Agency (وصلة), uniting minimal geometric logo design, digital platform mockups, stationery, and brand guidelines.',
      cover: 'assets/projects/branding_waslah.webp',
      link: '',
      order: 2,
      images: [
        { src: 'assets/projects/branding_waslah.webp', alt: 'Waslah Agency — Brand Identity Showcase' },
        { src: 'assets/images/project-waslah.webp', alt: 'Waslah Agency — Social Media Applications' },
      ],
    },
    {
      id: 'futurex',
      title: 'FUTUREX',
      eyebrow: 'Tech Branding · UI/UX',
      categories: ['branding', 'uiux', 'campaign'],
      description: 'A futuristic brand identity and web design project focusing on VR and technology. Deep blue environments, 3D elements, and bold typography communicating innovation and leadership.',
      cover: 'assets/projects/futurex_cover.webp',
      link: '',
      order: 3,
      images: [
        { src: 'assets/projects/futurex_cover.webp', alt: 'FUTUREX brand cover — laptop mockup' },
        { src: 'assets/projects/futurex_1.webp', alt: 'FUTUREX — campaign visual 1' },
        { src: 'assets/projects/futurex_2.webp', alt: 'FUTUREX — campaign visual 2' },
        { src: 'assets/projects/futurex_3.webp', alt: 'FUTUREX — campaign visual 3' },
        { src: 'assets/projects/futurex_4.webp', alt: 'FUTUREX — campaign visual 4' },
      ],
    },
    {
      id: 'waslah_social',
      title: 'Waslah — Social Campaign',
      eyebrow: 'Social Media · Marketing',
      categories: ['social', 'campaign'],
      description: 'Strategic social media campaign for Waslah Agency highlighting creative design and digital marketing services with high-impact editorial compositions.',
      cover: 'assets/images/project-waslah.webp',
      link: '',
      order: 4,
      images: [
        { src: 'assets/images/project-waslah.webp', alt: 'Waslah — Social Media Grid Showcase' },
        { src: 'assets/projects/branding_waslah.webp', alt: 'Waslah — Brand Identity System' },
      ],
    },
    {
      id: 'payment_fintech',
      title: 'Fintech E-Payment Campaign',
      eyebrow: 'UI/UX · Social Campaign',
      categories: ['social', 'uiux', 'campaign'],
      description: 'Digital payment card & mobile wallet campaign featuring sleek 3D ribbons, app interface showcases, and conversion-focused Arabic social visuals.',
      cover: 'assets/images/project-payment.webp',
      link: '',
      order: 5,
      images: [
        { src: 'assets/images/project-payment.webp', alt: 'Fintech E-Payment — Campaign Visuals' },
      ],
    },
    {
      id: 'savage_gym',
      title: 'Savage Gym',
      eyebrow: 'Fitness Brand · Campaign',
      categories: ['social', 'campaign'],
      description: 'Fitness and gym promotional campaign featuring motivational visuals and supplement marketing. High-contrast photography with vivid green accent lighting that fuels motivation.',
      cover: 'assets/projects/savage_1.webp',
      link: '',
      order: 6,
      images: [
        { src: 'assets/projects/savage_1.webp', alt: 'Savage Gym — campaign 1' },
        { src: 'assets/projects/savage_2.webp', alt: 'Savage Gym — campaign 2' },
        { src: 'assets/projects/savage_3.webp', alt: 'Savage Gym — campaign 3' },
        { src: 'assets/projects/savage_4.webp', alt: 'Savage Gym — campaign 4' },
        { src: 'assets/projects/savage_5.webp', alt: 'Savage Gym — campaign 5' },
      ],
    },
    {
      id: 'selected_works',
      title: 'Selected Works',
      eyebrow: 'Social Media · Design Collection',
      categories: ['social', 'campaign'],
      description: 'A collection of various design projects including social media design for Sekkour Production, Yassir campaigns, and ADMK Travels promotional materials.',
      cover: 'assets/projects/smd.webp',
      link: '',
      order: 7,
      images: [
        { src: 'assets/projects/smd.webp', alt: 'Social Media Design — Sekkour Production' },
        { src: 'assets/projects/yassir_1.webp', alt: 'Yassir campaign — social post' },
        { src: 'assets/projects/yassir_2.webp', alt: 'Yassir campaign — AIR visual' },
        { src: 'assets/projects/admkr.webp', alt: 'ADMK Travels — promotional poster' },
      ],
    },
    {
      id: 'design_works',
      title: 'Design Works',
      eyebrow: 'Graphic Design · Branding',
      categories: ['branding', 'social'],
      description: 'A collection of graphic design projects including branding, product design, and promotional materials for clients across multiple industries.',
      cover: 'assets/projects/design_1.webp',
      link: '',
      order: 8,
      images: [
        { src: 'assets/projects/design_1.webp', alt: 'Design Works — project 1' },
        { src: 'assets/projects/design_2.webp', alt: 'Design Works — project 2' },
        { src: 'assets/projects/design_3.webp', alt: 'Design Works — project 3' },
        { src: 'assets/projects/design_4.webp', alt: 'Design Works — project 4' },
        { src: 'assets/projects/design_5.webp', alt: 'Design Works — project 5' },
      ],
    },
  ];

  const clone = (data) => JSON.parse(JSON.stringify(data));

  const normalizeProject = (raw, index = 0) => {
    const cats = Array.isArray(raw.categories) && raw.categories.length
      ? raw.categories.filter(Boolean)
      : ['branding'];
    const cover = raw.cover || (raw.images && raw.images[0]?.src) || '';
    const images = Array.isArray(raw.images) && raw.images.length
      ? raw.images.map((im, i) => ({
          src: typeof im === 'string' ? im : (im.src || ''),
          alt: (typeof im === 'object' && im.alt) ? im.alt : `${raw.title || 'Project'} — image ${i + 1}`,
        })).filter(im => im.src)
      : (cover ? [{ src: cover, alt: raw.title || 'Project cover' }] : []);

    return {
      id: raw.id || `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: String(raw.title || 'Untitled Project').trim(),
      eyebrow: String(raw.eyebrow || buildDefaultEyebrow(cats)).trim(),
      categories: cats,
      description: String(raw.description || '').trim(),
      cover,
      link: String(raw.link || '').trim(),
      order: typeof raw.order === 'number' ? raw.order : index + 1,
      images,
    };
  };

  const buildDefaultEyebrow = (cats) => {
    const labels = cats
      .map(id => CATEGORIES.find(c => c.id === id)?.label || id)
      .slice(0, 2);
    return labels.join(' · ') || 'Branding';
  };

  const sortByOrder = (list) =>
    [...list].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  const getAll = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return sortByOrder(parsed.map((p, i) => normalizeProject(p, i)));
        }
      }
    } catch (_) {
      // Fall back to default seed
    }
    return sortByOrder(clone(DEFAULT_PROJECTS).map((p, i) => normalizeProject(p, i)));
  };

  const saveAll = (list) => {
    const normalized = sortByOrder(list).map((p, i) => ({
      ...normalizeProject(p, i),
      order: i + 1,
    }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return { ok: true, data: normalized };
    } catch (err) {
      return {
        ok: false,
        error: err && err.name === 'QuotaExceededError'
          ? 'Storage quota exceeded. Please compress or remove large images, or connect a backend.'
          : 'Failed to save data to LocalStorage.',
      };
    }
  };

  /**
   * Hydrate from data/projects.json if LocalStorage has not been customized yet.
   * Silently falls back to DEFAULT_PROJECTS when running via file://.
   */
  const hydrateFromJsonIfEmpty = async () => {
    try {
      if (localStorage.getItem(STORAGE_KEY)) return getAll();
      if (window.location.protocol === 'file:') return getAll();
      const res = await fetch(JSON_URL, { cache: 'no-cache' });
      if (!res.ok) return getAll();
      const json = await res.json();
      if (Array.isArray(json) && json.length) {
        const saved = saveAll(json);
        return saved.ok ? saved.data : getAll();
      }
    } catch (_) {
      // Ignore fetch errors in offline mode
    }
    return getAll();
  };

  const getById = (id) => getAll().find(p => p.id === id) || null;

  const create = (projectData) => {
    const list = getAll();
    const newProj = normalizeProject({
      ...projectData,
      id: projectData.id || `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      order: projectData.order ?? list.length + 1,
    }, list.length);
    list.push(newProj);
    const res = saveAll(list);
    return res.ok ? { ok: true, project: newProj, data: res.data } : res;
  };

  const update = (id, patch) => {
    const list = getAll();
    const idx = list.findIndex(p => p.id === id);
    if (idx === -1) return { ok: false, error: 'Project not found.' };
    list[idx] = normalizeProject({ ...list[idx], ...patch, id }, idx);
    const res = saveAll(list);
    return res.ok ? { ok: true, project: list[idx], data: res.data } : res;
  };

  const remove = (id) => {
    const list = getAll().filter(p => p.id !== id);
    return saveAll(list);
  };

  const move = (id, direction) => {
    const list = getAll();
    const idx = list.findIndex(p => p.id === id);
    const target = idx + direction;
    if (idx === -1 || target < 0 || target >= list.length) {
      return { ok: false, data: list };
    }
    [list[idx], list[target]] = [list[target], list[idx]];
    list.forEach((p, i) => { p.order = i + 1; });
    return saveAll(list);
  };

  const resetToDefaults = () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    return saveAll(clone(DEFAULT_PROJECTS));
  };

  const exportJSON = () => JSON.stringify(getAll(), null, 2);

  const importJSON = (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed)) {
        return { ok: false, error: 'Invalid JSON format: expected an array of projects.' };
      }
      return saveAll(parsed);
    } catch (err) {
      return { ok: false, error: 'Could not parse JSON file.' };
    }
  };

  /**
   * Automatically crops & resizes an image File to 1080x1440 (exact 3:4 aspect ratio)
   * using HTML5 Canvas. Supports focal alignment ('center' | 'top' | 'bottom').
   * Returns a lightweight JPEG Data URL suitable for LocalStorage & web display.
   */
  const processCoverImage = (file, options = {}) => {
    const targetW = options.width || 1080;
    const targetH = options.height || 1440;
    const focal   = options.focal || 'center'; // 'center' | 'top' | 'bottom' | 'contain'
    const quality = options.quality || 0.86;

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');

          const srcRatio = img.width / img.height;
          const dstRatio = targetW / targetH; // 0.75 (3:4)

          if (focal === 'contain') {
            ctx.fillStyle = '#141516';
            ctx.fillRect(0, 0, targetW, targetH);
            let drawW = targetW;
            let drawH = targetW / srcRatio;
            if (drawH > targetH) {
              drawH = targetH;
              drawW = targetH * srcRatio;
            }
            const dx = (targetW - drawW) / 2;
            const dy = (targetH - drawH) / 2;
            ctx.drawImage(img, dx, dy, drawW, drawH);
          } else {
            // Cover crop to exact 3:4
            let sx = 0, sy = 0, sW = img.width, sH = img.height;
            if (srcRatio > dstRatio) {
              sW = img.height * dstRatio;
              sx = (img.width - sW) / 2;
            } else if (srcRatio < dstRatio) {
              sH = img.width / dstRatio;
              if (focal === 'top') sy = 0;
              else if (focal === 'bottom') sy = img.height - sH;
              else sy = (img.height - sH) / 2;
            }
            ctx.drawImage(img, sx, sy, sW, sH, 0, 0, targetW, targetH);
          }

          resolve({
            dataUrl: canvas.toDataURL('image/jpeg', quality),
            width: targetW,
            height: targetH,
            originalWidth: img.width,
            originalHeight: img.height,
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  /**
   * Optimizes gallery images (max 1440px edge) while preserving original aspect ratio.
   */
  const processGalleryImage = (file, maxDim = 1440, quality = 0.84) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read gallery image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid gallery image.'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  };

  const getSocialLinks = () => {
    try {
      const raw = localStorage.getItem(SOCIAL_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_SOCIALS, ...parsed };
        }
      }
    } catch (_) {}
    return { ...DEFAULT_SOCIALS };
  };

  const saveSocialLinks = (links) => {
    const clean = {};
    SOCIAL_PLATFORMS.forEach(({ id }) => {
      clean[id] = String(links[id] ?? '').trim();
    });
    try {
      localStorage.setItem(SOCIAL_KEY, JSON.stringify(clean));
      return { ok: true, data: clean };
    } catch (_) {
      return { ok: false, error: 'Failed to save social links.' };
    }
  };

  const resetSocialLinks = () => {
    try { localStorage.removeItem(SOCIAL_KEY); } catch (_) {}
    return { ok: true, data: { ...DEFAULT_SOCIALS } };
  };

  return {
    STORAGE_KEY,
    SOCIAL_KEY,
    CATEGORIES,
    DEFAULT_PROJECTS,
    DEFAULT_SOCIALS,
    SOCIAL_PLATFORMS,
    getAll,
    saveAll,
    hydrateFromJsonIfEmpty,
    getById,
    create,
    update,
    remove,
    move,
    resetToDefaults,
    exportJSON,
    importJSON,
    processCoverImage,
    processGalleryImage,
    buildDefaultEyebrow,
    getSocialLinks,
    saveSocialLinks,
    resetSocialLinks,
  };
})();
