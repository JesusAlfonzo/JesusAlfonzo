import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT_DIR, "assets");
const FONTS_DIR = path.join(ASSETS_DIR, "fonts");

const OWNER = process.env.GITHUB_REPOSITORY_OWNER || "JesusAlfonzo";
const TOKEN = process.env.GITHUB_TOKEN || "";

const PROFILE = {
  name: "Jesús Alfonzo",
  handle: `@${OWNER}`,
  role: "Full-Stack Developer",
  location: "CARACAS, VE · UTC-4",
  now: "ERP-IDI (TypeScript, Node.js, PostgreSQL) y plataformas web en Astro.",
};

// Optional overrides for repository descriptions rendered in 03 / WORK
const CUSTOM_DESCRIPTIONS = {
  "ERP-IDI": "ERP operativo y administrativo para el Instituto de Inmunología (UCV).",
  IDI: "Portal web institucional del Instituto de Inmunología (UCV).",
  casa: "Sistema web para el control y registro de ventas en casa.",
};

const STACK_COLUMNS = {
  core: ["TypeScript", "Next.js", "Node.js", "Go"],
  infra: ["PostgreSQL", "Docker", "Linux", "Redis"],
};

const LINK_MODULES = [
  {
    slug: "portfolio",
    label: "PORTFOLIO",
    icon: `<circle cx="7" cy="7" r="5.5" />
      <path d="M1.5 7h11" />
      <path d="M7 1.5a8.5 8.5 0 0 1 2.4 5.5A8.5 8.5 0 0 1 7 12.5a8.5 8.5 0 0 1-2.4-5.5A8.5 8.5 0 0 1 7 1.5z" />`,
  },
  {
    slug: "linkedin",
    label: "LINKEDIN",
    icon: `<path d="M9.5 5.2a3.2 3.2 0 0 1 3.2 3.2v4.1h-2.1V8.4a1.1 1.1 0 0 0-2.2 0v4.1H6.3V8.4a3.2 3.2 0 0 1 3.2-3.2z" />
      <rect x="1.5" y="5.5" width="2.1" height="7" />
      <circle cx="2.55" cy="2.6" r="1.15" />`,
  },
  {
    slug: "email",
    label: "EMAIL",
    icon: `<rect x="1.5" y="2.75" width="11" height="8.5" rx="1.2" />
      <path d="M1.8 3.5L7 7.6l5.2-4.1" />`,
  },
];

