#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const VIEWPORTS = [
  { name: "390x844", width: 390, height: 844, touch: true },
  { name: "427x952", width: 427, height: 952, touch: true },
  { name: "1280x800", width: 1280, height: 800, touch: false },
  { name: "768x1024", width: 768, height: 1024, touch: true },
  { name: "1024x768", width: 1024, height: 768, touch: true },
  { name: "820x1180", width: 820, height: 1180, touch: true },
  { name: "1180x820", width: 1180, height: 820, touch: true },
  { name: "1024x1366", width: 1024, height: 1366, touch: true },
  { name: "1366x1024", width: 1366, height: 1024, touch: false },
  { name: "1440x900", width: 1440, height: 900, touch: false },
];

const INTENTIONAL_HORIZONTAL_MODULES = new Set([
  "proyecto-gantt",
  "proyecto-tablero",
]);

function parseArgs(argv) {
  const args = {
    url: process.env.AGENDA_QA_URL || "http://100.93.106.34:4195",
    tag: "",
    outDir: "/home/diazpolanco13/proyectos/agenda/capturas/qa",
    modules: null,
    viewports: null,
    credsFile: "/home/diazpolanco13/proyectos/agenda/ASISTENTE-CREDENCIAL.txt",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--url" && argv[i + 1]) args.url = argv[++i];
    else if (a === "--tag" && argv[i + 1]) args.tag = argv[++i];
    else if (a === "--out-dir" && argv[i + 1]) args.outDir = argv[++i];
    else if (a === "--modules" && argv[i + 1])
      args.modules = new Set(
        argv[++i]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
    else if (a === "--viewports" && argv[i + 1])
      args.viewports = new Set(
        argv[++i]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
    else if (a === "--creds" && argv[i + 1]) args.credsFile = argv[++i];
  }
  return args;
}

function loadPlaywright() {
  const candidates = [
    "playwright",
    "playwright-core",
    "/home/diazpolanco13/.npm/_npx/9833c18b2d85bc59/node_modules/playwright",
  ];
  for (const mod of candidates) {
    try {
      return require(mod);
    } catch {
      // try next
    }
  }
  throw new Error(
    "No se encontró playwright en rutas locales ni en npx cache.",
  );
}

function findChromeExecutable() {
  const cacheDir = path.join(os.homedir(), ".cache", "ms-playwright");
  if (!fs.existsSync(cacheDir)) return undefined;
  const entries = fs.readdirSync(cacheDir).sort().reverse();
  for (const dir of entries) {
    if (!dir.startsWith("chromium-")) continue;
    const base = path.join(cacheDir, dir);
    for (const sub of [
      "chrome-linux-arm64",
      "chrome-linux64",
      "chrome-linux",
    ]) {
      const bin = path.join(base, sub, "chrome");
      if (fs.existsSync(bin)) return bin;
    }
  }
  return undefined;
}

function readCredentials(credsFile) {
  const raw = fs.readFileSync(credsFile, "utf8");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let email = "";
  let password = "";
  for (const line of lines) {
    const mEmail = line.match(/^(?:email|correo|usuario|user)\s*[:=]\s*(.+)$/i);
    const mPass = line.match(
      /^(?:password|clave|contrase[nñ]a|pass)\s*[:=]\s*(.+)$/i,
    );
    if (mEmail) email = mEmail[1].trim();
    else if (mPass) password = mPass[1].trim();
  }
  if (!email && lines.length >= 2) {
    email = lines[0];
    password = lines[1];
  }
  if (!email || !password) {
    throw new Error("Credenciales QA incompletas.");
  }
  return { email, password };
}

function isDevWsNoise(text) {
  return (
    text.includes("WebSocket is closed before the connection is established") ||
    text.includes("[vite] connecting") ||
    text.includes("[vite] connected")
  );
}

function isReactWarning(text) {
  return (
    text.includes("Warning:") ||
    text.includes("Hydration") ||
    text.includes("Each child in a list") ||
    text.includes("validateDOMNesting") ||
    text.includes("cannot appear as a descendant") ||
    text.includes("A component is changing")
  );
}

async function discoverContextIds(page) {
  const wsMatch = page.url().match(/\/dashboard\/workspace\/([^/]+)/);
  const workspaceId = wsMatch ? wsMatch[1] : "";
  const projects = await page.evaluate(async (id) => {
    const r = await fetch(
      `/api/project?workspaceId=${encodeURIComponent(id)}`,
      {
        credentials: "include",
      },
    );
    return r.ok ? r.json() : [];
  }, workspaceId);
  const projectId = projects[0]?.id || "";
  let taskId = "";
  if (projectId) {
    taskId = await page.evaluate(async (pid) => {
      const r = await fetch(
        `/api/task/tasks/${encodeURIComponent(pid)}?page=1&limit=20`,
        {
          credentials: "include",
        },
      );
      if (!r.ok) return "";
      const json = await r.json();
      const data = json?.data ?? json;
      const pools = [
        ...(data?.columns ?? []).flatMap((c) => c.tasks ?? []),
        ...(data?.plannedTasks ?? []),
        ...(data?.archivedTasks ?? []),
      ];
      return pools[0]?.id || "";
    }, projectId);
  }
  return { workspaceId, projectId, taskId };
}

async function inspectPageMetrics(page, { checkTouchTargets }) {
  return page.evaluate(
    ({ checkTouch }) => {
      const innerWidth = window.innerWidth;
      const innerHeight = window.innerHeight;
      const docScrollWidth = document.documentElement.scrollWidth;
      const bodyScrollWidth = document.body ? document.body.scrollWidth : 0;
      const scrollWidth = Math.max(docScrollWidth, bodyScrollWidth);
      const overflowPx = Math.max(0, scrollWidth - innerWidth);

      const overflowOffenders = [];
      if (overflowPx > 1) {
        const all = document.querySelectorAll("body *");
        for (const el of all) {
          const style = getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden")
            continue;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          if (rect.right > innerWidth + 2) {
            // Ignore elements clipped inside an overflow-x scroll/hidden ancestor
            let p = el.parentElement;
            let insideScrollOrHidden = false;
            while (p && p !== document.body) {
              const ps = getComputedStyle(p);
              if (
                ps.overflowX === "auto" ||
                ps.overflowX === "scroll" ||
                ps.overflowX === "hidden" ||
                ps.overflowX === "clip"
              ) {
                insideScrollOrHidden = true;
                break;
              }
              p = p.parentElement;
            }
            if (!insideScrollOrHidden) {
              overflowOffenders.push({
                tag: el.tagName.toLowerCase(),
                cls: String(el.className || "").slice(0, 70),
                text: (el.textContent || "").trim().slice(0, 40),
                right: Math.round(rect.right),
                over: Math.round(rect.right - innerWidth),
              });
              if (overflowOffenders.length >= 8) break;
            }
          }
        }
      }

      const smallTargets = [];
      let interactiveCount = 0;
      if (checkTouch) {
        const controls = document.querySelectorAll(
          'button, a[href], [role="button"], [role="tab"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select',
        );
        for (const el of controls) {
          const style = getComputedStyle(el);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.pointerEvents === "none" ||
            Number.parseFloat(style.opacity || "1") === 0
          ) {
            continue;
          }
          const rect = el.getBoundingClientRect();
          if (rect.width < 4 || rect.height < 4) continue;
          if (rect.bottom < 0 || rect.top > innerHeight) continue;
          // Skip tiny inline markdown/breadcrumb/sr-only links or hidden mobile/desktop elems
          if (el.closest('[aria-hidden="true"]')) continue;
          // Falso positivo: elementos ocultos visualmente solo para lectores de pantalla (.sr-only)
          if (el.classList.contains("sr-only") || el.closest(".sr-only"))
            continue;
          interactiveCount += 1;
          // Target requirement: >= 44px on height OR both dimensions? Standard WCAG/Apple HIG: min 44x44 for primary touch buttons; flag if height < 44 AND width < 140, or height < 36
          const minSide = Math.min(rect.width, rect.height);
          if (rect.height < 44 && (rect.width < 44 || rect.height < 40)) {
            const label =
              el.getAttribute("aria-label") ||
              el.getAttribute("title") ||
              (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40) ||
              el.tagName.toLowerCase();
            smallTargets.push({
              tag: el.tagName.toLowerCase(),
              label,
              w: Math.round(rect.width),
              h: Math.round(rect.height),
              minSide: Math.round(minSide),
            });
          }
        }
      }

      // Check critical clipped/truncated texts (sidebar workspace switcher, buttons, headings, tabs, KPIs)
      const clippedTexts = [];
      const textEls = document.querySelectorAll(
        "h1, h2, [data-sidebar='menu-button'] span.truncate, [role='dialog'] button span.truncate, [role='tab'], [aria-label='Indicadores de gestión'] span, [aria-label='Indicadores de gestión'] p, [aria-label='Indicadores personales'] p",
      );
      for (const el of textEls) {
        // Falso positivo: elementos ocultos visualmente (.sr-only) o aria-hidden
        if (
          el.closest('[aria-hidden="true"]') ||
          el.classList.contains("sr-only") ||
          el.closest(".sr-only")
        ) {
          continue;
        }
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (el.scrollWidth > el.clientWidth + 3) {
          const text = (el.textContent || "").trim().replace(/\s+/g, " ");
          if (!text) continue;
          const hasTitle = Boolean(
            el.getAttribute("title") ||
            el.closest("[title]") ||
            el.getAttribute("aria-label"),
          );
          clippedTexts.push({
            text: text.slice(0, 60),
            clientW: Math.round(el.clientWidth),
            scrollW: Math.round(el.scrollWidth),
            hasTitle,
          });
        }
      }

      // Check squished texts (visible text narrowed to < 120px and wrapping > 3 lines)
      const squishedTexts = [];
      const squishedCandidates = document.querySelectorAll(
        'h1, h2, h3, h4, p, span, a, button, label, li, td, th, [role="tab"]',
      );
      for (const el of squishedCandidates) {
        if (
          el.closest('[aria-hidden="true"]') ||
          el.closest(".sr-only") ||
          el.classList.contains("sr-only")
        ) {
          continue;
        }
        const style = getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          Number.parseFloat(style.opacity || "1") === 0
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width <= 8 || rect.width >= 120 || rect.height === 0) continue;
        if (rect.bottom < 0 || rect.top > innerHeight) continue;
        const hasBlockChild = Array.from(el.children).some((c) => {
          const cs = getComputedStyle(c).display;
          return (
            cs === "block" ||
            cs === "flex" ||
            cs === "grid" ||
            cs === "table" ||
            cs === "list-item"
          );
        });
        if (hasBlockChild) continue;
        const hasChildWithLongText = Array.from(el.children).some(
          (c) =>
            !["br", "wbr"].includes(c.tagName.toLowerCase()) &&
            (c.textContent || "").trim().length >= 12,
        );
        if (hasChildWithLongText) continue;
        const text = (el.textContent || "").trim().replace(/\s+/g, " ");
        if (text.length < 12) continue;
        const fontSize = Number.parseFloat(style.fontSize || "14") || 14;
        const lineHeight =
          Number.parseFloat(style.lineHeight) || fontSize * 1.25;
        if (rect.height > lineHeight * 3.1) {
          squishedTexts.push({
            tag: el.tagName.toLowerCase(),
            text: text.slice(0, 60),
            w: Math.round(rect.width),
            h: Math.round(rect.height),
            lines: Number((rect.height / lineHeight).toFixed(1)),
          });
        }
      }

      // Check containers with scrollWidth > clientWidth without overflow-x auto/scroll (cut content)
      const clippedContainers = [];
      const clippedSet = new Set();
      const allContainers = document.querySelectorAll("body *");
      for (const el of allContainers) {
        const tag = el.tagName.toLowerCase();
        if (
          tag === "html" ||
          tag === "body" ||
          tag === "svg" ||
          el.closest("svg")
        )
          continue;
        if (el.children.length === 0) continue;
        if (el.closest('[aria-hidden="true"]')) continue;
        // Falso positivo: elementos ocultos visualmente solo para lectores de pantalla (.sr-only)
        if (el.classList.contains("sr-only") || el.closest(".sr-only"))
          continue;
        const style = getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          Number.parseFloat(style.opacity || "1") === 0
        ) {
          continue;
        }
        if (style.overflowX === "auto" || style.overflowX === "scroll")
          continue;
        if (style.textOverflow === "ellipsis" && el.children.length === 0)
          continue;
        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > innerHeight) continue;
        if (el.clientWidth <= 20 || el.clientHeight <= 12) continue;
        if (el.scrollWidth <= el.clientWidth + 4) continue;

        if (style.overflowX === "visible") {
          let p = el.parentElement;
          let insideScroll = false;
          while (p && p !== document.body) {
            const ps = getComputedStyle(p);
            if (ps.overflowX === "auto" || ps.overflowX === "scroll") {
              insideScroll = true;
              break;
            }
            p = p.parentElement;
          }
          if (insideScroll) continue;
        }

        let hasClippedAncestor = false;
        let anc = el.parentElement;
        while (anc && anc !== document.body) {
          if (clippedSet.has(anc)) {
            hasClippedAncestor = true;
            break;
          }
          anc = anc.parentElement;
        }
        if (hasClippedAncestor) continue;

        clippedSet.add(el);
        clippedContainers.push({
          tag,
          cls: String(el.className || "").slice(0, 70),
          text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50),
          clientW: Math.round(el.clientWidth),
          scrollW: Math.round(el.scrollWidth),
          overflowX: style.overflowX,
        });
      }

      return {
        innerWidth,
        scrollWidth,
        overflowPx,
        overflowOffenders,
        interactiveCount,
        smallTargetsCount: smallTargets.length,
        smallTargetsSample: smallTargets.slice(0, 12),
        clippedTexts: clippedTexts.slice(0, 10),
        squishedTextsCount: squishedTexts.length,
        squishedTexts: squishedTexts.slice(0, 12),
        clippedContainersCount: clippedContainers.length,
        clippedContainers: clippedContainers.slice(0, 12),
      };
    },
    { checkTouch: checkTouchTargets },
  );
}

