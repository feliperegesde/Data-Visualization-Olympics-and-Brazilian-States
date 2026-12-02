/**
 * utils.js
 * Formatadores pt-BR, paleta de cores consistente (tema editorial claro) e tooltip global.
 */

export const COLORS = {
  BRA: "#00875a",
  ARG: "#3b82f6",
  MEX: "#8b5cf6",
  COL: "#f59e0b",
  CUB: "#ef4444",
  CHI: "#06b6d4",
  JAM: "#eab308",
  CHN: "#dc2626",
  IND: "#f97316",
  RSA: "#14b8a6",
  TUR: "#ec4899",
  USA: "#1d4ed8",
  GBR: "#4f46e5",
  FRA: "#0ea5e9",
  GER: "#334155",
  ITA: "#10b981",
  JPN: "#e11d48",
  AUS: "#ca8a04",
  NED: "#ea580c",
  KOR: "#6366f1",
  CAN: "#be123c",
  ESP: "#d97706",
  RUS: "#64748b",
  KEN: "#15803d",
  WORLD_AVG: "#64748b",
};

export const GROUP_COLORS = {
  "Brasil": "#00875a",
  "América Latina": "#7c3aed",
  "Emergentes / BRICS": "#e11d48",
  "Potências Olímpicas": "#1d4ed8",
  "Resto do Mundo": "#94a3b8",
};

export function getCountryColor(code) {
  return COLORS[code] || "#64748b";
}

export const fmtInt = (v) =>
  v == null || Number.isNaN(v) ? "-" : Math.round(v).toLocaleString("pt-BR");

export const fmtDec = (v, digits = 1) =>
  v == null || Number.isNaN(v)
    ? "-"
    : Number(v).toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });

export const fmtUSD = (v) =>
  v == null || Number.isNaN(v)
    ? "-"
    : "US$ " + Math.round(v).toLocaleString("pt-BR");

export const fmtPop = (v) =>
  v == null || Number.isNaN(v) ? "-" : `${fmtDec(v, 1)}M`;

export const fmtGDP = (v) => {
  if (v == null || Number.isNaN(v)) return "-";
  if (v >= 1000) return `US$ ${fmtDec(v / 1000, 2)} tri`;
  return `US$ ${fmtDec(v, 1)} bi`;
};

let tooltipEl = null;

function ensureTooltip() {
  if (!tooltipEl) {
    tooltipEl = document.createElement("div");
    tooltipEl.className = "d3-tooltip";
    document.body.appendChild(tooltipEl);
  }
  return tooltipEl;
}

export function showTooltip(event, html) {
  const el = ensureTooltip();
  el.innerHTML = html;
  el.style.opacity = "1";
  moveTooltip(event);
}

export function moveTooltip(event) {
  const el = ensureTooltip();
  const pad = 14;
  const w = el.offsetWidth || 240;
  const h = el.offsetHeight || 120;
  let x = event.clientX + pad;
  let y = event.clientY + pad;
  if (x + w > window.innerWidth - 10) x = event.clientX - w - pad;
  if (y + h > window.innerHeight - 10) y = event.clientY - h - pad;
  el.style.left = `${Math.max(8, x)}px`;
  el.style.top = `${Math.max(8, y)}px`;
}

export function hideTooltip() {
  if (tooltipEl) tooltipEl.style.opacity = "0";
}
