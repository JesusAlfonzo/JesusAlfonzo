import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT_DIR, "assets");

const OWNER = process.env.GITHUB_REPOSITORY_OWNER || "JesusAlfonzo";
const TOKEN = process.env.GITHUB_TOKEN || "";

const PROFILE = {
  name: "Jesus Alfonzo",
  handle: `@${OWNER}`,
  role: "Full-Stack Developer",
  nowLine1: "Construyendo ERP-IDI con TypeScript, Node.js, PostgreSQL y Redis.",
  nowLine2: "Manteniendo plataformas web en Astro y servicios backend en Go.",
};

const STACK = [
  { name: "TypeScript", kind: "lang" },
  { name: "Next.js", kind: "web" },
  { name: "Node.js", kind: "runtime" },
  { name: "Go", kind: "lang" },
  { name: "PostgreSQL", kind: "db" },
  { name: "Docker", kind: "infra" },
  { name: "Linux", kind: "os" },
];

const THEMES = {
  dark: {
    bg: "#09090b",
    card: "#18181b",
    border: "#27272a",
    textPrimary: "#fafafa",
    textSecondary: "#a1a1aa",
    textMuted: "#71717a",
    track: "#27272a",
    pillBg: "#09090b",
    bars: ["#fafafa", "#d4d4d8", "#a1a1aa", "#71717a"],
  },
  light: {
    bg: "#ffffff",
    card: "#fafafa",
    border: "#e4e4e7",
    textPrimary: "#09090b",
    textSecondary: "#52525b",
    textMuted: "#71717a",
    track: "#e4e4e7",
    pillBg: "#ffffff",
    bars: ["#09090b", "#3f3f46", "#71717a", "#a1a1aa"],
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

function truncate(value, maxLength) {
  const clean = String(value ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function formatMonthYear(isoDate) {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  return `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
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

async function fetchGraphQLContributions(owner) {
  if (!TOKEN) return null;
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          contributionCalendar {
            totalContributions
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
      body: JSON.stringify({ query, variables: { login: owner } }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const collection = json?.data?.user?.contributionsCollection;
    if (!collection) return null;
    const total = collection.contributionCalendar?.totalContributions;
    if (typeof total === "number") {
      return { value: total, label: "contribuciones (12m)" };
    }
    if (typeof collection.totalCommitContributions === "number") {
      return { value: collection.totalCommitContributions, label: "commits (12m)" };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchRecentCommitsFallback(owner) {
  try {
    const events = await fetchJson(
      `https://api.github.com/users/${encodeURIComponent(owner)}/events/public?per_page=100`
    );
    if (!Array.isArray(events)) {
      return { value: 0, label: "commits recientes" };
    }
    let commits = 0;
    for (const ev of events) {
      if (ev.type === "PushEvent") {
        const size = ev.payload?.size ?? ev.payload?.commits?.length ?? 1;
        commits += Number(size) || 0;
      }
    }
    return { value: commits, label: "commits recientes" };
  } catch {
    return { value: 0, label: "commits recientes" };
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

  // Fallback to primary repo languages if /languages calls were rate-limited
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

  const sorted = Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, bytes]) => ({
      name,
      percent: Math.max(1, Math.round((bytes / grandTotal) * 100)),
    }));

  return sorted;
}