// Verificaciones de diseño (mañana 26-11): texto partido en barras/pestañas, área útil, zonas fijas, scroll real.
async function inspectLayoutMetrics(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth,
      vh = window.innerHeight,
      va = vw * vh;
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return (
        r.width > 0 &&
        r.height > 0 &&
        cs.visibility !== "hidden" &&
        cs.display !== "none" &&
        r.bottom > 0 &&
        r.right > 0 &&
        r.top < vh &&
        r.left < vw
      );
    };
    // 1) Texto partido en barras de herramientas, pestañas, segmentados y botones
    const wrapped = [];
    const sel =
      'button, [role="tab"], [role="radio"], [role="menuitem"], [role="toolbar"] a, nav a, [data-slot="tabs-trigger"], [data-slot="toggle-group-item"]';
    document.querySelectorAll(sel).forEach((el) => {
      if (!visible(el) || el.closest('[aria-hidden="true"]')) return;
      const r = el.getBoundingClientRect();
      if (r.height > 72) return; // tarjetas/ítems de lista multilínea legítimos
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = tw.nextNode())) {
        const t = n.textContent.trim();
        if (t.length < 2) continue;
        const par = n.parentElement;
        if (
          par &&
          par !== el &&
          getComputedStyle(par).display !== "inline" &&
          par.closest("p, li") &&
          par.closest("p, li") !== el
        )
          continue;
        const rg = document.createRange();
        rg.selectNodeContents(n);
        const tops = new Set(
          [...rg.getClientRects()]
            .filter((x) => x.width > 1)
            .map((x) => Math.round(x.top / 4)),
        );
        if (tops.size > 1) {
          wrapped.push({
            text: t.slice(0, 40),
            lines: tops.size,
            w: Math.round(r.width),
          });
          break;
        }
      }
    });
    // 2) Área útil del contenido principal
    const main =
      document.querySelector("main") ||
      document.querySelector('[data-slot="sidebar-inset"]') ||
      document.body;
    const mr = main.getBoundingClientRect();
    const iw = Math.max(0, Math.min(mr.right, vw) - Math.max(mr.left, 0));
    const ih = Math.max(0, Math.min(mr.bottom, vh) - Math.max(mr.top, 0));
    const mainRatio = Math.round(((iw * ih) / va) * 100);
    // 3) Zonas fijas/pegajosas que tapan > 40 % (se ignoran diálogos abiertos a propósito y la barra lateral de escritorio)
    const fixedCovers = [];
    document.querySelectorAll("body *").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "sticky") return;
      if (
        !visible(el) ||
        el.closest(
          '[role="dialog"], [role="alertdialog"], [data-slot="sidebar-container"], [data-sidebar="sidebar"]',
        )
      )
        return;
      if (cs.pointerEvents === "none" && Number.parseFloat(cs.opacity) < 0.05)
        return;
      const r = el.getBoundingClientRect();
      const a =
        (Math.min(r.right, vw) - Math.max(r.left, 0)) *
        (Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const pct = Math.round((a / va) * 100);
      if (pct > 40)
        fixedCovers.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className).slice(0, 60),
          pct,
        });
    });
    // 3b) Columna fija dentro del contenido (sticky left) que ocupa > 40 % del ancho del main
    document.querySelectorAll("main *").forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.position !== "sticky" || !visible(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0.4 * iw && r.height > 0.4 * ih && iw < 1024)
        fixedCovers.push({
          tag: el.tagName.toLowerCase(),
          cls: "sticky-col " + String(el.className).slice(0, 50),
          pct: Math.round((r.width / iw) * 100),
        });
    });
    // 4) Contenido desplazable de verdad: el contenedor desbordado más grande debe moverse
    let biggest = null,
      best = 0;
    [document.scrollingElement, ...main.querySelectorAll("*")].forEach((el) => {
      if (!el) return;
      const oy = el.scrollHeight - el.clientHeight,
        ox = el.scrollWidth - el.clientWidth;
      if (oy < 8 && ox < 8) return;
      const r = el.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > best) {
        best = area;
        biggest = el;
      }
    });
    let scrollStuck = null;
    if (biggest) {
      const oy = biggest.scrollHeight - biggest.clientHeight,
        ox = biggest.scrollWidth - biggest.clientWidth;
      const y0 = biggest.scrollTop,
        x0 = biggest.scrollLeft;
      const snapType = getComputedStyle(biggest).scrollSnapType || "none";
      const hasSnap = snapType !== "none";
      // Contenedores con scroll-snap-type: x/y mandatory (p.ej. columnas del tablero en móvil)
      // devuelven scrollLeft/Top a 0 si el salto de prueba (120px) no supera el punto medio del primer snap.
      const stepY = hasSnap
        ? Math.min(oy, Math.max(Math.round(biggest.clientHeight * 0.75), 240))
        : 120;
      const stepX = hasSnap
        ? Math.min(ox, Math.max(Math.round(biggest.clientWidth * 0.75), 240))
        : 120;
      biggest.scrollTo({
        top: oy >= 8 ? y0 + stepY : y0,
        left: ox >= 8 ? x0 + stepX : x0,
        behavior: "instant",
      });
      const moved = biggest.scrollTop !== y0 || biggest.scrollLeft !== x0;
      biggest.scrollTo({ top: y0, left: x0, behavior: "instant" });
      // Falsos positivos: desbordes de <=8px (anillos de foco/sombras) y contenedores
      // con overflow visible cuyo contenido se alcanza desplazando un ancestro.
      let reachable = Math.max(oy, ox) <= 8;
      if (!moved && !reachable) {
        const cs = getComputedStyle(biggest);
        if (cs.overflowY === "visible" || cs.overflowX === "visible") {
          let anc = biggest.parentElement;
          while (anc && !reachable) {
            const a = getComputedStyle(anc);
            const canY =
              /(auto|scroll)/.test(a.overflowY) &&
              anc.scrollHeight - anc.clientHeight >= Math.min(oy, 8);
            const canX =
              /(auto|scroll)/.test(a.overflowX) &&
              anc.scrollWidth - anc.clientWidth >= Math.min(ox, 8);
            if ((oy >= 8 && canY) || (ox >= 8 && canX)) reachable = true;
            anc = anc.parentElement;
          }
          const se = document.scrollingElement;
          if (!reachable && se && se.scrollHeight - innerHeight >= 8 && oy >= 8)
            reachable = true;
        }
      }
      if (!moved && !reachable)
        scrollStuck = {
          tag: biggest.tagName.toLowerCase(),
          cls: String(biggest.className).slice(0, 60),
          oy,
          ox,
        };
    }
    return {
      wrappedLabelsCount: wrapped.length,
      wrappedLabels: wrapped.slice(0, 10),
      mainRatio,
      fixedCoversCount: fixedCovers.length,
      fixedCovers: fixedCovers.slice(0, 5),
      scrollStuck,
    };
  });
}

