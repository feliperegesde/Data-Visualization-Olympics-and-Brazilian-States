// ============================================================================
// 01_grafico_linhas.js — Seção 1: Evolução Histórica + Normalização FMI
// Cole cada bloco abaixo em uma célula separada no ObservableHQ.
// ============================================================================


// === CÉLULA 10: Seletor de métrica do Gráfico de Linhas ===
viewof lineMetric = Inputs.radio(
  new Map([
    ["Pódios Oficiais", "total"],
    ["Medalhas por Atleta (Coletivos)", "athlete_medals"],
    ["Acumulado", "cum_total"],
    ["Ranking Mundial", "rank_total"],
    ["Pódios / 10M Hab (FMI)", "medals_per_10m_pop"],
    ["Pódios / US$ 100B PIB (FMI)", "medals_per_100b_gdp"],
  ]),
  { label: "Métrica", value: "total" }
)


// === CÉLULA 11: Grupo de controle do Gráfico de Linhas ===
viewof linePreset = Inputs.radio(
  new Map([
    ["América Latina", "latam"],
    ["Brasil vs Média Mundial", "world_avg"],
    ["BRICS & Emergentes", "emerging"],
    ["Potências Globais", "powers"],
  ]),
  { label: "Comparação", value: "latam" }
)


// === CÉLULA 12: Gráfico de Linhas Interativo (D3.js v7) ===
chartLine = {
  const PRESETS = {
    latam: ["BRA", "ARG", "MEX", "COL", "CUB", "CHI"],
    world_avg: ["BRA"],
    emerging: ["BRA", "CHN", "IND", "RSA", "TUR"],
    powers: ["BRA", "USA", "GBR", "FRA", "JPN", "AUS"],
  };
  const METRIC_META = {
    total: { label: "Pódios Oficiais por Edição", invert: false, imfOnly: false, fmt: utils.fmtInt },
    athlete_medals: { label: "Medalhas por Atleta (incl. Coletivos)", invert: false, imfOnly: false, fmt: utils.fmtInt },
    cum_total: { label: "Pódios Acumulados", invert: false, imfOnly: false, fmt: utils.fmtInt },
    rank_total: { label: "Posição no Ranking (menor = melhor)", invert: true, imfOnly: false, fmt: (v) => (v ? `#${v}` : "—") },
    medals_per_10m_pop: { label: "Pódios por 10M Habitantes (FMI)", invert: false, imfOnly: true, fmt: (v) => utils.fmtDec(v, 2) },
    medals_per_100b_gdp: { label: "Pódios por US$ 100B de PIB (FMI)", invert: false, imfOnly: true, fmt: (v) => utils.fmtDec(v, 2) },
  };

  const meta = METRIC_META[lineMetric];
  const activeNocs = PRESETS[linePreset];
  const showWorldAvg = linePreset === "world_avg";

  const width = 1040;
  const height = 400;
  const margin = { top: 28, right: 130, bottom: 44, left: 62 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const minYear = meta.imfOnly ? 1980 : 1920;
  const maxYear = 2020;

  const seriesList = [];
  activeNocs.forEach((noc) => {
    const c = data.timeline_countries[noc];
    if (!c) return;
    const pts = c.series
      .filter((d) => d.year >= minYear && d.year <= maxYear && d[lineMetric] != null)
      .map((d) => ({ ...d, value: d[lineMetric] }));
    if (pts.length > 0) {
      seriesList.push({
        id: noc, iso3: c.iso3, name: c.name_pt,
        color: utils.getCountryColor(noc),
        isBrazil: noc === "BRA",
        isSelected: c.iso3 === selectedIso3,
        isWorldAvg: false,
        points: pts,
      });
    }
  });

  if (showWorldAvg && (lineMetric === "total" || lineMetric === "athlete_medals")) {
    const key = lineMetric === "total" ? "avg_podiums" : "avg_athlete_medals";
    seriesList.push({
      id: "WORLD_AVG", iso3: null, name: "Média Mundial",
      color: "#64748b", isBrazil: false, isSelected: false, isWorldAvg: true,
      points: data.world_series
        .filter((d) => d.year >= minYear && d.year <= maxYear)
        .map((d) => ({ year: d.year, value: d[key] })),
    });
  }

  const yMax = Math.max(d3.max(seriesList.flatMap((s) => s.points.map((p) => p.value))) || 10, 5);
  const x = d3.scaleLinear().domain([minYear, maxYear]).range([0, innerW]);
  const y = meta.invert
    ? d3.scaleLinear().domain([1, Math.min(yMax + 4, 85)]).range([0, innerH])
    : d3.scaleLinear().domain([0, yMax * 1.12]).nice().range([innerH, 0]);

  g.append("g").selectAll("line").data(y.ticks(6)).join("line")
    .attr("class", "grid-line").attr("x1", 0).attr("x2", innerW).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));

  if (minYear <= 1992) {
    g.append("rect").attr("x", x(1992)).attr("y", 0).attr("width", innerW - x(1992)).attr("height", innerH).attr("fill", "#00875a").attr("opacity", 0.045);
    g.append("line").attr("x1", x(1992)).attr("x2", x(1992)).attr("y1", 0).attr("y2", innerH).attr("stroke", "#00875a").attr("stroke-dasharray", "4 4").attr("opacity", 0.7);
    g.append("text").attr("x", x(1992) + 6).attr("y", 13).attr("fill", "#006644").attr("font-size", 10.5).attr("font-weight", 700).text("Barcelona 1992 - Salto Olímpico do Brasil");
  }

  const xTicks = meta.imfOnly
    ? [1980, 1984, 1988, 1992, 1996, 2000, 2004, 2008, 2012, 2016, 2020]
    : [1920, 1932, 1948, 1960, 1972, 1984, 1992, 2000, 2008, 2016, 2020];

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x).tickValues(xTicks).tickFormat(d3.format("d")));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6).tickFormat((d) => (meta.invert ? `#${d}` : d)));

  g.append("text").attr("transform", "rotate(-90)").attr("x", -innerH / 2).attr("y", -46).attr("text-anchor", "middle").attr("font-size", 11).attr("font-weight", 600).attr("fill", "#475569").text(meta.label);

  const lineGen = d3.line().x((d) => x(d.year)).y((d) => y(d.value)).curve(d3.curveMonotoneX);
  const ordered = [...seriesList].sort((a, b) => (a.isBrazil ? 1 : b.isBrazil ? -1 : 0));
  const endLabels = [];

  ordered.forEach((s) => {
    const strokeW = s.isBrazil ? 3.4 : s.isSelected ? 2.8 : 1.9;
    const opacity = s.isBrazil || s.isSelected ? 1 : s.isWorldAvg ? 0.85 : 0.72;

    g.append("path").datum(s.points).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", strokeW)
      .attr("stroke-dasharray", s.isWorldAvg ? "6 4" : null).attr("opacity", opacity).attr("d", lineGen)
      .style("cursor", s.iso3 ? "pointer" : "default")
      .on("click", () => { if (s.iso3) mutable selectedIso3 = s.iso3; });

    g.selectAll(`.pt-${s.id}`).data(s.points).join("circle")
      .attr("cx", (d) => x(d.year)).attr("cy", (d) => y(d.value)).attr("r", s.isBrazil ? 4 : 3)
      .attr("fill", s.isBrazil ? "#ffffff" : s.color).attr("stroke", s.color).attr("stroke-width", s.isBrazil ? 2.3 : 1.2)
      .attr("opacity", opacity);

    const last = s.points[s.points.length - 1];
    if (last) {
      endLabels.push({
        x: x(last.year) + 8, y: y(last.value) + 4, rawY: y(last.value) + 4,
        isBrazil: s.isBrazil, color: s.color,
        text: `${s.name} (${meta.fmt(last.value)})`,
      });
    }
  });

  // Descolisão vertical dos rótulos finais
  const minGap = 18;
  endLabels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < minGap) endLabels[i].y = endLabels[i - 1].y + minGap;
  }
  for (let i = endLabels.length - 1; i >= 0; i--) {
    if (endLabels[i].y > innerH + 2) endLabels[i].y = innerH + 2;
    if (i > 0 && endLabels[i].y - endLabels[i - 1].y < minGap) endLabels[i - 1].y = endLabels[i].y - minGap;
  }
  endLabels.forEach((lbl) => {
    g.append("text").attr("x", lbl.x).attr("y", lbl.y).attr("font-size", lbl.isBrazil ? 11.2 : 10.2)
      .attr("font-weight", lbl.isBrazil ? 800 : 600).attr("fill", lbl.color).text(lbl.text);
  });

  // Crosshair interativo
  const hoverLine = g.append("line").attr("y1", 0).attr("y2", innerH).attr("stroke", "#0f172a").attr("stroke-dasharray", "3 3").style("opacity", 0);
  const years = Array.from(new Set(seriesList.flatMap((s) => s.points.map((p) => p.year)))).sort((a, b) => a - b);

  g.append("rect").attr("width", innerW).attr("height", innerH).attr("fill", "transparent")
    .on("mousemove", (event) => {
      const [mx] = d3.pointer(event);
      const yrHover = x.invert(mx);
      const yr = years.reduce((a, b) => (Math.abs(b - yrHover) < Math.abs(a - yrHover) ? b : a));
      hoverLine.attr("x1", x(yr)).attr("x2", x(yr)).style("opacity", 0.6);
      const rows = ordered.slice().reverse().map((s) => {
        const pt = s.points.find((p) => p.year === yr);
        if (!pt) return "";
        return `<div class="tt-row"><span class="tt-key" style="color:${s.isBrazil ? "#6ee7b7" : "#cbd5e1"}">● ${s.name}</span><span class="tt-val">${meta.fmt(pt.value)}</span></div>`;
      }).join("");
      utils.showTooltip(event, `<div class="tt-title">Jogos de ${yr}</div>${rows}`);
    })
    .on("mouseleave", () => { hoverLine.style("opacity", 0); utils.hideTooltip(); });

  return svg.node();
}