const THEMES = {
  dark: {
    bg: "#22272e",
    border: "#444c56",
    innerBorder: "#373e47",
    textPrimary: "#cdd9e5",
    textSecondary: "#768390",
    textMuted: "#768390",
    track: "#2d333b",
    ink: "#cdd9e5",
    barColors: ["#cdd9e5", "#768390", "#545d68", "#373e47"],
    statusDot: "#57ab5a",
  },
  light: {
    bg: "#ffffff",
    border: "#e4e4e7",
    innerBorder: "#e4e4e7",
    textPrimary: "#09090b",
    textSecondary: "#52525b",
    textMuted: "#71717a",
    track: "#f4f4f5",
    ink: "#09090b",
    barColors: null,
    statusDot: "#16a34a",
  },
};

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateWordSafe(value, maxLength) {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;

  const slice = clean.slice(0, Math.max(0, maxLength - 1));
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
  const trimmed = cut.replace(/[\s.,;:!?·\-–—(]+$/g, "");
  return `${trimmed}…`;
}

function formatMonthYear(isoDate) {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  return `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function buildLast30DayKeys() {
  const keys = [];
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    keys.push(d.toISOString().slice(0, 10));
  }
  return keys;
}

function apiHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "bento-svg-generator",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (TOKEN) {
    headers.Authorization = `Bearer ${TOKEN}`;
  }
  return headers;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: apiHeaders() });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchGraphQLActivity30d(owner) {
  if (!TOKEN) return null;
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29));
  const query = `
    query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;
  try {
    const res = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {
        ...apiHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query,
        variables: {
          login: owner,
          from: from.toISOString(),
          to: now.toISOString(),
        },
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const cal = json?.data?.user?.contributionsCollection?.contributionCalendar;
    if (!cal) return null;

    const byDate = new Map();
    for (const week of cal.weeks || []) {
      for (const day of week.contributionDays || []) {
        byDate.set(day.date, day.contributionCount || 0);
      }
    }
    const keys = buildLast30DayKeys();
    const daily = keys.map((k) => byDate.get(k) || 0);
    const total =
      typeof cal.totalContributions === "number"
        ? cal.totalContributions
        : daily.reduce((sum, n) => sum + n, 0);

    return { value: total, label: "contribuciones", daily };
  } catch {
    return null;
  }
}

async function fetchRestActivity30d(owner) {
  const keys = buildLast30DayKeys();
  const byDate = new Map(keys.map((k) => [k, 0]));
  try {
    const events = await fetchJson(
      `https://api.github.com/users/${encodeURIComponent(owner)}/events/public?per_page=100`
    );
    if (!Array.isArray(events)) {
      return { value: 0, label: "commits", daily: keys.map(() => 0) };
    }

    let commitsTotal = 0;
    for (const ev of events) {
      const dayKey = typeof ev.created_at === "string" ? ev.created_at.slice(0, 10) : "";
      if (ev.type === "PushEvent") {
        const size = Number(ev.payload?.size ?? ev.payload?.commits?.length ?? 1) || 1;
        commitsTotal += size;
        if (byDate.has(dayKey)) {
          byDate.set(dayKey, byDate.get(dayKey) + size);
        }
      } else if (byDate.has(dayKey)) {
        byDate.set(dayKey, byDate.get(dayKey) + 1);
      }
    }

    const daily = keys.map((k) => byDate.get(k) || 0);
    const windowSum = daily.reduce((sum, n) => sum + n, 0);
    return {
      value: commitsTotal || windowSum,
      label: "commits",
      daily,
    };
  } catch {
    return { value: 0, label: "commits", daily: keys.map(() => 0) };
  }
}

async function fetchLanguageDistribution(owner, activeRepos) {
  const totals = new Map();
  const sample = activeRepos.slice(0, 10);

  const results = await Promise.allSettled(
    sample.map((repo) =>
      fetchJson(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo.name)}/languages`
      )
    )
  );

  for (const result of results) {
    if (result.status === "fulfilled" && result.value && typeof result.value === "object") {
      for (const [lang, bytes] of Object.entries(result.value)) {
        if (typeof bytes === "number" && bytes > 0) {
          totals.set(lang, (totals.get(lang) || 0) + bytes);
        }
      }
    }
  }

  if (totals.size === 0) {
    for (const repo of activeRepos) {
      if (repo.language) {
        totals.set(repo.language, (totals.get(repo.language) || 0) + 1);
      }
    }
  }

  const grandTotal = Array.from(totals.values()).reduce((sum, v) => sum + v, 0);
  if (grandTotal === 0) {
    return [
      { name: "TypeScript", percent: 55 },
      { name: "Astro", percent: 20 },
      { name: "Go", percent: 15 },
      { name: "Python", percent: 10 },
    ];
  }

  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, bytes]) => ({
      name,
      percent: Math.max(1, Math.round((bytes / grandTotal) * 100)),
    }));
}

const FALLBACK_DATA = {
  publicRepos: 37,
  activity: {
    value: 26,
    label: "commits",
    daily: [2, 0, 3, 0, 2, 1, 2, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 1, 0, 0, 6, 0, 0],
  },
  topRepos: [
    {
      name: "ERP-IDI",
      description: CUSTOM_DESCRIPTIONS["ERP-IDI"],
      language: "TypeScript",
      updated: "Dic 2026",
    },
    {
      name: "IDI",
      description: CUSTOM_DESCRIPTIONS.IDI,
      language: "Astro",
      updated: "Dic 2026",
    },
    {
      name: "casa",
      description: CUSTOM_DESCRIPTIONS.casa,
      language: "TypeScript",
      updated: "Nov 2026",
    },
  ],
  languages: [
    { name: "TypeScript", percent: 91 },
    { name: "Go", percent: 3 },
    { name: "JavaScript", percent: 2 },
    { name: "HTML", percent: 2 },
  ],
};

async function gatherGitHubData() {
  let user;
  let repos;
  let gqlActivity;

  try {
    [user, repos, gqlActivity] = await Promise.all([
      fetchJson(`https://api.github.com/users/${encodeURIComponent(OWNER)}`),
      fetchJson(
        `https://api.github.com/users/${encodeURIComponent(OWNER)}/repos?sort=pushed&direction=desc&per_page=30&type=owner`
      ),
      fetchGraphQLActivity30d(OWNER),
    ]);
  } catch (err) {
    if (!TOKEN && /403|429/.test(String(err?.message))) {
      console.warn("GitHub API rate limit reached without GITHUB_TOKEN; using cached fallback data.");
      return FALLBACK_DATA;
    }
    throw err;
  }

  const activity = gqlActivity || (await fetchRestActivity30d(OWNER));

  const activeRepos = (Array.isArray(repos) ? repos : []).filter(
    (repo) =>
      !repo.fork &&
      !repo.archived &&
      repo.name.toLowerCase() !== OWNER.toLowerCase() &&
      repo.name.toLowerCase() !== `${OWNER.toLowerCase()}.github.io`
  );

  const withDescription = activeRepos.filter(
    (r) => Boolean(CUSTOM_DESCRIPTIONS[r.name] || r.description?.trim())
  );
  const withoutDescription = activeRepos.filter(
    (r) => !CUSTOM_DESCRIPTIONS[r.name] && !r.description?.trim()
  );

  const topRepos = [...withDescription, ...withoutDescription].slice(0, 3).map((repo) => ({
    name: repo.name,
    description:
      CUSTOM_DESCRIPTIONS[repo.name] ||
      repo.description?.trim() ||
      (repo.language ? `Proyecto activo desarrollado en ${repo.language}.` : "Repositorio activo."),
    language: repo.language || "Code",
    updated: formatMonthYear(repo.pushed_at || repo.updated_at),
  }));

  const languages = await fetchLanguageDistribution(OWNER, activeRepos);

  return {
    publicRepos: typeof user?.public_repos === "number" ? user.public_repos : activeRepos.length,
    activity,
    topRepos,
    languages,
  };
}