function buildModuleList({ workspaceId, projectId, taskId }) {
  const mods = [
    { id: "login", label: "1. Login", path: "/auth/sign-in", auth: false },
    {
      id: "inicio",
      label: "2. Inicio",
      path: `/dashboard/workspace/${workspaceId}`,
      auth: true,
    },
    {
      id: "mis-tareas",
      label: "3. Mis tareas",
      path: `/dashboard/workspace/${workspaceId}/my-tasks`,
      auth: true,
    },
    {
      id: "bandeja",
      label: "4. Bandeja",
      path: `/dashboard/workspace/${workspaceId}/inbox`,
      auth: true,
    },
    {
      id: "proyectos",
      label: "5a. Proyectos",
      path: `/dashboard/workspace/${workspaceId}/projects`,
      auth: true,
    },
  ];
  if (projectId) {
    mods.push(
      {
        id: "proyecto-gantt",
        label: "5b. Proyecto Gantt",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/gantt`,
        auth: true,
      },
      {
        id: "proyecto-tablero",
        label: "5c. Proyecto Tablero",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/board`,
        auth: true,
      },
      {
        id: "proyecto-lista",
        label: "5d. Proyecto Lista (Backlog)",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/backlog`,
        auth: true,
      },
      {
        id: "proyecto-calendario",
        label: "5e. Proyecto Calendario",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/calendar`,
        auth: true,
      },
      {
        id: "proyecto-carga",
        label: "5f. Proyecto Carga",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/workload`,
        auth: true,
      },
      {
        id: "proyecto-personas",
        label: "5g. Proyecto Personas",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/people`,
        auth: true,
      },
      {
        id: "proyecto-dashboard",
        label: "5h. Proyecto Dashboard",
        path: `/dashboard/workspace/${workspaceId}/project/${projectId}/dashboard`,
        auth: true,
      },
    );
  }
  if (projectId && taskId) {
    mods.push({
      id: "detalle-tarea",
      label: "6. Detalle de tarea",
      path: `/dashboard/workspace/${workspaceId}/project/${projectId}/task/${taskId}`,
      auth: true,
    });
  }
  mods.push(
    {
      id: "modal-nueva-tarea",
      label: "7. Modal Nueva tarea",
      path: `/dashboard/workspace/${workspaceId}`,
      auth: true,
      action: async (page) => {
        const btn = page
          .locator(
            'button:has-text("Nueva tarea"), button:has-text("Nueva orden"), button:has-text("Crear tarea")',
          )
          .first();
        if (await btn.count()) {
          await btn.click();
        } else {
          await page.keyboard.press("c");
        }
        await page
          .locator('[role="dialog"]')
          .first()
          .waitFor({ state: "visible", timeout: 8000 });
        await page.waitForTimeout(350);
      },
    },
    {
      id: "miembros",
      label: "8. Miembros",
      path: `/dashboard/workspace/${workspaceId}/members`,
      auth: true,
    },
    {
      id: "ajustes-perfil",
      label: "9a. Ajustes Perfil",
      path: "/dashboard/settings/account/information",
      auth: true,
    },
    {
      id: "ajustes-apariencia",
      label: "9b. Ajustes Apariencia",
      path: "/dashboard/settings/account/preferences",
      auth: true,
    },
    {
      id: "ajustes-notificaciones",
      label: "9c. Ajustes Notificaciones",
      path: "/dashboard/settings/account/notifications",
      auth: true,
    },
    {
      id: "admin-usuarios",
      label: "10a. Admin Usuarios",
      path: "/dashboard/settings/admin/users",
      auth: true,
    },
    {
      id: "admin-roles",
      label: "10b. Admin Roles",
      path: "/dashboard/settings/admin/roles",
      auth: true,
    },
    {
      id: "admin-auditoria",
      label: "10c. Admin Auditoría",
      path: "/dashboard/settings/admin/audit-log",
      auth: true,
    },
    {
      id: "discurso",
      label: "11. Desde discurso",
      path: `/dashboard/workspace/${workspaceId}/discurso`,
      auth: true,
    },
    {
      id: "sidebar-movil",
      label: "Sidebar móvil (hallazgo b)",
      path: `/dashboard/workspace/${workspaceId}`,
      auth: true,
      onlyViewports: new Set(["390x844"]),
      action: async (page) => {
        const trigger = page.locator('[data-sidebar="trigger"]').first();
        if (await trigger.count()) {
          await trigger.click();
          await page
            .locator('[data-sidebar="sidebar"]')
            .first()
            .waitFor({ state: "visible", timeout: 5000 })
            .catch(() => {});
          await page.waitForTimeout(350);
        }
      },
    },
  );
  return mods;
}

