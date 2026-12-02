// ============================================================================
// 00_setup_dados_e_estilos.js — Cole cada bloco abaixo em uma célula separada
// no seu notebook do ObservableHQ.
// Pré-requisito: faça upload de dashboard_data.json e countries-110m.json
// em "File attachments" no ObservableHQ.
// ============================================================================


// === CÉLULA 1: Carregar dados olímpicos + FMI ===
data = FileAttachment("dashboard_data.json").json()


// === CÉLULA 2: Carregar malha mundial TopoJSON ===
worldTopo = FileAttachment("countries-110m.json").json()


// === CÉLULA 3: Biblioteca TopoJSON Client ===
topojson = require("topojson-client@3")


// === CÉLULA 4: Estilos CSS dos gráficos e tooltips ===
styles = html`<style>
  .obs-chart-wrap { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; }
  .obs-summary { margin-top: 8px; padding: 8px 12px; background: #f0f4f8; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 13px; color: #334155; }
  .axis text { font-size: 11px; fill: #64748b; font-family: Inter, sans-serif; }
  .axis path, .axis line { stroke: #cbd5e1; }
  .grid-line { stroke: #e2e8f0; stroke-dasharray: 3 3; }
  .country-path { stroke: #ffffff; stroke-width: 0.55px; cursor: pointer; transition: opacity 0.15s ease; }
  .country-path:hover { stroke: #0f172a; stroke-width: 1.3px; }
  .country-path.selected { stroke: #d97706; stroke-width: 2.2px; }
  .country-path.dimmed { opacity: 0.22; }
  .pc-line { fill: none; stroke-linecap: round; transition: opacity 0.15s ease; }
  .pc-axis-title { font-size: 11px; font-weight: 700; fill: #0f172a; text-anchor: middle; }
  .obs-d3-tooltip {
    position: fixed; pointer-events: none; z-index: 9999;
    background: rgba(15, 23, 42, 0.96); color: #f8fafc;
    padding: 10px 13px; border-radius: 10px; font-size: 12.5px; line-height: 1.45;
    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.32); max-width: 290px;
    font-family: Inter, sans-serif; opacity: 0; transition: opacity 0.12s ease;
  }
  .obs-d3-tooltip .tt-title { font-weight: 700; margin-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.15); padding-bottom: 3px; }
  .obs-d3-tooltip .tt-row { display: flex; justify-content: space-between; gap: 14px; }
  .obs-d3-tooltip .tt-key { color: #94a3b8; }
  .obs-d3-tooltip .tt-val { font-weight: 600; color: #ffffff; }
</style>`


// === CÉLULA 5: Utilitários (cores, formatadores pt-BR e tooltip) ===
utils = {
  const COLORS = {
    BRA: "#00875a", ARG: "#3b82f6", MEX: "#8b5cf6", COL: "#f59e0b",
    CUB: "#ef4444", CHI: "#06b6d4", JAM: "#eab308", CHN: "#dc2626",
    IND: "#f97316", RSA: "#14b8a6", TUR: "#ec4899", USA: "#1d4ed8",
    GBR: "#4f46e5", FRA: "#0ea5e9", GER: "#334155", ITA: "#10b981",
    JPN: "#e11d48", AUS: "#ca8a04", NED: "#ea580c", KOR: "#6366f1",
    CAN: "#be123c", ESP: "#d97706", RUS: "#64748b", KEN: "#15803d",
  };
  const GROUP_COLORS = {
    "Brasil": "#00875a",
    "América Latina": "#7c3aed",
    "Emergentes / BRICS": "#e11d48",
    "Potências Olímpicas": "#1d4ed8",
    "Resto do Mundo": "#94a3b8",
  };
  const getCountryColor = (code) => COLORS[code] || "#64748b";
  const fmtInt = (v) => (v == null || Number.isNaN(v) ? "—" : Math.round(v).toLocaleString("pt-BR"));
  const fmtDec = (v, d = 1) =>
    v == null || Number.isNaN(v)
      ? "—"
      : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtUSD = (v) => (v == null || Number.isNaN(v) ? "—" : "US$ " + Math.round(v).toLocaleString("pt-BR"));
  const fmtPop = (v) => (v == null || Number.isNaN(v) ? "—" : `${fmtDec(v, 1)}M`);
  const fmtGDP = (v) =>
    v == null || Number.isNaN(v)
      ? "—"
      : v >= 1000
      ? `US$ ${fmtDec(v / 1000, 2)} tri`
      : `US$ ${fmtDec(v, 1)} bi`;

  let tip = document.querySelector(".obs-d3-tooltip");
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "obs-d3-tooltip";
    document.body.appendChild(tip);
  }
  const moveTooltip = (event) => {
    const pad = 14;
    const w = tip.offsetWidth || 240;
    const h = tip.offsetHeight || 120;
    let x = event.clientX + pad;
    let y = event.clientY + pad;
    if (x + w > window.innerWidth - 10) x = event.clientX - w - pad;
    if (y + h > window.innerHeight - 10) y = event.clientY - h - pad;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  };
  const showTooltip = (event, htmlStr) => {
    tip.innerHTML = htmlStr;
    tip.style.opacity = "1";
    moveTooltip(event);
  };
  const hideTooltip = () => {
    tip.style.opacity = "0";
  };

  return { COLORS, GROUP_COLORS, getCountryColor, fmtInt, fmtDec, fmtUSD, fmtPop, fmtGDP, showTooltip, moveTooltip, hideTooltip };
}


// === CÉLULA 6: Filtros globais coordenados (Modalidade e Sexo) ===
viewof selectedSport = Inputs.select(
  ["ALL", ...data.meta.focus_sports],
  {
    label: "Modalidade em foco",
    format: (sp) => (sp === "ALL" ? "Todas as modalidades foco" : data.meta.sport_pt[sp] || sp),
    value: "ALL",
  }
)


// === CÉLULA 7: Filtro global de Sexo ===
viewof selectedSex = Inputs.radio(
  new Map([
    ["Todos", "ALL"],
    ["Masculino", "Male"],
    ["Feminino", "Female"],
  ]),
  { label: "Sexo", value: "ALL" }
)


// === CÉLULA 8: Estado reativo compartilhado (País selecionado & Escova das Coordenadas Paralelas) ===
mutable selectedIso3 = "BRA"


// === CÉLULA 9: Estado reativo das escovas das Coordenadas Paralelas (coordena com o Mapa) ===
mutable brushedIso3Set = null