async function loadEmbeddedFonts() {
  const fontSpecs = [
    { key: "sans400", family: "Geist Sans", weight: 400, file: "geist-sans-400.woff2" },
    { key: "sans600", family: "Geist Sans", weight: 600, file: "geist-sans-600.woff2" },
    { key: "mono400", family: "Geist Mono", weight: 400, file: "geist-mono-400.woff2" },
    { key: "mono600", family: "Geist Mono", weight: 600, file: "geist-mono-600.woff2" },
  ];

  const entries = await Promise.all(
    fontSpecs.map(async ({ key, family, weight, file }) => {
      const buf = await readFile(path.join(FONTS_DIR, file));
      const b64 = buf.toString("base64");
      const css = `    @font-face {
      font-family: '${family}';
      font-style: normal;
      font-weight: ${weight};
      src: url(data:font/woff2;base64,${b64}) format('woff2');
    }`;
      return [key, css];
    })
  );

  const map = Object.fromEntries(entries);
  return {
    allCss: entries.map(([, css]) => css).join("\n"),
    monoCss: map.mono400,
  };
}

function buildSparkline(daily, x0, y0, width, height) {
  const points = Array.isArray(daily) && daily.length > 1 ? daily : Array(30).fill(0);
  const maxVal = Math.max(1, ...points);
  const stepX = width / (points.length - 1);

  const coords = points.map((val, i) => {
    const x = +(x0 + i * stepX).toFixed(1);
    const y = +(y0 + height - (val / maxVal) * (height - 2) - 1).toFixed(1);
    return [x, y];
  });

  const linePath = coords
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`)
    .join(" ");

  const baselineY = +(y0 + height).toFixed(1);
  const areaPath = `${linePath} L${coords[coords.length - 1][0]} ${baselineY} L${coords[0][0]} ${baselineY} Z`;

  return { linePath, areaPath };
}

function renderBentoSvg(data, theme, fontCss) {
  const { publicRepos, activity, topRepos, languages } = data;

  // Sparkline above language bar (x=580..816, y=104..124)
  const spark = buildSparkline(activity.daily, 580, 104, 236, 20);

  // Monochrome stacked language bar (width 236px, x=580..816, y=136)
  const barTotalWidth = 236;
  const barGap = 2;
  const barOpacities = [1, 0.55, 0.32, 0.16];
  const usableWidth = barTotalWidth - barGap * Math.max(0, languages.length - 1);
  const percentSum = languages.reduce((sum, l) => sum + l.percent, 0) || 100;
  const rawWidths = languages.map((l) =>
    Math.max(4, Math.round((l.percent / percentSum) * usableWidth))
  );
  const widthDiff = rawWidths.reduce((a, b) => a + b, 0) - usableWidth;
  if (rawWidths.length > 0) {
    rawWidths[0] = Math.max(4, rawWidths[0] - widthDiff);
  }

  let cursorX = 580;
  const langSegments = languages
    .map((_, idx) => {
      const segW = rawWidths[idx];
      const x = cursorX;
      cursorX += segW + barGap;
      if (theme.barColors) {
        const fill = theme.barColors[idx] ?? theme.barColors[theme.barColors.length - 1];
        return `    <rect x="${x}" y="136" width="${segW}" height="4" rx="1" fill="${fill}" />`;
      }
      const opacity = barOpacities[idx] ?? 0.16;
      return `    <rect x="${x}" y="136" width="${segW}" height="4" rx="1" fill="${theme.ink}" fill-opacity="${opacity}" />`;
    })
    .join("\n");

  // 2x2 language legend grid below bar (col 1: 580..690, col 2: 706..816)
  const langLegend = languages
    .slice(0, 4)
    .map((lang, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const colX = col === 0 ? 580 : 706;
      const pctX = col === 0 ? 690 : 816;
      const y = 164 + row * 22;
      const dotAttrs = theme.barColors
        ? `fill="${theme.barColors[idx] ?? theme.barColors[theme.barColors.length - 1]}"`
        : `fill="${theme.ink}" fill-opacity="${barOpacities[idx] ?? 0.16}"`;
      return `    <circle cx="${colX + 3}" cy="${y - 3.5}" r="3" ${dotAttrs} />
    <text x="${colX + 12}" y="${y}" class="mono legend-name" fill="${theme.textSecondary}">${escapeXml(truncateWordSafe(lang.name, 11))}</text>
    <text x="${pctX}" y="${y}" text-anchor="end" class="mono legend-pct" fill="${theme.textMuted}">${lang.percent}%</text>`;
    })
    .join("\n");

  // PROYECTOS rows
  const projectRows = topRepos
    .map((repo, idx) => {
      const y = 290 + idx * 62;
      const divider =
        idx < topRepos.length - 1
          ? `    <line x1="24" y1="${y + 38}" x2="532" y2="${y + 38}" stroke="${theme.innerBorder}" stroke-width="1" />`
          : "";
      const meta = [truncateWordSafe(repo.language, 14), repo.updated].filter(Boolean).join(" · ");
      return `
    <text x="24" y="${y}" class="sans repo-name" fill="${theme.textPrimary}">${escapeXml(truncateWordSafe(repo.name, 26))}<tspan dx="10" class="mono meta" fill="${theme.textMuted}">${escapeXml(meta)}</tspan></text>
    <text x="24" y="${y + 19}" class="sans repo-desc" fill="${theme.textSecondary}">${escapeXml(truncateWordSafe(repo.description, 74))}</text>
${divider}`;
    })
    .join("\n");

  // 04 / STACK — 2 balanced columns (CORE at x=580, INFRA at x=706)
  const coreItems = STACK_COLUMNS.core
    .map(
      (item, idx) =>
        `    <text x="580" y="${318 + idx * 28}" class="mono stack-item" fill="${theme.textPrimary}">${escapeXml(item)}</text>`
    )
    .join("\n");

  const infraItems = STACK_COLUMNS.infra
    .map(
      (item, idx) =>
        `    <text x="706" y="${318 + idx * 28}" class="mono stack-item" fill="${theme.textPrimary}">${escapeXml(item)}</text>`
    )
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="480" viewBox="0 0 840 480" role="img" aria-label="${escapeXml(PROFILE.name)} — GitHub Overview">
  <title>${escapeXml(PROFILE.name)} (${escapeXml(PROFILE.handle)}) — ${escapeXml(PROFILE.role)}</title>
  <style>
${fontCss}
    .sans {
      font-family: 'Geist Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
    }
    .mono {
      font-family: 'Geist Mono', ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
    }
    .label {
      font-size: 10px;
      font-weight: 400;
      letter-spacing: 0.12em;
    }
    .sublabel {
      font-size: 9.5px;
      font-weight: 400;
      letter-spacing: 0.12em;
    }
    .name {
      font-size: 28px;
      font-weight: 600;
      letter-spacing: -0.03em;
    }
    .role {
      font-size: 13px;
      font-weight: 400;
    }
    .body {
      font-size: 12.5px;
      font-weight: 400;
    }
    .metric {
      font-size: 30px;
      font-weight: 600;
      letter-spacing: -0.03em;
    }
    .repo-name {
      font-size: 13.5px;
      font-weight: 600;
    }
    .repo-desc {
      font-size: 12px;
      font-weight: 400;
    }
    .stack-item {
      font-size: 12px;
      font-weight: 400;
    }
    .meta {
      font-size: 10.5px;
      font-weight: 400;
    }
    .legend-name {
      font-size: 10.5px;
      font-weight: 400;
    }
    .legend-pct {
      font-size: 10px;
      font-weight: 400;
    }
  </style>

  <!-- Architectural frame -->
  <rect x="0.5" y="0.5" width="839" height="479" rx="3" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />

  <!-- Structural 1px grid dividers -->
  <line x1="0.5" y1="216" x2="839.5" y2="216" stroke="${theme.border}" stroke-width="1" />
  <line x1="556" y1="0.5" x2="556" y2="479.5" stroke="${theme.border}" stroke-width="1" />

  <!-- PERFIL -->
  <g id="cell-profile">
    <text x="24" y="34" class="mono label" fill="${theme.textMuted}">PERFIL</text>
    <text x="532" y="34" text-anchor="end" class="mono label" fill="${theme.textMuted}">${escapeXml(PROFILE.location)}</text>

    <text x="24" y="88" class="sans name" fill="${theme.textPrimary}">${escapeXml(PROFILE.name)}</text>
    <text x="24" y="112" class="sans role" fill="${theme.textSecondary}">${escapeXml(PROFILE.role)}<tspan dx="10" class="mono meta" fill="${theme.textMuted}">${escapeXml(PROFILE.handle)}</tspan></text>

    <text x="24" y="158" class="sans body" fill="${theme.textSecondary}">${escapeXml(truncateWordSafe(PROFILE.now, 74))}</text>

    <circle cx="27" cy="186" r="2.5" fill="${theme.statusDot}" />
    <text x="36" y="189" class="mono label" fill="${theme.textMuted}">ACTIVO</text>
  </g>

  <!-- MÉTRICAS -->
  <g id="cell-metrics">
    <text x="580" y="34" class="mono label" fill="${theme.textMuted}">MÉTRICAS</text>
    <text x="816" y="34" text-anchor="end" class="mono label" fill="${theme.textMuted}">ÚLTIMOS 30D</text>

    <text x="580" y="80" class="sans metric" fill="${theme.textPrimary}">${escapeXml(activity.value.toLocaleString("en-US"))}<tspan dx="10" class="mono meta" fill="${theme.textMuted}">${escapeXml(`${activity.label} · ${publicRepos} repos`)}</tspan></text>

    <path d="${spark.areaPath}" fill="${theme.ink}" fill-opacity="0.06" />
    <path d="${spark.linePath}" fill="none" stroke="${theme.ink}" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />

    <rect x="580" y="136" width="${barTotalWidth}" height="4" rx="1" fill="${theme.track}" />
${langSegments}

${langLegend}
  </g>

  <!-- PROYECTOS -->
  <g id="cell-work">
    <text x="24" y="250" class="mono label" fill="${theme.textMuted}">PROYECTOS</text>
    <text x="532" y="250" text-anchor="end" class="mono label" fill="${theme.textMuted}">RECIENTES</text>
${projectRows}
  </g>

  <!-- STACK -->
  <g id="cell-stack">
    <text x="580" y="250" class="mono label" fill="${theme.textMuted}">STACK</text>
    <text x="816" y="250" text-anchor="end" class="mono label" fill="${theme.textMuted}">CORE E INFRA</text>

    <text x="580" y="288" class="mono sublabel" fill="${theme.textMuted}">CORE</text>
${coreItems}

    <text x="706" y="288" class="mono sublabel" fill="${theme.textMuted}">INFRA</text>
${infraItems}
  </g>
</svg>
`;
}