async function gatherGitHubData() {
  const [user, repos, gqlMetric] = await Promise.all([
    fetchJson(`https://api.github.com/users/${encodeURIComponent(OWNER)}`),
    fetchJson(
      `https://api.github.com/users/${encodeURIComponent(OWNER)}/repos?sort=pushed&direction=desc&per_page=30&type=owner`
    ),
    fetchGraphQLContributions(OWNER),
  ]);

  const activity = gqlMetric || (await fetchRecentCommitsFallback(OWNER));

  const activeRepos = (Array.isArray(repos) ? repos : []).filter(
    (repo) =>
      !repo.fork &&
      !repo.archived &&
      repo.name.toLowerCase() !== OWNER.toLowerCase() &&
      repo.name.toLowerCase() !== `${OWNER.toLowerCase()}.github.io`
  );

  // Prefer active repos with descriptions when available, preserving recency order
  const withDescription = activeRepos.filter((r) => Boolean(r.description?.trim()));
  const withoutDescription = activeRepos.filter((r) => !r.description?.trim());
  const topRepos = [...withDescription, ...withoutDescription].slice(0, 3).map((repo) => ({
    name: repo.name,
    description:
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

function renderBentoSvg(data, theme) {
  const { publicRepos, activity, topRepos, languages } = data;

  const langRows = languages
    .map((lang, idx) => {
      const yBase = 128 + idx * 21;
      const barWidth = Math.max(6, Math.round((Math.min(lang.percent, 100) / 100) * 220));
      const barColor = theme.bars[idx] || theme.bars[theme.bars.length - 1];
      return `
    <text x="584" y="${yBase}" class="mono tiny" fill="${theme.textPrimary}">${escapeXml(truncate(lang.name, 16))}</text>
    <text x="804" y="${yBase}" text-anchor="end" class="mono tiny" fill="${theme.textMuted}">${lang.percent}%</text>
    <rect x="584" y="${yBase + 5}" width="220" height="4" rx="2" fill="${theme.track}" />
    <rect x="584" y="${yBase + 5}" width="${barWidth}" height="4" rx="2" fill="${barColor}" />`;
    })
    .join("\n");

  const projectRows = topRepos
    .map((repo, idx) => {
      const rowY = 276 + idx * 60;
      const divider =
        idx < topRepos.length - 1
          ? `<line x1="36" y1="${rowY + 46}" x2="530" y2="${rowY + 46}" stroke="${theme.border}" stroke-width="1" />`
          : "";
      const langText = truncate(repo.language, 12);
      const pillWidth = Math.max(46, langText.length * 6.8 + 16);
      const pillX = 530 - pillWidth;
      const dateX = pillX - 10;

      return `
    <text x="36" y="${rowY + 14}" class="sans repo-name" fill="${theme.textPrimary}">${escapeXml(truncate(repo.name, 28))}</text>
    <text x="${dateX}" y="${rowY + 13}" text-anchor="end" class="mono micro" fill="${theme.textMuted}">${escapeXml(repo.updated)}</text>
    <rect x="${pillX}" y="${rowY + 1}" width="${pillWidth}" height="18" rx="5" fill="${theme.pillBg}" stroke="${theme.border}" stroke-width="1" />
    <text x="${pillX + pillWidth / 2}" y="${rowY + 13}" text-anchor="middle" class="mono micro" fill="${theme.textSecondary}">${escapeXml(langText)}</text>
    <text x="36" y="${rowY + 34}" class="sans repo-desc" fill="${theme.textSecondary}">${escapeXml(truncate(repo.description, 68))}</text>
    ${divider}`;
    })
    .join("\n");

  const stackRows = STACK.map((item, idx) => {
    const y = 286 + idx * 25;
    return `
    <text x="584" y="${y}" class="mono stack-item" fill="${theme.textPrimary}">${escapeXml(item.name)}</text>
    <text x="804" y="${y}" text-anchor="end" class="mono micro" fill="${theme.textMuted}">${escapeXml(item.kind)}</text>`;
  }).join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="480" viewBox="0 0 840 480" role="img" aria-label="${escapeXml(PROFILE.name)} — GitHub Bento Overview">
  <title>${escapeXml(PROFILE.name)} (${escapeXml(PROFILE.handle)}) — ${escapeXml(PROFILE.role)}</title>
  <style>
    .sans {
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Helvetica, Arial, sans-serif;
    }
    .mono {
      font-family: ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Monaco, Consolas, monospace;
    }
    .label {
      font-size: 10px;
      font-weight: 600;
      letter-spacing: 0.08em;
    }
    .name {
      font-size: 26px;
      font-weight: 600;
      letter-spacing: -0.025em;
    }
    .role {
      font-size: 13.5px;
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
      font-weight: 500;
    }
    .tiny {
      font-size: 11px;
      font-weight: 500;
    }
    .micro {
      font-size: 10px;
      font-weight: 400;
    }
  </style>

  <!-- Canvas -->
  <rect width="840" height="480" rx="16" fill="${theme.bg}" />

  <!-- Card 1 (2 cols, row 1): Perfil / Now -->
  <g id="card-profile">
    <rect x="16" y="16" width="534" height="204" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1" />
    <text x="36" y="42" class="mono label" fill="${theme.textMuted}">PERFIL · NOW</text>
    <text x="530" y="42" text-anchor="end" class="mono tiny" fill="${theme.textSecondary}">${escapeXml(PROFILE.handle)}</text>

    <text x="36" y="84" class="sans name" fill="${theme.textPrimary}">${escapeXml(PROFILE.name)}</text>
    <text x="36" y="106" class="sans role" fill="${theme.textSecondary}">${escapeXml(PROFILE.role)}</text>

    <line x1="36" y1="128" x2="530" y2="128" stroke="${theme.border}" stroke-width="1" />

    <text x="36" y="156" class="sans body" fill="${theme.textPrimary}">${escapeXml(truncate(PROFILE.nowLine1, 68))}</text>
    <text x="36" y="178" class="sans body" fill="${theme.textSecondary}">${escapeXml(truncate(PROFILE.nowLine2, 68))}</text>
  </g>

  <!-- Card 2 (1 col, row 1): Actividad -->
  <g id="card-activity">
    <rect x="564" y="16" width="260" height="204" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1" />
    <text x="584" y="42" class="mono label" fill="${theme.textMuted}">ACTIVIDAD</text>
    <text x="804" y="42" text-anchor="end" class="mono micro" fill="${theme.textMuted}">${escapeXml(`${publicRepos} repos`)}</text>

    <text x="584" y="82" class="mono metric" fill="${theme.textPrimary}">${escapeXml(activity.value.toLocaleString("en-US"))}</text>
    <text x="584" y="100" class="sans micro" fill="${theme.textSecondary}">${escapeXml(activity.label)}</text>

    <line x1="584" y1="112" x2="804" y2="112" stroke="${theme.border}" stroke-width="1" />
${langRows}
  </g>

  <!-- Card 3 (2 cols, row 2): Proyectos Activos -->
  <g id="card-projects">
    <rect x="16" y="234" width="534" height="230" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1" />
    <text x="36" y="260" class="mono label" fill="${theme.textMuted}">PROYECTOS ACTIVOS</text>
    <text x="530" y="260" text-anchor="end" class="mono micro" fill="${theme.textMuted}">GitHub · Recientes</text>
${projectRows}
  </g>

  <!-- Card 4 (1 col, row 2): Stack & Entorno -->
  <g id="card-stack">
    <rect x="564" y="234" width="260" height="230" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1" />
    <text x="584" y="260" class="mono label" fill="${theme.textMuted}">STACK &amp; ENTORNO</text>
    <line x1="584" y1="270" x2="804" y2="270" stroke="${theme.border}" stroke-width="1" />
${stackRows}
  </g>
</svg>
`;
}

async function main() {
  const data = await gatherGitHubData();
  await mkdir(ASSETS_DIR, { recursive: true });

  const darkSvg = renderBentoSvg(data, THEMES.dark);
  const lightSvg = renderBentoSvg(data, THEMES.light);

  await Promise.all([
    writeFile(path.join(ASSETS_DIR, "bento-dark.svg"), darkSvg, "utf8"),
    writeFile(path.join(ASSETS_DIR, "bento-light.svg"), lightSvg, "utf8"),
  ]);

  console.log(
    `Generated assets/bento-dark.svg and assets/bento-light.svg for @${OWNER} (${data.publicRepos} repos, ${data.activity.value} ${data.activity.label}).`
  );
}

main().catch((err) => {
  console.error("Failed to generate Bento SVGs:", err);
  process.exit(1);
});
