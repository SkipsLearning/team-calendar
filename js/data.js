export const F = "'JetBrains Mono','SF Mono','Fira Code',monospace";
export const S = "'Inter Tight','Inter',-apple-system,BlinkMacSystemFont,system-ui,sans-serif";

export const P = Object.freeze({
    bg: "var(--bg)",
    bgGrad: "var(--bg-grad)",
    card: "var(--surface)",
    sh: "var(--surface-2)",
    surface3: "var(--surface-3)",
    border: "var(--border)",
    borderStrong: "var(--border-strong)",
    muted: "var(--text-muted)",
    white: "var(--text)",
    accent: "var(--accent)",
    ag: "var(--accent-soft-2)",
    as: "var(--accent-soft)",
    onAccent: "var(--on-accent)",
    onRed: "var(--on-danger)",
    onGold: "var(--on-gold)",
    onOrange: "var(--on-warning)",
    green: "var(--success)",
    gg: "var(--success-soft)",
    orange: "var(--warning)",
    red: "var(--danger)",
    cyan: "var(--info)",
    purple: "var(--purple)",
    gold: "var(--gold)",
    goldSoft: "var(--gold-soft)",
    medal: Object.freeze(["var(--medal-1)", "var(--medal-2)", "var(--medal-3)", "var(--medal-4)"]),
    headBg: "var(--head-bg)",
    headBgAlt: "var(--head-bg-alt)",
    rowAlt: "var(--row-alt)",
    cyanCell: "var(--cyan-cell)",
    chart1: "var(--chart-1)",
    chart2: "var(--chart-2)",
    shadowSm: "var(--shadow-sm)",
    shadow: "var(--shadow-md)",
    shadowLg: "var(--shadow-lg)",
});

const ALPHA_CACHE = new Map();
export function alpha(color, a) {
    if (!color) return color;
    const key = color + "|" + a;
    const hit = ALPHA_CACHE.get(key);
    if (hit !== undefined) return hit;
    const pct = typeof a === "number" ? a * 100 : (parseInt(a, 16) / 255) * 100;
    const hex2 = typeof a === "string"
        ? a
        : Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
    const varMatch = /^var\((--[a-z0-9-]+)\)$/.exec(color);
    let out;
    if (varMatch) {
        out = `rgb(var(${varMatch[1]}-rgb) / ${Number(pct.toFixed(1))}%)`;
    } else if (/^#[0-9a-f]{3}$/i.test(color)) {
        out = "#" + color.slice(1).split("").map(ch => ch + ch).join("") + hex2;
    } else if (/^#[0-9a-f]{6}$/i.test(color)) {
        out = color + hex2;
    } else if (/^#[0-9a-f]{8}$/i.test(color)) {
        out = color.slice(0, 7) + hex2;
    } else {
        out = color;
    }
    ALPHA_CACHE.set(key, out);
    return out;
}

const THEME_BG = { light: "#f5f6f8", dark: "#0e1014" };

export const THEME_KEY = "calendar.theme";
const initialTheme = (() => {
    try {
        const v = localStorage.getItem(THEME_KEY);
        if (v === "dark") return "dark";
        return "light";
    } catch { return "light"; }
})();

export const inputStyle = Object.freeze({
    width: "100%", padding: "11px 13px", borderRadius: 10,
    border: `1px solid ${P.borderStrong}`, background: P.card,
    color: P.white, fontFamily: S, fontSize: 16, outline: "none", transition: "border-color 0.15s ease"
});

export function applyTheme(name) {
    const next = name === "dark" ? "dark" : "light";
    if (typeof document !== "undefined") {
        document.documentElement.dataset.theme = next;
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", THEME_BG[next]);
    }
    try { localStorage.setItem(THEME_KEY, next); } catch {}
}

if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = initialTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_BG[initialTheme]);
}