function renderLinkModuleSvg(mod, theme, monoFontCss) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="274" height="40" viewBox="0 0 274 40" role="img" aria-label="${escapeXml(mod.label)}">
  <title>${escapeXml(mod.label)}</title>
  <style>
${monoFontCss}
    .mono {
      font-family: 'Geist Mono', ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
    }
    .link-label {
      font-size: 11px;
      font-weight: 400;
      letter-spacing: 0.08em;
    }
    .arrow {
      font-size: 12px;
      font-weight: 400;
    }
  </style>

  <rect x="0.5" y="0.5" width="273" height="39" rx="3" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1" />

  <g transform="translate(14, 13)" fill="none" stroke="${theme.textSecondary}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      ${mod.icon}
  </g>

  <text x="36" y="24" class="mono link-label" fill="${theme.textPrimary}">${escapeXml(mod.label)}</text>
  <text x="260" y="24" text-anchor="end" class="mono arrow" fill="${theme.textSecondary}">&#x2197;</text>
</svg>
`;
}

async function main() {
  const [data, fonts] = await Promise.all([gatherGitHubData(), loadEmbeddedFonts()]);
  await mkdir(ASSETS_DIR, { recursive: true });

  const darkSvg = renderBentoSvg(data, THEMES.dark, fonts.allCss);
  const lightSvg = renderBentoSvg(data, THEMES.light, fonts.allCss);

  const writes = [
    writeFile(path.join(ASSETS_DIR, "bento-dark.svg"), darkSvg, "utf8"),
    writeFile(path.join(ASSETS_DIR, "bento-light.svg"), lightSvg, "utf8"),
  ];

  for (const mod of LINK_MODULES) {
    writes.push(
      writeFile(
        path.join(ASSETS_DIR, `link-${mod.slug}-dark.svg`),
        renderLinkModuleSvg(mod, THEMES.dark, fonts.monoCss),
        "utf8"
      ),
      writeFile(
        path.join(ASSETS_DIR, `link-${mod.slug}-light.svg`),
        renderLinkModuleSvg(mod, THEMES.light, fonts.monoCss),
        "utf8"
      )
    );
  }

  await Promise.all(writes);

  console.log(
    `Generated bento SVGs (${(Buffer.byteLength(darkSvg, "utf8") / 1024).toFixed(1)} KB) and ${LINK_MODULES.length * 2} link modules for @${OWNER}.`
  );
}

main().catch((err) => {
  console.error("Failed to generate Bento SVGs:", err);
  process.exit(1);
});