function generateMarkdownReport(report) {
  const lines = [];
  lines.push(`# Reporte QA Responsivo (${report.tag || "run"})`);
  lines.push(`- Fecha: ${report.timestamp}`);
  lines.push(`- URL: ${report.baseUrl}`);
  lines.push(`- Combinaciones evaluadas: ${report.summary.totalChecks}`);
  lines.push(
    `- Desbordes no intencionales: ${report.summary.unexpectedOverflows}`,
  );
  lines.push(
    `- Desbordes en contenedores con scroll intencional: ${report.summary.intentionalOverflows}`,
  );
  lines.push(
    `- Total targets táctiles < 44px (móvil/tablet): ${report.summary.totalSmallTargets}`,
  );
  lines.push(
    `- Textos aplastados (<120px y >3 líneas): ${report.summary.totalSquishedTexts}`,
  );
  lines.push(
    `- Contenedores cortados (scrollWidth > clientWidth sin scroll-x): ${report.summary.totalClippedContainers}`,
  );
  lines.push(
    `- Textos truncados críticos: ${report.summary.totalClippedTexts}`,
  );
  lines.push(
    `- Texto partido en barras/pestañas/botones: ${report.summary.totalWrappedLabels ?? "-"}`,
  );
  lines.push(
    `- Combinaciones con área útil del contenido < 60 %: ${report.summary.lowMainArea ?? "-"}`,
  );
  lines.push(
    `- Combinaciones con zona fija que tapa > 40 %: ${report.summary.fixedCovers ?? "-"}`,
  );
  lines.push(
    `- Combinaciones con contenido desbordado que no se desplaza: ${report.summary.scrollStuck ?? "-"}`,
  );
  lines.push(
    `- Combinaciones con errores HTTP >= 400: ${report.summary.checksWithHttpErrors} (requests totales fallidos: ${report.summary.totalHttpErrors})`,
  );
  lines.push(
    `- Combinaciones con errores/warnings React o consola: ${report.summary.checksWithConsoleErrors}`,
  );
  lines.push("");
  lines.push("## Resumen por módulo");
  lines.push("");
  lines.push(
    "| Módulo | Viewports | Overflow inesperado | Targets <44px (máx/total) | HTTP >=400 | Consola/React | Textos cortados | Aplastados | Cont. cortados | Texto partido | Área<60% | Fijo>40% | Sin scroll |",
  );
  lines.push(
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  );

  const byModule = new Map();
  for (const r of report.results) {
    if (!byModule.has(r.moduleId)) byModule.set(r.moduleId, []);
    byModule.get(r.moduleId).push(r);
  }

  for (const [modId, items] of byModule.entries()) {
    const label = items[0].moduleLabel;
    const badOverflows = items.filter(
      (i) => i.overflowPx > 1 && !i.intentionalHorizontal,
    ).length;
    const maxSmall = Math.max(0, ...items.map((i) => i.smallTargetsCount));
    const sumSmall = items.reduce((acc, i) => acc + i.smallTargetsCount, 0);
    const httpErrs = items.reduce((acc, i) => acc + i.httpErrors.length, 0);
    const consErrs = items.reduce(
      (acc, i) =>
        acc +
        i.consoleErrors.length +
        i.reactWarnings.length +
        i.pageErrors.length,
      0,
    );
    const clipped = items.reduce((acc, i) => acc + i.clippedTexts.length, 0);
    const squished = items.reduce(
      (acc, i) => acc + (i.squishedTextsCount || 0),
      0,
    );
    const clippedCont = items.reduce(
      (acc, i) => acc + (i.clippedContainersCount || 0),
      0,
    );
    lines.push(
      `| ${label} (\`${modId}\`) | ${items.length} | ${badOverflows} | ${maxSmall} / ${sumSmall} | ${httpErrs} | ${consErrs} | ${clipped} | ${squished} | ${clippedCont} | ${items.reduce((a, i) => a + (i.wrappedLabelsCount || 0), 0)} | ${items.filter((i) => i.mainRatio != null && i.mainRatio < 60 && modId !== "login").length} | ${items.filter((i) => (i.fixedCoversCount || 0) > 0).length} | ${items.filter((i) => i.scrollStuck).length} |`,
    );
  }

  lines.push("");
  lines.push("## Detalle de hallazgos");
  for (const r of report.results) {
    const hasIssues =
      (r.overflowPx > 1 && !r.intentionalHorizontal) ||
      r.httpErrors.length > 0 ||
      r.consoleErrors.length > 0 ||
      r.reactWarnings.length > 0 ||
      r.pageErrors.length > 0 ||
      r.smallTargetsCount > 0 ||
      r.clippedTexts.length > 0 ||
      (r.squishedTextsCount || 0) > 0 ||
      (r.clippedContainersCount || 0) > 0 ||
      (r.wrappedLabelsCount || 0) > 0 ||
      (r.fixedCoversCount || 0) > 0 ||
      r.scrollStuck ||
      (r.mainRatio != null && r.mainRatio < 60 && r.moduleId !== "login");
    if (!hasIssues) continue;
    lines.push(`### ${r.moduleId} @ ${r.viewport}`);
    if (r.overflowPx > 1) {
      lines.push(
        `- OverflowX: +${r.overflowPx}px (scrollWidth=${r.scrollWidth}, innerWidth=${r.innerWidth})${r.intentionalHorizontal ? " [scroll intencional]" : ""}`,
      );
      if (r.overflowOffenders.length) {
        lines.push(
          `  - Elementos fuera de viewport: ${JSON.stringify(r.overflowOffenders.slice(0, 4))}`,
        );
      }
    }
    if (r.httpErrors.length) {
      lines.push(`- HTTP >= 400: ${r.httpErrors.join(" | ")}`);
    }
    if (
      r.consoleErrors.length ||
      r.reactWarnings.length ||
      r.pageErrors.length
    ) {
      lines.push(
        `- Consola/React: ${[...r.pageErrors, ...r.consoleErrors, ...r.reactWarnings].slice(0, 5).join(" | ")}`,
      );
    }
    if (r.smallTargetsCount > 0) {
      lines.push(
        `- Targets <44px: ${r.smallTargetsCount} (muestra: ${r.smallTargetsSample
          .slice(0, 5)
          .map((t) => `${t.label}[${t.w}x${t.h}]`)
          .join(", ")})`,
      );
    }
    if (r.clippedTexts.length > 0) {
      lines.push(
        `- Textos cortados: ${r.clippedTexts.map((c) => `"${c.text}"(${c.clientW}/${c.scrollW}, title=${c.hasTitle})`).join(", ")}`,
      );
    }
    if ((r.squishedTextsCount || 0) > 0) {
      lines.push(
        `- Textos aplastados (<120px, >3 líneas): ${r.squishedTextsCount} (muestra: ${(
          r.squishedTexts || []
        )
          .slice(0, 5)
          .map((s) => `${s.tag}:"${s.text}"[${s.w}px,${s.lines}L]`)
          .join(", ")})`,
      );
    }
    if ((r.wrappedLabelsCount || 0) > 0)
      lines.push(
        `- Texto partido: ${r.wrappedLabels.map((w) => `"${w.text}"(${w.lines}L,${w.w}px)`).join(", ")}`,
      );
    if (r.mainRatio != null && r.mainRatio < 60 && r.moduleId !== "login")
      lines.push(`- Área útil del contenido: ${r.mainRatio}%`);
    if ((r.fixedCoversCount || 0) > 0)
      lines.push(`- Zona fija > 40 %: ${JSON.stringify(r.fixedCovers)}`);
    if (r.scrollStuck)
      lines.push(`- Desbordado sin scroll: ${JSON.stringify(r.scrollStuck)}`);
    if ((r.clippedContainersCount || 0) > 0) {
      lines.push(
        `- Contenedores cortados: ${r.clippedContainersCount} (muestra: ${(
          r.clippedContainers || []
        )
          .slice(0, 5)
          .map(
            (c) =>
              `${c.tag}[${c.clientW}/${c.scrollW},${c.overflowX}]"${c.text}"`,
          )
          .join(", ")})`,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { chromium } = loadPlaywright();
  const executablePath = findChromeExecutable();
  const { email, password } = readCredentials(args.credsFile);

  fs.mkdirSync(args.outDir, { recursive: true });

  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  // 1. Login once to capture authenticated storageState and discover workspace/project/task IDs
  const authContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const authPage = await authContext.newPage();
  await authPage.goto(`${args.url}/auth/sign-in`, {
    waitUntil: "networkidle",
    timeout: 25000,
  });
  await authPage
    .locator("input[type=email], input[name=email], input[type=text]")
    .first()
    .fill(email);
  await authPage.locator("input[type=password]").first().fill(password);
  await authPage.locator("button[type=submit]").first().click();
  await authPage.waitForURL(/\/dashboard/, { timeout: 20000 });
  await authPage.waitForTimeout(1500);

  const ids = await discoverContextIds(authPage);
  if (!ids.workspaceId) {
    throw new Error("No se pudo detectar workspaceId tras iniciar sesión.");
  }
  const storageState = await authContext.storageState();
  await authContext.close();

  const allModules = buildModuleList(ids).filter(
    (m) => !args.modules || args.modules.has(m.id),
  );
  const selectedViewports = VIEWPORTS.filter(
    (v) => !args.viewports || args.viewports.has(v.name),
  );

  const results = [];

  for (const vp of selectedViewports) {
    const unauthModules = allModules.filter(
      (m) => !m.auth && (!m.onlyViewports || m.onlyViewports.has(vp.name)),
    );
    const authModules = allModules.filter(
      (m) => m.auth && (!m.onlyViewports || m.onlyViewports.has(vp.name)),
    );

    for (const [isAuth, mods] of [
      [false, unauthModules],
      [true, authModules],
    ]) {
      if (mods.length === 0) continue;
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.touch,
        ...(isAuth ? { storageState } : {}),
      });
      const page = await context.newPage();

      let currentHttpErrors = [];
      let currentConsoleErrors = [];
      let currentReactWarnings = [];
      let currentPageErrors = [];

      page.on("response", (res) => {
        const status = res.status();
        if (status >= 400) {
          currentHttpErrors.push(
            `${status} ${res.request().method()} ${res.url().replace(args.url, "")}`,
          );
        }
      });
      page.on("console", (msg) => {
        const txt = msg.text();
        if (isDevWsNoise(txt)) return;
        if (msg.type() === "error") {
          currentConsoleErrors.push(txt.slice(0, 220));
        } else if (msg.type() === "warning" && isReactWarning(txt)) {
          currentReactWarnings.push(txt.slice(0, 220));
        }
      });
      page.on("pageerror", (err) => {
        currentPageErrors.push(String(err?.message || err).slice(0, 220));
      });

      for (const mod of mods) {
        currentHttpErrors = [];
        currentConsoleErrors = [];
        currentReactWarnings = [];
        currentPageErrors = [];

        try {
          await page
            .goto(`${args.url}${mod.path}`, {
              waitUntil: "networkidle",
              timeout: 25000,
            })
            .catch(() => {});
          await page.waitForTimeout(700);
          if (mod.action) {
            await mod.action(page);
          }

          const metrics = await inspectPageMetrics(page, {
            checkTouchTargets: vp.touch,
          });
          Object.assign(
            metrics,
            await inspectLayoutMetrics(page).catch(() => ({})),
          );
          const shotPath = path.join(args.outDir, `${mod.id}-${vp.name}.png`);
          await page.screenshot({ path: shotPath, fullPage: false });

          results.push({
            moduleId: mod.id,
            moduleLabel: mod.label,
            viewport: vp.name,
            touch: vp.touch,
            url: mod.path,
            intentionalHorizontal: INTENTIONAL_HORIZONTAL_MODULES.has(mod.id),
            ...metrics,
            httpErrors: [...new Set(currentHttpErrors)],
            consoleErrors: [...new Set(currentConsoleErrors)],
            reactWarnings: [...new Set(currentReactWarnings)],
            pageErrors: [...new Set(currentPageErrors)],
            screenshot: shotPath,
          });
        } catch (err) {
          results.push({
            moduleId: mod.id,
            moduleLabel: mod.label,
            viewport: vp.name,
            touch: vp.touch,
            url: mod.path,
            intentionalHorizontal: INTENTIONAL_HORIZONTAL_MODULES.has(mod.id),
            innerWidth: vp.width,
            scrollWidth: vp.width,
            overflowPx: 0,
            overflowOffenders: [],
            interactiveCount: 0,
            smallTargetsCount: 0,
            smallTargetsSample: [],
            clippedTexts: [],
            squishedTextsCount: 0,
            squishedTexts: [],
            clippedContainersCount: 0,
            clippedContainers: [],
            httpErrors: [...new Set(currentHttpErrors)],
            consoleErrors: [...new Set(currentConsoleErrors)],
            reactWarnings: [...new Set(currentReactWarnings)],
            pageErrors: [String(err?.message || err)],
            screenshot: null,
          });
        }
      }

      await context.close();
    }
  }

  await browser.close();

  const summary = {
    totalChecks: results.length,
    unexpectedOverflows: results.filter(
      (r) => r.overflowPx > 1 && !r.intentionalHorizontal,
    ).length,
    intentionalOverflows: results.filter(
      (r) => r.overflowPx > 1 && r.intentionalHorizontal,
    ).length,
    totalSmallTargets: results.reduce((acc, r) => acc + r.smallTargetsCount, 0),
    checksWithHttpErrors: results.filter((r) => r.httpErrors.length > 0).length,
    totalHttpErrors: results.reduce((acc, r) => acc + r.httpErrors.length, 0),
    checksWithConsoleErrors: results.filter(
      (r) =>
        r.consoleErrors.length > 0 ||
        r.reactWarnings.length > 0 ||
        r.pageErrors.length > 0,
    ).length,
    totalClippedTexts: results.reduce(
      (acc, r) => acc + r.clippedTexts.length,
      0,
    ),
    totalSquishedTexts: results.reduce(
      (acc, r) => acc + (r.squishedTextsCount || 0),
      0,
    ),
    totalClippedContainers: results.reduce(
      (acc, r) => acc + (r.clippedContainersCount || 0),
      0,
    ),
    totalWrappedLabels: results.reduce(
      (acc, r) => acc + (r.wrappedLabelsCount || 0),
      0,
    ),
    lowMainArea: results.filter(
      (r) => r.mainRatio != null && r.mainRatio < 60 && r.moduleId !== "login",
    ).length,
    fixedCovers: results.filter((r) => (r.fixedCoversCount || 0) > 0).length,
    scrollStuck: results.filter((r) => r.scrollStuck).length,
  };

  const report = {
    tag: args.tag || "latest",
    timestamp: new Date().toISOString(),
    baseUrl: args.url,
    discoveredIds: ids,
    summary,
    results,
  };

  const suffix = args.tag ? `-${args.tag}` : "";
  const jsonPath = path.join(args.outDir, `reporte${suffix}.json`);
  const mdPath = path.join(args.outDir, `reporte${suffix}.md`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(mdPath, generateMarkdownReport(report));

  console.log(JSON.stringify({ summary, jsonPath, mdPath }, null, 2));
}

main().catch((err) => {
  console.error("QA responsive failed:", err?.message || err);
  process.exit(1);
});
