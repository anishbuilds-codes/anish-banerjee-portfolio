(() => {
  /* =========================================================
     EDITABLE PORTFOLIO CONFIGURATION
     Add your real links, GitHub username, resume PDF, or
     form endpoint here. Empty strings are handled honestly
     with zero broken links or dead buttons.
     ========================================================= */
  const PORTFOLIO_CONFIG = {
    email: "banerjeeanish015@gmail.com",
    linkedin: "https://www.linkedin.com/in/anish-banerjee-a220a8382/",
    githubUsername: "anishbuilds-codes",
    resumePath: "assets/Anish_Banerjee_Resume.pdf",
    formEndpoint: "", // Optional Formspree / Web3Forms endpoint URL
    projects: {
      campuspulse: {
        github: "",
        demo: "",
        screenshot: "", // Optional path e.g. "assets/projects/campuspulse.png"
      },
      packewise: {
        github: "",
        demo: "",
        screenshot: "",
      },
      attendance: {
        github: "",
        demo: "",
        screenshot: "",
      },
    },
  };

  const FRAME_COUNT = 96;
  const FRAME_DIR = "frames";
  const DAMPING_SPEED = 11;

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const heroRunway = document.getElementById("hero");
  const heroPin = document.getElementById("hero-pin");
  const scrollCue = document.getElementById("scroll-cue");

  const canvas = document.getElementById("sequence-canvas");
  const ctx = canvas ? canvas.getContext("2d", { alpha: true }) : null;
  const loader = document.getElementById("page-loader");
  const loaderProgress = document.getElementById("loader-progress");
  const scrollProgressBar = document.getElementById("scroll-progress-bar");
  const siteHeader = document.getElementById("site-header");
  const toastEl = document.getElementById("site-toast");

  const frames = new Array(FRAME_COUNT);
  const loadedFlags = new Array(FRAME_COUNT).fill(false);

  let targetFrame = 0;
  let currentFrame = 0;
  let targetHeroProgress = 0;
  let currentHeroProgress = 0;
  let lastRenderedFrame = -1;
  let lastTimestamp = 0;
  let rafId = null;
  let loadedCount = 0;
  let loaderDismissed = false;
  let toastTimer = null;

  let viewportWidth = 0;
  let viewportHeight = 0;
  let dpr = 1;

  function clamp01(val) {
    return Math.min(1, Math.max(0, val));
  }

  function showToast(message) {
    if (!toastEl) {
      return;
    }
    toastEl.textContent = message;
    toastEl.classList.add("is-shown");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove("is-shown");
    }, 3000);
  }

  function dismissLoader() {
    if (loaderDismissed || !loader) {
      return;
    }
    loaderDismissed = true;
    loader.classList.add("is-done");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* =========================================================
     PART 1 & 2 — 96-FRAME PORTRAIT CANVAS + 4-STAGE CHOREOGRAPHY
     ========================================================= */
  function frameSrc(index) {
    const padded = String(index + 1).padStart(4, "0");
    return `${FRAME_DIR}/frame_${padded}.png`;
  }

  function resizeCanvas() {
    if (!canvas || !ctx) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportWidth = rect.width || window.innerWidth;
    viewportHeight = rect.height || window.innerHeight;

    canvas.width = Math.max(1, Math.round(viewportWidth * dpr));
    canvas.height = Math.max(1, Math.round(viewportHeight * dpr));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    lastRenderedFrame = -1;
    scheduleRender();
  }

  function getNearestLoadedIndex(desiredIndex) {
    if (loadedFlags[desiredIndex]) {
      return desiredIndex;
    }
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const prev = desiredIndex - offset;
      if (prev >= 0 && loadedFlags[prev]) {
        return prev;
      }
      const next = desiredIndex + offset;
      if (next < FRAME_COUNT && loadedFlags[next]) {
        return next;
      }
    }
    return -1;
  }

  function getPortraitRect(img) {
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const viewAspect = viewportWidth / viewportHeight;

    let drawWidth;
    let drawHeight;

    if (viewAspect > imgAspect) {
      drawHeight = viewportHeight;
      drawWidth = drawHeight * imgAspect;
    } else {
      drawWidth = viewportWidth;
      drawHeight = drawWidth / imgAspect;
    }

    const x = (viewportWidth - drawWidth) * 0.5;
    const y = (viewportHeight - drawHeight) * 0.5;
    return { x, y, width: drawWidth, height: drawHeight };
  }

  function applyAlphaFeather(rect) {
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";

    // Horizontal edge feathering across full rect width so DEV / PER shine cleanly around edges
    const hGrad = ctx.createLinearGradient(rect.x, 0, rect.x + rect.width, 0);
    hGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
    hGrad.addColorStop(0.11, "rgba(0, 0, 0, 1)");
    hGrad.addColorStop(0.89, "rgba(0, 0, 0, 1)");
    hGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = hGrad;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

    // Subtle vertical edge feathering at top and bottom
    const vGrad = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.height);
    vGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
    vGrad.addColorStop(0.05, "rgba(0, 0, 0, 1)");
    vGrad.addColorStop(0.95, "rgba(0, 0, 0, 1)");
    vGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

    ctx.restore();
  }

  function renderFrame(frameValue) {
    if (!ctx) {
      return;
    }
    const baseIndex = Math.max(0, Math.min(FRAME_COUNT - 1, Math.floor(frameValue)));
    const nextIndex = Math.min(FRAME_COUNT - 1, baseIndex + 1);
    const blend = frameValue - baseIndex;

    const primaryIdx = getNearestLoadedIndex(baseIndex);
    if (primaryIdx === -1) {
      return;
    }

    const primaryImg = frames[primaryIdx];
    const rect = getPortraitRect(primaryImg);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, viewportWidth, viewportHeight);

    ctx.drawImage(primaryImg, rect.x, rect.y, rect.width, rect.height);

    if (
      blend > 0.01 &&
      nextIndex !== baseIndex &&
      loadedFlags[baseIndex] &&
      loadedFlags[nextIndex]
    ) {
      ctx.globalAlpha = blend;
      ctx.drawImage(frames[nextIndex], rect.x, rect.y, rect.width, rect.height);
      ctx.globalAlpha = 1;
    }

    applyAlphaFeather(rect);
    lastRenderedFrame = frameValue;
  }

  function applyHeroStageTransforms(p) {
    if (prefersReducedMotion) {
      return;
    }

    if (scrollCue) {
      const cueFade = 1 - clamp01(p / 0.16);
      scrollCue.style.opacity = String(cueFade);
      scrollCue.style.transform = `translate3d(0, ${(1 - cueFade) * 10}px, 0)`;
      scrollCue.style.pointerEvents = cueFade < 0.15 ? "none" : "auto";
    }

    // Synced parallax drift on both background DEVELOPER and translucent ELO pass
    if (heroPin) {
      heroPin.style.setProperty("--dev-y", `${-6 - p * 12}%`);
    }
  }

  function updateOnScroll() {
    const scrollY = Math.max(0, window.scrollY || window.pageYOffset);
    const totalScrollable = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );

    if (scrollProgressBar) {
      scrollProgressBar.style.width = `${clamp01(scrollY / totalScrollable) * 100}%`;
    }

    if (siteHeader) {
      siteHeader.classList.toggle("is-scrolled", scrollY > 24);
    }

    if (!heroRunway || prefersReducedMotion) {
      targetHeroProgress = 0;
      targetFrame = 0;
      return;
    }

    const runwayRect = heroRunway.getBoundingClientRect();
    const maxHeroScroll = Math.max(1, heroRunway.offsetHeight - window.innerHeight);
    const heroScrolled = Math.min(maxHeroScroll, Math.max(0, -runwayRect.top));
    targetHeroProgress = clamp01(heroScrolled / maxHeroScroll);

    // Original smooth full-runway 96-frame scrub across the pinned hero
    targetFrame = targetHeroProgress * (FRAME_COUNT - 1);

    scheduleRender();
  }

  function tick(timestamp) {
    rafId = null;

    const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 1 / 60;
    lastTimestamp = timestamp;

    const frameDiff = targetFrame - currentFrame;
    const heroDiff = targetHeroProgress - currentHeroProgress;

    if (prefersReducedMotion || (Math.abs(frameDiff) < 0.002 && Math.abs(heroDiff) < 0.0005)) {
      currentFrame = targetFrame;
      currentHeroProgress = targetHeroProgress;
    } else {
      const factor = 1 - Math.exp(-DAMPING_SPEED * dt);
      currentFrame += frameDiff * factor;
      currentHeroProgress += heroDiff * factor;
    }

    if (Math.abs(currentFrame - lastRenderedFrame) >= 0.001 || lastRenderedFrame < 0) {
      renderFrame(currentFrame);
    }

    applyHeroStageTransforms(currentHeroProgress);

    if (Math.abs(targetFrame - currentFrame) >= 0.002 || Math.abs(targetHeroProgress - currentHeroProgress) >= 0.0005) {
      scheduleRender();
    } else {
      lastTimestamp = 0;
    }
  }

  function scheduleRender() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function loadFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        frames[index] = img;
        loadedFlags[index] = true;
        loadedCount++;

        if (loaderProgress) {
          const pct = Math.min(100, Math.round((loadedCount / 16) * 100));
          loaderProgress.style.width = `${pct}%`;
        }

        if (index === 0) {
          lastRenderedFrame = -1;
          scheduleRender();
          window.setTimeout(dismissLoader, 160);
        } else if (Math.abs(index - Math.round(currentFrame)) <= 1) {
          lastRenderedFrame = -1;
          scheduleRender();
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = frameSrc(index);
    });
  }

  async function preloadAllFrames() {
    await loadFrame(0);
    const concurrency = 8;
    let cursor = 1;

    async function worker() {
      while (cursor < FRAME_COUNT) {
        const idx = cursor++;
        await loadFrame(idx);
      }
    }

    const workers = [];
    for (let i = 0; i < concurrency; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
    dismissLoader();
  }

  /* =========================================================
     PART 4 & 5 — PROJECT LINKS & CASE STUDY MODAL
     ========================================================= */
  const CASE_STUDIES = {
    campuspulse: {
      category: "01 / AI-POWERED CAMPUS MANAGEMENT PLATFORM",
      title: "CampusPulse AI",
      overview:
        "An intelligent campus complaint management platform designed to simplify issue reporting, tracking and resolution using AI-assisted understanding and prioritization.",
      problem:
        "Campus complaints reported across departments are often unstructured, difficult to prioritize quickly, and lack transparent status visibility for students and administrators.",
      solution:
        "Built a structured complaint portal integrating Gemini via Google AI Studio to categorize submissions, detect urgency, and surface status updates across dedicated student, admin, and management dashboards backed by Firebase.",
      technologies: [
        "Google AI Studio",
        "Gemini",
        "Firebase",
        "Google Stitch",
        "Web Development Technologies",
      ],
      features: [
        "Student complaint submission",
        "AI-assisted complaint categorization",
        "Priority and urgency detection",
        "Admin dashboard",
        "Management dashboard",
        "Complaint status tracking",
        "Firebase integration",
      ],
      challenges:
        "Designing prompt outputs that reliably categorize varied student complaints and map urgency levels cleanly into role-specific Firebase views.",
      contribution:
        "Designed the interface workflow, structured role dashboards, integrated Gemini AI categorization/prioritization, and connected Firebase authentication and database tracking.",
      learned:
        "Connecting generative AI APIs with real-time database states, structuring multi-role workflows, and designing clear triage dashboards.",
    },
    packewise: {
      category: "02 / AI-BASED FOOD PACKAGING RECOMMENDATION SYSTEM",
      title: "Packewise",
      overview:
        "A hackathon project focused on recommending appropriate food packaging materials for different food commodities by evaluating their properties and storage requirements.",
      problem:
        "Choosing suitable packaging across diverse food commodities requires matching material characteristics to commodity needs, which is error-prone when done manually.",
      solution:
        "Developed an AI-assisted recommendation workflow under hackathon time constraints to accept commodity inputs and recommend suitable food packaging materials.",
      technologies: ["Hackathon Project", "AI Recommendation", "Web Technologies"],
      features: [
        "Commodity-based packaging recommendation",
        "AI-assisted evaluation of food commodity requirements",
        "Interactive recommendation output view",
      ],
      challenges:
        "Scoping a practical recommendation flow and clear user interface within a fast-paced hackathon timeline.",
      contribution:
        "Contributed to concept framing, AI recommendation logic, and front-end presentation of packaging suggestions.",
      learned:
        "Rapid problem decomposition, iterative prototyping under hackathon deadlines, and translating domain constraints into AI prompts/logic.",
    },
    attendance: {
      category: "03 / FACE RECOGNITION-BASED ATTENDANCE",
      title: "Smart Attendance System",
      overview:
        "An academic project exploring automated attendance tracking using face recognition.",
      problem:
        "Traditional manual roll-call attendance consumes classroom time and requires manual record handling.",
      solution:
        "Explored an automated attendance management workflow built around face recognition to identify subjects and record attendance.",
      technologies: ["Python", "Face Recognition", "Attendance Automation"],
      features: [
        "Automated attendance tracking workflow",
        "Face recognition-based identification",
      ],
      challenges:
        "Handling consistent face detection and understanding the practical constraints of camera lighting and recognition accuracy in an academic prototype.",
      contribution:
        "Built and tested the academic prototype exploring face-recognition-driven attendance workflows.",
      learned:
        "Fundamentals of computer vision pipelines in Python, face recognition workflows, and structured academic prototyping.",
    },
  };

  function hydrateProjectCards() {
    Object.keys(PORTFOLIO_CONFIG.projects).forEach((key) => {
      const cfg = PORTFOLIO_CONFIG.projects[key];
      const container = document.querySelector(`[data-project-actions="${key}"]`);
      if (!container) {
        return;
      }

      if (cfg.github) {
        const gh = document.createElement("a");
        gh.href = cfg.github;
        gh.target = "_blank";
        gh.rel = "noopener noreferrer";
        gh.className = "btn btn--sm btn--outline";
        gh.innerHTML = `<span>GitHub</span><span aria-hidden="true">&nearr;</span>`;
        container.appendChild(gh);
      }

      if (cfg.demo) {
        const demo = document.createElement("a");
        demo.href = cfg.demo;
        demo.target = "_blank";
        demo.rel = "noopener noreferrer";
        demo.className = "btn btn--sm btn--outline";
        demo.innerHTML = `<span>Live Demo</span><span aria-hidden="true">&rarr;</span>`;
        container.appendChild(demo);
      }

      if (!cfg.github && !cfg.demo) {
        const note = document.createElement("span");
        note.className = "link-status-note";
        note.textContent = "Repo / demo URL configurable in script.js";
        container.appendChild(note);
      }

      if (cfg.screenshot) {
        const card = document.querySelector(`[data-case-study="${key}"] .project-preview`);
        if (card) {
          card.innerHTML = `<img src="${escapeHtml(cfg.screenshot)}" alt="${escapeHtml(CASE_STUDIES[key].title)} screenshot" loading="lazy" style="width:100%;height:auto;display:block;border:1px solid rgba(255,255,255,0.12);">`;
        }
      }
    });
  }

  function initCaseStudyModal() {
    const modal = document.getElementById("case-modal");
    const closeBtn = document.getElementById("cm-close");
    const cmCategory = document.getElementById("cm-category");
    const cmTitle = document.getElementById("cm-title");
    const cmBody = document.getElementById("cm-body");
    let lastFocused = null;

    function openCaseStudy(key) {
      const data = CASE_STUDIES[key];
      const cfg = PORTFOLIO_CONFIG.projects[key] || {};
      if (!data || !modal || !cmBody) {
        return;
      }

      lastFocused = document.activeElement;
      cmCategory.textContent = data.category;
      cmTitle.textContent = data.title;

      const previewSource = document.querySelector(`[data-case-study="${key}"] .project-preview`);
      const previewHtml = cfg.screenshot
        ? `<img src="${escapeHtml(cfg.screenshot)}" alt="${escapeHtml(data.title)} screenshot" style="width:100%;border:1px solid rgba(255,255,255,0.12);">`
        : previewSource
          ? previewSource.innerHTML
          : "";

      const linksHtml = [];
      if (cfg.github) {
        linksHtml.push(
          `<a href="${escapeHtml(cfg.github)}" target="_blank" rel="noopener noreferrer" class="btn btn--sm btn--outline">GitHub Repository &nearr;</a>`
        );
      }
      if (cfg.demo) {
        linksHtml.push(
          `<a href="${escapeHtml(cfg.demo)}" target="_blank" rel="noopener noreferrer" class="btn btn--sm btn--primary">Live Demonstration &rarr;</a>`
        );
      }
      if (!cfg.github && !cfg.demo) {
        linksHtml.push(
          `<span class="link-status-note">GitHub &amp; live demo URLs are configurable in <code>PORTFOLIO_CONFIG.projects.${escapeHtml(key)}</code> inside <code>script.js</code>.</span>`
        );
      }

      cmBody.innerHTML = `
        <div class="case-box">
          <h4>1. PROJECT OVERVIEW</h4>
          <p>${escapeHtml(data.overview)}</p>
        </div>

        <div class="case-grid-2">
          <div class="case-box">
            <h4>2. PROBLEM STATEMENT</h4>
            <p>${escapeHtml(data.problem)}</p>
          </div>
          <div class="case-box">
            <h4>3. PROPOSED SOLUTION</h4>
            <p>${escapeHtml(data.solution)}</p>
          </div>
        </div>

        <div class="case-grid-2">
          <div class="case-box">
            <h4>4. TECHNOLOGIES USED</h4>
            <div class="tech-list">${data.technologies.map((t) => `<span>${escapeHtml(t)}</span>`).join("")}</div>
          </div>
          <div class="case-box">
            <h4>5. FEATURES IMPLEMENTED</h4>
            <ul>${data.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
          </div>
        </div>

        <div class="case-box">
          <h4>6. VISUAL PREVIEW / SCREENSHOT</h4>
          ${previewHtml}
        </div>

        <div class="case-grid-2">
          <div class="case-box">
            <h4>7. DEVELOPMENT CHALLENGES</h4>
            <p>${escapeHtml(data.challenges)}</p>
          </div>
          <div class="case-box">
            <h4>8. MY CONTRIBUTION</h4>
            <p>${escapeHtml(data.contribution)}</p>
          </div>
        </div>

        <div class="case-box">
          <h4>9. WHAT I LEARNED</h4>
          <p>${escapeHtml(data.learned)}</p>
        </div>

        <div class="case-box">
          <h4>10 &amp; 11. REPOSITORY &amp; LIVE DEMONSTRATION</h4>
          <div class="case-links-row">${linksHtml.join("")}</div>
        </div>
      `;

      modal.hidden = false;
      closeBtn.focus();
    }

    function closeCaseStudy() {
      if (!modal || modal.hidden) {
        return;
      }
      modal.hidden = true;
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    }

    document.querySelectorAll("[data-open-case]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openCaseStudy(btn.getAttribute("data-open-case"));
      });
    });

    document.querySelectorAll("[data-case-study]").forEach((card) => {
      card.addEventListener("click", (e) => {
        if (e.target.closest("a, button")) {
          return;
        }
        openCaseStudy(card.getAttribute("data-case-study"));
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", closeCaseStudy);
    }

    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) {
          closeCaseStudy();
        }
      });
    }

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeCaseStudy();
      }
    });
  }

  /* =========================================================
     PART 6 — GITHUB ACTIVITY (Live Public API, Zero Fake Stats)
     ========================================================= */
  function initGitHubSection() {
    const container = document.getElementById("github-content");
    const form = document.getElementById("github-lookup-form");
    const input = document.getElementById("github-username-input");
    if (!container) {
      return;
    }

    async function loadGitHubProfile(username) {
      const cleanUser = username.trim();
      if (!cleanUser) {
        renderUnconfigured();
        return;
      }

      container.innerHTML = `<div class="github-empty-state"><p>Fetching live public repositories for <strong>${escapeHtml(cleanUser)}</strong>...</p></div>`;

      try {
        const [userRes, reposRes] = await Promise.all([
          fetch(`https://api.github.com/users/${encodeURIComponent(cleanUser)}`),
          fetch(
            `https://api.github.com/users/${encodeURIComponent(cleanUser)}/repos?sort=updated&per_page=6`
          ),
        ]);

        if (!userRes.ok) {
          throw new Error(
            userRes.status === 404
              ? `GitHub user "${cleanUser}" was not found.`
              : `GitHub API returned status ${userRes.status} (rate limit or network error).`
          );
        }

        const user = await userRes.json();
        const repos = reposRes.ok ? await reposRes.json() : [];

        const reposHtml = Array.isArray(repos) && repos.length
          ? `<div class="github-repos-grid">
              ${repos
            .map(
              (repo) => `
                  <a href="${escapeHtml(repo.html_url)}" target="_blank" rel="noopener noreferrer" class="repo-card">
                    <h4>${escapeHtml(repo.name)}</h4>
                    <p>${escapeHtml(repo.description || "No repository description provided.")}</p>
                    <div class="repo-meta">
                      <span>${escapeHtml(repo.language || "Code")}</span>
                      <span>&starf; ${Number(repo.stargazers_count || 0)}</span>
                    </div>
                  </a>
                `
            )
            .join("")}
            </div>`
          : `<div class="github-empty-state"><p>No public repositories returned for this account.</p></div>`;

        container.innerHTML = `
          <div class="github-profile-bar">
            <div class="github-user-meta">
              <img class="github-avatar" src="${escapeHtml(user.avatar_url)}" alt="${escapeHtml(user.login)} avatar">
              <div>
                <h3>${escapeHtml(user.name || user.login)}</h3>
                <p>@${escapeHtml(user.login)}${user.bio ? " &mdash; " + escapeHtml(user.bio) : ""}</p>
              </div>
            </div>
            <div class="github-stats">
              <div>
                <small>PUBLIC REPOS</small>
                <strong>${Number(user.public_repos || 0)}</strong>
              </div>
              <div>
                <small>FOLLOWERS</small>
                <strong>${Number(user.followers || 0)}</strong>
              </div>
              <a href="${escapeHtml(user.html_url)}" target="_blank" rel="noopener noreferrer" class="btn btn--sm btn--outline">Open Profile &nearr;</a>
            </div>
          </div>
          ${reposHtml}
        `;
      } catch (err) {
        container.innerHTML = `
          <div class="github-empty-state">
            <p>${escapeHtml(err.message || "Unable to load GitHub data right now.")}</p>
            <p style="font-size:12.5px;color:var(--text-muted);">Verify your username or try again later.</p>
          </div>
        `;
      }
    }

    function renderUnconfigured() {
      container.innerHTML = `
        <div class="github-empty-state">
          <p>GitHub username is not configured yet. Set your username in <code>script.js</code> to load your live GitHub profile and public repositories automatically—or enter a username above to preview live API data.</p>
          <code>PORTFOLIO_CONFIG.githubUsername = "your-github-username";</code>
        </div>
      `;
    }

    if (form && input) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        loadGitHubProfile(input.value);
      });
    }

    if (PORTFOLIO_CONFIG.githubUsername) {
      if (input) {
        input.value = PORTFOLIO_CONFIG.githubUsername;
      }
      loadGitHubProfile(PORTFOLIO_CONFIG.githubUsername);
    } else {
      renderUnconfigured();
    }
  }

  /* =========================================================
     PART 7 — INTERACTIVE DEVELOPER TERMINAL
     ========================================================= */
  function initTerminal() {
    const output = document.getElementById("terminal-output");
    const form = document.getElementById("terminal-form");
    const input = document.getElementById("terminal-input");
    if (!output || !form || !input) {
      return;
    }

    const history = [];
    let historyIndex = -1;

    const COMMANDS = {
      help: () => [
        "Available commands:",
        "  help       — List supported commands",
        "  about      — Show background & interests",
        "  projects   — List featured engineering projects",
        "  skills     — Display technical toolkit",
        "  education  — Show degree, college & university",
        "  contact    — Display contact & availability details",
        "  clear      — Clear terminal history",
      ],
      about: () => [
        "Anish Banerjee — Aspiring AI/ML Engineer | Software Developer | Problem Solver",
        "Undergraduate B.Tech CSE (AI & ML) student at BCET, Durgapur (MAKAUT).",
        "Focused on Python, C, DSA, AI/ML fundamentals, and building practical applications.",
      ],
      projects: () => [
        "01. CampusPulse AI — AI-Powered Campus Management Platform (Gemini, Google AI Studio, Firebase, Google Stitch)",
        "02. Packewise — AI-Based Food Packaging Recommendation System (Hackathon Project)",
        "03. Smart Attendance System — Face Recognition-Based Attendance (Python, Face Recognition)",
      ],
      skills: () => [
        "Programming : Python, C",
        "CS Core     : Data Structures & Algorithms, Problem Solving",
        "AI & Data   : AI/ML, SQL, Pandas, NumPy, Data Analysis, Statistics",
        "Tools       : Git, GitHub, Firebase, Google AI Studio, VS Code, Jupyter Notebook",
      ],
      education: () => [
        "Degree     : B.Tech in Computer Science & Engineering (AI & ML)",
        "College    : Bengal College of Engineering and Technology, Durgapur",
        "University : Maulana Abul Kalam Azad University of Technology (MAKAUT), West Bengal",
        "Stage      : Undergraduate engineering student",
      ],
      contact: () => [
        `Status   : Open to Internships & Collaborations`,
        `Email    : ${PORTFOLIO_CONFIG.email || "Not configured yet (set PORTFOLIO_CONFIG.email in script.js)"}`,
        `LinkedIn : ${PORTFOLIO_CONFIG.linkedin || "Not configured yet (set PORTFOLIO_CONFIG.linkedin in script.js)"}`,
        `GitHub   : ${PORTFOLIO_CONFIG.githubUsername ? "https://github.com/" + PORTFOLIO_CONFIG.githubUsername : "Not configured yet (set PORTFOLIO_CONFIG.githubUsername in script.js)"}`,
      ],
    };

    function appendLine(text, variant = "out") {
      const div = document.createElement("div");
      div.className = `term-line term-line--${variant}`;
      div.textContent = text;
      output.appendChild(div);
      output.scrollTop = output.scrollHeight;
    }

    function runCommand(raw) {
      const cmd = raw.trim().toLowerCase();
      if (!cmd) {
        return;
      }

      history.unshift(cmd);
      historyIndex = -1;
      appendLine(`anish@portfolio:~$ ${cmd}`, "cmd");

      if (cmd === "clear") {
        output.innerHTML = "";
        return;
      }

      const handler = COMMANDS[cmd];
      if (handler) {
        handler().forEach((line) => appendLine(line, "out"));
      } else {
        appendLine(`Command not found: "${cmd}". Type 'help' to see available commands.`, "accent");
      }
    }

    appendLine("Welcome to Anish Banerjee's Portfolio CLI. Type 'help' to begin.", "accent");

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      runCommand(input.value);
      input.value = "";
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" && history.length) {
        e.preventDefault();
        historyIndex = Math.min(history.length - 1, historyIndex + 1);
        input.value = history[historyIndex];
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        historyIndex = Math.max(-1, historyIndex - 1);
        input.value = historyIndex >= 0 ? history[historyIndex] : "";
      }
    });

    document.querySelectorAll("[data-term-cmd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        runCommand(btn.getAttribute("data-term-cmd"));
        input.focus();
      });
    });
  }

  /* =========================================================
     Navigation, Cursor, Resume & Contact Form
     ========================================================= */
  function initNavigation() {
    const nav = document.getElementById("main-nav");
    const indicator = document.getElementById("nav-indicator");
    const navLinks = Array.from(document.querySelectorAll(".nav-link"));
    const sections = navLinks
      .map((link) => document.getElementById(link.getAttribute("data-section")))
      .filter(Boolean);

    let activeId = null;

    function moveIndicator(activeLink) {
      if (!indicator || !nav || !activeLink) {
        if (indicator) {
          indicator.style.opacity = "0";
        }
        return;
      }
      const navRect = nav.getBoundingClientRect();
      const linkRect = activeLink.getBoundingClientRect();
      indicator.style.width = `${linkRect.width}px`;
      indicator.style.transform = `translateX(${linkRect.left - navRect.left}px)`;
      indicator.style.opacity = "1";
    }

    function setActiveSection(id) {
      if (id === activeId) {
        return;
      }
      activeId = id;
      let matched = null;
      navLinks.forEach((link) => {
        const isMatch = link.getAttribute("data-section") === id;
        link.classList.toggle("is-active", isMatch);
        if (isMatch) {
          matched = link;
        }
      });
      moveIndicator(matched);
    }

    function updateActiveSectionFromScroll() {
      if (!sections.length) {
        return;
      }
      const scrollY = window.scrollY || window.pageYOffset;
      const nearBottom =
        scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;

      if (nearBottom) {
        setActiveSection(sections[sections.length - 1].id);
        return;
      }

      const threshold = Math.min(220, window.innerHeight * 0.32);
      let currentId = sections[0].id;
      for (let i = 0; i < sections.length; i++) {
        const rect = sections[i].getBoundingClientRect();
        if (rect.top <= threshold) {
          currentId = sections[i].id;
        } else {
          break;
        }
      }
      setActiveSection(currentId);
    }

    window.addEventListener("scroll", updateActiveSectionFromScroll, { passive: true });
    window.addEventListener("resize", () => {
      updateActiveSectionFromScroll();
      const active = document.querySelector(".nav-link.is-active");
      if (active) {
        moveIndicator(active);
      }
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        const active = document.querySelector(".nav-link.is-active");
        if (active) {
          moveIndicator(active);
        }
      });
    }

    updateActiveSectionFromScroll();

    const menuToggle = document.getElementById("menu-toggle");
    const mobileDrawer = document.getElementById("mobile-drawer");
    if (menuToggle && mobileDrawer) {
      menuToggle.addEventListener("click", () => {
        const expanded = menuToggle.getAttribute("aria-expanded") === "true";
        menuToggle.setAttribute("aria-expanded", String(!expanded));
        mobileDrawer.hidden = expanded;
      });

      mobileDrawer.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
          menuToggle.setAttribute("aria-expanded", "false");
          mobileDrawer.hidden = true;
        });
      });
    }
  }

  function initScrollReveal() {
    const revealEls = document.querySelectorAll(".reveal");
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
    );

    revealEls.forEach((el) => observer.observe(el));
  }

  function initCursorGlow() {
    const glow = document.getElementById("cursor-glow");
    if (!glow || prefersReducedMotion || !window.matchMedia("(pointer: fine)").matches) {
      return;
    }

    let targetX = -400;
    let targetY = -400;
    let currentX = -400;
    let currentY = -400;
    let active = false;

    window.addEventListener(
      "pointermove",
      (e) => {
        targetX = e.clientX;
        targetY = e.clientY;
        if (!active) {
          active = true;
          glow.style.opacity = "1";
          currentX = targetX;
          currentY = targetY;
          requestAnimationFrame(updateGlow);
        }
      },
      { passive: true }
    );

    document.addEventListener("mouseleave", () => {
      glow.style.opacity = "0";
      active = false;
    });

    function updateGlow() {
      if (!active) {
        return;
      }
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;
      glow.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      requestAnimationFrame(updateGlow);
    }
  }

  function initResumeAndContact() {
    const yearEl = document.getElementById("current-year");
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    document.querySelectorAll("[data-resume-action]").forEach((btn) => {
      btn.setAttribute("href", PORTFOLIO_CONFIG.resumePath);
      btn.setAttribute("download", "Anish_Banerjee_Resume.pdf");
      btn.addEventListener("click", () => {
        btn.classList.add("is-downloading");
        showToast("Downloading Anish_Banerjee_Resume.pdf...");
        window.setTimeout(() => {
          btn.classList.remove("is-downloading");
        }, 900);
      });
    });

    const metaList = document.getElementById("contact-meta-list");
    if (metaList) {
      const githubUrl = `https://github.com/${PORTFOLIO_CONFIG.githubUsername}`;
      const linkedinLabel = PORTFOLIO_CONFIG.linkedin
        .replace(/^https?:\/\/(www\.)?/, "")
        .replace(/\/$/, "");
      const githubLabel = `github.com/${PORTFOLIO_CONFIG.githubUsername}`;

      metaList.innerHTML = `
        <div class="contact-meta-item contact-meta-item--with-copy">
          <a href="mailto:${escapeHtml(PORTFOLIO_CONFIG.email)}" class="contact-meta-link" aria-label="Send email to ${escapeHtml(PORTFOLIO_CONFIG.email)}">
            <span class="contact-circle" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>
            </span>
            <span class="contact-meta-text">
              <small>EMAIL</small>
              <strong>${escapeHtml(PORTFOLIO_CONFIG.email)}</strong>
            </span>
          </a>
          <button type="button" class="contact-copy-btn" id="copy-email-btn" aria-label="Copy email address" title="Copy email">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span>Copy</span>
          </button>
        </div>

        <div class="contact-meta-item">
          <a href="${escapeHtml(PORTFOLIO_CONFIG.linkedin)}" target="_blank" rel="noopener noreferrer" class="contact-meta-link" aria-label="Visit LinkedIn profile">
            <span class="contact-circle" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
            </span>
            <span class="contact-meta-text">
              <small>LINKEDIN</small>
              <strong>${escapeHtml(linkedinLabel)}</strong>
            </span>
            <span class="contact-ext-arrow" aria-hidden="true">&nearr;</span>
          </a>
        </div>

        <div class="contact-meta-item">
          <a href="${escapeHtml(githubUrl)}" target="_blank" rel="noopener noreferrer" class="contact-meta-link" aria-label="Visit GitHub profile">
            <span class="contact-circle" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33c.85 0 1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z"/></svg>
            </span>
            <span class="contact-meta-text">
              <small>GITHUB</small>
              <strong>${escapeHtml(githubLabel)}</strong>
            </span>
            <span class="contact-ext-arrow" aria-hidden="true">&nearr;</span>
          </a>
        </div>

        <div class="contact-meta-item contact-meta-item--static">
          <span class="contact-circle" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 21s-6-5.7-6-10.5a6 6 0 1 1 12 0C18 15.3 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/></svg>
          </span>
          <span class="contact-meta-text">
            <small>AVAILABILITY</small>
            <strong>Open to Internships &amp; Collaborations &bull; Durgapur, India</strong>
          </span>
        </div>
      `;

      const copyEmailBtn = document.getElementById("copy-email-btn");
      if (copyEmailBtn) {
        copyEmailBtn.addEventListener("click", () => {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard
              .writeText(PORTFOLIO_CONFIG.email)
              .then(() => showToast(`Copied ${PORTFOLIO_CONFIG.email}`))
              .catch(() => showToast(PORTFOLIO_CONFIG.email));
          } else {
            showToast(PORTFOLIO_CONFIG.email);
          }
        });
      }
    }

    const form = document.getElementById("contact-form");
    const statusEl = document.getElementById("cf-status");
    const submitBtn = document.getElementById("cf-submit");

    if (form && statusEl && submitBtn) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = form.name.value.trim();
        const email = form.email.value.trim();
        const topic = form.topic.value;
        const message = form.message.value.trim();

        if (!name || !email || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          statusEl.style.color = "var(--red)";
          statusEl.textContent = "Please enter your name, a valid email address, and a message.";
          return;
        }

        if (PORTFOLIO_CONFIG.formEndpoint) {
          submitBtn.disabled = true;
          statusEl.style.color = "var(--text-secondary)";
          statusEl.textContent = "Sending message...";
          try {
            const res = await fetch(PORTFOLIO_CONFIG.formEndpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json", Accept: "application/json" },
              body: JSON.stringify({ name, email, topic, message }),
            });
            if (!res.ok) {
              throw new Error("Submission failed");
            }
            form.reset();
            statusEl.style.color = "#4ade80";
            statusEl.textContent = "Message sent successfully. Thank you for reaching out!";
          } catch (_) {
            statusEl.style.color = "var(--red)";
            statusEl.textContent = "Unable to send via form endpoint. Please try again later.";
          } finally {
            submitBtn.disabled = false;
          }
          return;
        }

        if (PORTFOLIO_CONFIG.email) {
          const subject = encodeURIComponent(`[Portfolio] ${topic} from ${name}`);
          const body = encodeURIComponent(`From: ${name} (${email})\nTopic: ${topic}\n\n${message}`);
          window.location.href = `mailto:${PORTFOLIO_CONFIG.email}?subject=${subject}&body=${body}`;
          statusEl.style.color = "var(--text-secondary)";
          statusEl.textContent = `Opening your mail app to send to ${PORTFOLIO_CONFIG.email}.`;
          return;
        }

        const formatted = `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\nMessage: ${message}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(formatted).catch(() => { });
        }
        statusEl.style.color = "var(--text-secondary)";
        statusEl.textContent =
          "Message validated & copied to clipboard. Configure PORTFOLIO_CONFIG.email or formEndpoint in script.js to enable direct delivery.";
      });
    }
  }

  /* =========================================================
     Bootstrap
     ========================================================= */
  if (canvas && ctx) {
    window.addEventListener("scroll", updateOnScroll, { passive: true });
    window.addEventListener("resize", () => {
      resizeCanvas();
      updateOnScroll();
    });

    if ("ResizeObserver" in window && heroRunway) {
      new ResizeObserver(() => updateOnScroll()).observe(heroRunway);
    }

    resizeCanvas();
    updateOnScroll();
    currentFrame = targetFrame;
    currentHeroProgress = targetHeroProgress;
    applyHeroStageTransforms(currentHeroProgress);
    preloadAllFrames();
    window.setTimeout(dismissLoader, 1600);
  } else {
    dismissLoader();
  }

  hydrateProjectCards();
  initCaseStudyModal();
  initGitHubSection();
  initTerminal();
  initNavigation();
  initScrollReveal();
  initCursorGlow();
  initResumeAndContact();
})();
