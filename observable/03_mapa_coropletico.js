// ============================================================================
// 03_mapa_coropletico.js — Seção 3: Mapa Coroplético Mundial + FMI
// Sincronizado com mutable selectedIso3 e mutable brushedIso3Set!
// Cole cada bloco abaixo em uma célula separada no ObservableHQ.
// ============================================================================


// === CÉLULA 16: Seletor de indicador do Mapa Coroplético ===
viewof mapMetric = Inputs.radio(
  new Map([
    ["Total Histórico (1896–2020)", "total"],
    ["Era Moderna (1992–2020)", "total_modern"],
    ["Pódios / 10M Hab (FMI)", "medals_per_10m_pop"],
    ["Pódios / US$ 100B PIB (FMI)", "medals_per_100b_gdp"],
    ["PIB per Capita (FMI)", "imf_gdp_pc"],
  ]),
  { label: "Indicador no Mapa", value: "total" }
)


// === CÉLULA 17: Mapa Coroplético Mundial (D3.js + TopoJSON + FMI) ===
chartMap = {
  const MAP_METRICS = {
    total: { label: "Total Histórico de Pódios (1896–2020)", fmt: utils.fmtInt, interpolator: d3.interpolateYlGnBu, sqrt: true },
    total_modern: { label: "Pódios na Era Moderna (1992–2020)", fmt: utils.fmtInt, interpolator: d3.interpolateGnBu, sqrt: true },
    medals_per_10m_pop: { label: "Eficiência Demográfica: Pódios / 10M Hab (FMI)", fmt: (v) => utils.fmtDec(v, 2), interpolator: d3.interpolateViridis, sqrt: true },
    medals_per_100b_gdp: { label: "Eficiência Econômica: Pódios / US$ 100B PIB (FMI)", fmt: (v) => utils.fmtDec(v, 2), interpolator: d3.interpolatePlasma, sqrt: true },
    imf_gdp_pc: { label: "PIB per Capita Nominal (FMI — US$)", fmt: utils.fmtUSD, interpolator: d3.interpolatePuBuGn, sqrt: false },
  };
  const mMeta = MAP_METRICS[mapMetric];

  const width = 880;
  const height = 470;
  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%").style("background", "#eef4fa").style("border-radius", "10px");

  const mapLayer = svg.append("g");

  const byTopoId = new Map();
  data.map_countries.forEach((c) => { if (c.topo_id) byTopoId.set(String(c.topo_id), c); });

  const features = topojson.feature(worldTopo, worldTopo.objects.countries).features
    .filter((f) => String(f.id) !== "010");

  const projection = d3.geoNaturalEarth1().fitExtent([[12, 14], [width - 12, height - 52]], { type: "FeatureCollection", features });
  const path = d3.geoPath(projection);

  const validVals = data.map_countries.map((c) => c[mapMetric]).filter((v) => v != null && v > 0).sort((a, b) => a - b);
  const maxVal = d3.quantile(validVals, mapMetric.startsWith("medals_per") ? 0.94 : 0.98) || d3.max(validVals) || 100;
  const colorScale = mMeta.sqrt
    ? d3.scaleSequentialSqrt(mMeta.interpolator).domain([0, maxVal]).clamp(true)
    : d3.scaleSequential(mMeta.interpolator).domain([0, maxVal]).clamp(true);

  mapLayer.selectAll("path").data(features).join("path")
    .attr("class", (d) => {
      const rec = byTopoId.get(String(d.id));
      const cls = ["country-path"];
      if (rec && rec.iso3 === selectedIso3) cls.push("selected");
      if (brushedIso3Set && (!rec || !brushedIso3Set.has(rec.iso3))) cls.push("dimmed");
      return cls.join(" ");
    })
    .attr("d", path)
    .attr("fill", (d) => {
      const rec = byTopoId.get(String(d.id));
      return !rec || rec[mapMetric] == null || rec[mapMetric] <= 0 ? "#dbe4ee" : colorScale(rec[mapMetric]);
    })
    .on("click", (_, d) => {
      const rec = byTopoId.get(String(d.id));
      if (rec) mutable selectedIso3 = rec.iso3;
    })
    .on("mouseenter", (event, d) => {
      const rec = byTopoId.get(String(d.id));
      if (!rec) return;
      utils.showTooltip(
        event,
        `<div class="tt-title">${rec.name} (${rec.iso3})</div>
         <div class="tt-row"><span class="tt-key">Pódios Históricos</span><span class="tt-val">${utils.fmtInt(rec.total)}</span></div>
         <div class="tt-row"><span class="tt-key">Era Moderna (92–20)</span><span class="tt-val">${utils.fmtInt(rec.total_modern)}</span></div>
         <div class="tt-row"><span class="tt-key">População FMI</span><span class="tt-val">${utils.fmtPop(rec.imf_pop_m)}</span></div>
         <div class="tt-row"><span class="tt-key">PIB / PIB per capita</span><span class="tt-val">${utils.fmtGDP(rec.imf_gdp_b)} · ${utils.fmtUSD(rec.imf_gdp_pc)}</span></div>
         <div class="tt-row"><span class="tt-key">Pódios / 10M hab</span><span class="tt-val">${utils.fmtDec(rec.medals_per_10m_pop, 2)}</span></div>`
      );
    })
    .on("mousemove", utils.moveTooltip)
    .on("mouseleave", utils.hideTooltip);

  // Zoom suave
  svg.call(d3.zoom().scaleExtent([1, 6]).translateExtent([[0, 0], [width, height]]).on("zoom", (e) => mapLayer.attr("transform", e.transform)));

  // Legenda contínua
  const legW = 240;
  const legG = svg.append("g").attr("transform", `translate(22, ${height - 34})`);
  const gradId = `obs-map-grad-${mapMetric}`;
  const grad = svg.append("defs").append("linearGradient").attr("id", gradId);
  d3.range(0, 1.01, 0.1).forEach((t) => grad.append("stop").attr("offset", `${t * 100}%`).attr("stop-color", colorScale(t * maxVal)));

  legG.append("text").attr("x", 0).attr("y", -5).attr("font-size", 11).attr("font-weight", 700).attr("fill", "#1e293b").text(mMeta.label);
  legG.append("rect").attr("width", legW).attr("height", 10).attr("rx", 4).attr("fill", `url(#${gradId})`);
  legG.append("text").attr("x", 0).attr("y", 23).attr("font-size", 10).attr("fill", "#475569").text("0");
  legG.append("text").attr("x", legW).attr("y", 23).attr("text-anchor", "end").attr("font-size", 10).attr("fill", "#475569").text(`${mMeta.fmt(maxVal)}+`);

  return svg.node();
}


// === CÉLULA 18: Cartão Comparativo Raio-X Brasil vs País Clicado no Mapa ===
compareCard = {
  const bra = data.map_countries.find((c) => c.iso3 === "BRA");
  const sel = data.map_countries.find((c) => c.iso3 === selectedIso3) || bra;
  return html`<div class="obs-summary" style="font-size:13.5px;line-height:1.6;">
    <strong>Raio-X Olímpico & FMI — ${sel.name} (${sel.iso3})</strong> vs Brasil:<br/>
    Pódios (1992–2020): <strong>${utils.fmtInt(sel.total_modern)}</strong> (Brasil: ${utils.fmtInt(bra.total_modern)}) -
    População FMI: <strong>${utils.fmtPop(sel.imf_pop_m)}</strong> (Brasil: ${utils.fmtPop(bra.imf_pop_m)}) -
    PIB FMI: <strong>${utils.fmtGDP(sel.imf_gdp_b)}</strong> -
    Pódios / 10M hab: <strong>${utils.fmtDec(sel.medals_per_10m_pop, 2)}</strong> (Brasil: ${utils.fmtDec(bra.medals_per_10m_pop, 2)})
  </div>`;
}
