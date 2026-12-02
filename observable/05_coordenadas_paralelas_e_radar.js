// ============================================================================
// 05_coordenadas_paralelas_e_radar.js — Seção 5: Coordenadas Paralelas (7 eixos
// com brushing coordenado ao Mapa!) e Radar Biométrico Brasil vs Mundo.
// Cole cada bloco abaixo em uma célula separada no ObservableHQ.
// ============================================================================


// === CÉLULA 23: Coordenadas Paralelas (Olímpico + FMI) com Brushing Multi-Eixo ===
chartParallel = {
  const wrapper = document.createElement("div");
  wrapper.className = "obs-chart-wrap";

  const PC_DIMENSIONS = [
    { key: "total_modern", label: "Pódios (92–20)", fmt: utils.fmtInt },
    { key: "gold_modern", label: "Ouros (92–20)", fmt: utils.fmtInt },
    { key: "avg_delegation_modern", label: "Delegação Méd.", fmt: utils.fmtInt },
    { key: "medals_per_10m_pop", label: "Pódios/10M (FMI)", fmt: (v) => utils.fmtDec(v, 1) },
    { key: "imf_pop_m", label: "População FMI (M)", fmt: (v) => `${utils.fmtDec(v, 0)}M` },
    { key: "imf_gdp_pc", label: "PIB/hab FMI ($)", fmt: (v) => `$${Math.round(v / 1000)}k` },
    { key: "avg_height", label: "Altura Méd. (cm)", fmt: (v) => `${utils.fmtDec(v, 0)}` },
  ];

  const rows = data.map_countries
    .filter((c) => c.total_modern >= 12 && c.imf_pop_m != null && c.imf_gdp_pc != null && c.avg_height != null && c.medals_per_10m_pop != null)
    .sort((a, b) => b.total_modern - a.total_modern)
    .slice(0, 45);

  const width = 820;
  const height = 400;
  const margin = { top: 68, right: 34, bottom: 26, left: 38 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scalePoint().domain(PC_DIMENSIONS.map((d) => d.key)).range([0, innerW]);
  const yScales = {};
  PC_DIMENSIONS.forEach((dim) => {
    const ext = d3.extent(rows, (d) => d[dim.key]);
    if (dim.key === "imf_pop_m" || dim.key === "medals_per_10m_pop") yScales[dim.key] = d3.scaleSqrt().domain([0, ext[1]]).nice().range([innerH, 0]);
    else if (dim.key === "avg_height") yScales[dim.key] = d3.scaleLinear().domain([ext[0] - 1, ext[1] + 1]).range([innerH, 0]);
    else yScales[dim.key] = d3.scaleLinear().domain([0, ext[1]]).nice().range([innerH, 0]);
  });

  const linePath = (d) => d3.line()(PC_DIMENSIONS.map((dim) => [x(dim.key), yScales[dim.key](d[dim.key])]));
  const activeBrushes = new Map();

  const ordered = [...rows].sort((a, b) => (a.iso3 === "BRA" ? 3 : a.iso3 === selectedIso3 ? 2 : 1) - (b.iso3 === "BRA" ? 3 : b.iso3 === selectedIso3 ? 2 : 1));

  const paths = g.append("g").selectAll("path").data(ordered).join("path")
    .attr("class", "pc-line").attr("d", linePath)
    .attr("stroke", (d) => (d.iso3 === "BRA" ? "#00875a" : d.iso3 === selectedIso3 ? "#d97706" : utils.GROUP_COLORS[d.group] || "#94a3b8"))
    .attr("stroke-width", (d) => (d.iso3 === "BRA" ? 3.5 : d.iso3 === selectedIso3 ? 3.0 : 1.5))
    .attr("opacity", (d) => (d.iso3 === "BRA" || d.iso3 === selectedIso3 ? 0.96 : 0.42))
    .style("cursor", "pointer")
    .on("click", (_, d) => { mutable selectedIso3 = d.iso3; })
    .on("mouseenter", function (event, d) {
      d3.select(this).attr("stroke-width", 4).attr("opacity", 1).raise();
      utils.showTooltip(event, `<div class="tt-title">${d.name} (${d.iso3})</div>
        <div class="tt-row"><span class="tt-key">Pódios / Ouros (92–20)</span><span class="tt-val">${d.total_modern} / ${d.gold_modern}</span></div>
        <div class="tt-row"><span class="tt-key">População / PIB hab FMI</span><span class="tt-val">${utils.fmtPop(d.imf_pop_m)} · ${utils.fmtUSD(d.imf_gdp_pc)}</span></div>
        <div class="tt-row"><span class="tt-key">Pódios/10M · Altura</span><span class="tt-val">${utils.fmtDec(d.medals_per_10m_pop, 2)} · ${utils.fmtDec(d.avg_height, 1)} cm</span></div>`);
    })
    .on("mousemove", utils.moveTooltip)
    .on("mouseleave", () => { applyBrush(); utils.hideTooltip(); });

  const summaryDiv = document.createElement("div");
  summaryDiv.className = "obs-summary";

  function applyBrush() {
    const matched = new Set();
    const hasBrush = activeBrushes.size > 0;
    paths.each(function (d) {
      let ok = true;
      for (const [key, [minV, maxV]] of activeBrushes.entries()) {
        if (d[key] < minV || d[key] > maxV) { ok = false; break; }
      }
      if (ok) matched.add(d.iso3);
      const isBra = d.iso3 === "BRA";
      const isSel = d.iso3 === selectedIso3;
      d3.select(this)
        .attr("opacity", ok ? (isBra || isSel ? 0.98 : hasBrush ? 0.8 : 0.42) : 0.06)
        .attr("stroke-width", isBra ? 3.5 : isSel ? 3.0 : ok && hasBrush ? 2.1 : 1.5);
    });
    summaryDiv.innerHTML = hasBrush
      ? `<strong>Filtro ativo (${activeBrushes.size} eixo${activeBrushes.size > 1 ? "s" : ""}):</strong> <strong>${matched.size}</strong> de ${rows.length} países filtrados (Mapa sincronizado automaticamente!).`
      : `Exibindo <strong>${rows.length} países</strong> com dados completos Olímpico + FMI. Arraste verticalmente sobre qualquer eixo para filtrar o Mapa.`;
    return { hasBrush, matched };
  }

  PC_DIMENSIONS.forEach((dim) => {
    const axisG = g.append("g").attr("transform", `translate(${x(dim.key)},0)`);
    axisG.append("g").attr("class", "axis").call(d3.axisLeft(yScales[dim.key]).ticks(5).tickFormat(dim.fmt));
    axisG.append("text").attr("class", "pc-axis-title").attr("y", -16).text(dim.label);

    axisG.append("g").call(
      d3.brushY().extent([[-14, 0], [14, innerH]]).on("brush end", ({ selection }) => {
        if (!selection) activeBrushes.delete(dim.key);
        else {
          const [y0, y1] = selection;
          activeBrushes.set(dim.key, [yScales[dim.key].invert(y1), yScales[dim.key].invert(y0)]);
        }
        const { hasBrush, matched } = applyBrush();
        mutable brushedIso3Set = hasBrush ? matched : null;
      })
    );
  });

  // Legenda superior sem sobreposição
  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 14)`);
  [
    { lbl: "Brasil", c: "#00875a", x: 0 },
    { lbl: "América Latina", c: "#7c3aed", x: 74 },
    { lbl: "BRICS / Emergentes", c: "#e11d48", x: 194 },
    { lbl: "Potências Olímpicas", c: "#1d4ed8", x: 342 },
    { lbl: "País Selecionado", c: "#d97706", x: 492 },
  ].forEach((it) => {
    leg.append("line").attr("x1", it.x).attr("x2", it.x + 14).attr("stroke", it.c).attr("stroke-width", 3);
    leg.append("text").attr("x", it.x + 19).attr("y", 4).attr("font-size", 10).attr("font-weight", 600).attr("fill", "#334155").text(it.lbl);
  });

  applyBrush();
  wrapper.appendChild(svg.node());
  wrapper.appendChild(summaryDiv);
  return wrapper;
}


// === CÉLULA 24: Radar Biométrico — Medalhistas Brasil vs Elite Mundial ===
chartRadar = {
  const targetSport = selectedSport === "ALL" ? "Volleyball" : selectedSport;
  const spName = data.meta.sport_pt[targetSport] || targetSport;
  const braProf = data.sport_bio_profiles.find((p) => p.sport === targetSport && p.cohort === "BRA_MEDAL");
  const wldProf = data.sport_bio_profiles.find((p) => p.sport === targetSport && p.cohort === "WORLD_MEDAL");

  const axes = [
    { key: "avg_height", label: "Altura (cm)", min: 150, max: 205, unit: "cm" },
    { key: "avg_weight", label: "Peso (kg)", min: 45, max: 105, unit: "kg" },
    { key: "avg_bmi", label: "IMC", min: 18, max: 28, unit: "" },
    { key: "avg_age", label: "Idade (anos)", min: 18, max: 34, unit: "a" },
    { key: "homog_h", label: "Especialização (Estatura)", min: 0, max: 100, unit: "%" },
  ];
  const calcSpec = (std) => Math.max(10, Math.min(98, 100 - (std || 8) * 4.5));
  const braVals = { ...braProf, homog_h: calcSpec(braProf.std_height) };
  const wldVals = { ...wldProf, homog_h: calcSpec(wldProf.std_height) };
  const norm = (val, ax) => Math.max(0.08, Math.min(1, ((val ?? ax.min) - ax.min) / (ax.max - ax.min)));

  const width = 460, height = 360, radius = 120;
  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "480px");
  const g = svg.append("g").attr("transform", `translate(${width / 2},${height / 2 + 16})`);
  const slice = (Math.PI * 2) / axes.length;

  [0.25, 0.5, 0.75, 1].forEach((lvl) => {
    const pts = axes.map((_, i) => [Math.cos(slice * i - Math.PI / 2) * radius * lvl, Math.sin(slice * i - Math.PI / 2) * radius * lvl]);
    g.append("polygon").attr("points", pts.map((p) => p.join(",")).join(" ")).attr("fill", lvl === 1 ? "#f8fafc" : "none").attr("stroke", "#cbd5e1").attr("stroke-dasharray", lvl < 1 ? "3 3" : null);
  });

  axes.forEach((ax, i) => {
    const a = slice * i - Math.PI / 2;
    g.append("line").attr("x1", 0).attr("y1", 0).attr("x2", Math.cos(a) * radius).attr("y2", Math.sin(a) * radius).attr("stroke", "#cbd5e1");
    g.append("text").attr("x", Math.cos(a) * (radius + 26)).attr("y", Math.sin(a) * (radius + 20)).attr("text-anchor", "middle").attr("font-size", 10.5).attr("font-weight", 700).attr("fill", "#334155").text(ax.label);
  });

  const poly = (vals) => axes.map((ax, i) => {
    const r = norm(vals[ax.key], ax) * radius;
    const a = slice * i - Math.PI / 2;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, ax };
  });

  const wP = poly(wldVals), bP = poly(braVals);
  g.append("polygon").attr("points", wP.map((p) => `${p.x},${p.y}`).join(" ")).attr("fill", "rgba(37,99,235,0.16)").attr("stroke", "#2563eb").attr("stroke-width", 2.2).attr("stroke-dasharray", "5 3");
  g.append("polygon").attr("points", bP.map((p) => `${p.x},${p.y}`).join(" ")).attr("fill", "rgba(0,135,90,0.22)").attr("stroke", "#00875a").attr("stroke-width", 2.8);

  const dots = (arr, color) => {
    g.selectAll(null).data(arr).join("circle").attr("cx", (d) => d.x).attr("cy", (d) => d.y).attr("r", 4.5).attr("fill", color).attr("stroke", "#fff").attr("stroke-width", 1.5)
      .on("mouseenter", (event, d) => {
        utils.showTooltip(event, `<div class="tt-title">${spName} - ${d.ax.label}</div>
          <div class="tt-row"><span class="tt-key" style="color:#6ee7b7">● Brasil</span><span class="tt-val">${utils.fmtDec(braVals[d.ax.key], 1)} ${d.ax.unit}</span></div>
          <div class="tt-row"><span class="tt-key" style="color:#93c5fd">● Mundo</span><span class="tt-val">${utils.fmtDec(wldVals[d.ax.key], 1)} ${d.ax.unit}</span></div>`);
      })
      .on("mousemove", utils.moveTooltip).on("mouseleave", utils.hideTooltip);
  };
  dots(wP, "#2563eb");
  dots(bP, "#00875a");

  svg.append("text").attr("x", width / 2).attr("y", 18).attr("text-anchor", "middle").attr("font-size", 12).attr("font-weight", 700).attr("fill", "#0f172a")
    .text(`Radar Biométrico (${spName}): Brasil (n=${braProf.n}) vs Mundo (n=${wldProf.n})`);

  return svg.node();
}
