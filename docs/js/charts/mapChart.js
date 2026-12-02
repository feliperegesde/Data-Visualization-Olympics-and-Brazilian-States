/**
 * mapChart.js
 * Mapa Coroplético Mundial de Potências Olímpicas + Indicadores Demográficos/Econômicos do FMI.
 * Inclui zoom/pan com botão de reset, legenda contínua, painel comparativo Brasil vs País Selecionado
 * sincronizado com a métrica ativa (Histórico 1896–2020 vs Era Moderna 1992–2020) e escovas das Paralelas.
 */

import {
  fmtInt,
  fmtDec,
  fmtPop,
  fmtGDP,
  fmtUSD,
  showTooltip,
  moveTooltip,
  hideTooltip,
} from "../utils.js";

const MAP_METRICS = {
  total: {
    label: "Total Histórico de Pódios (1896–2020)",
    fmt: fmtInt,
    interpolator: d3.interpolateYlGnBu,
    sqrt: true,
  },
  total_modern: {
    label: "Pódios na Era Moderna (1992–2020)",
    fmt: fmtInt,
    interpolator: d3.interpolateGnBu,
    sqrt: true,
  },
  medals_per_10m_pop: {
    label: "Eficiência Demográfica: Pódios / 10M Hab (FMI)",
    fmt: (v) => fmtDec(v, 2),
    interpolator: d3.interpolateViridis,
    sqrt: true,
  },
  medals_per_100b_gdp: {
    label: "Eficiência Econômica: Pódios / US$ 100B PIB (FMI)",
    fmt: (v) => fmtDec(v, 2),
    interpolator: d3.interpolatePlasma,
    sqrt: true,
  },
  imf_gdp_pc: {
    label: "PIB per Capita Nominal (FMI - US$)",
    fmt: fmtUSD,
    interpolator: d3.interpolatePuBuGn,
    sqrt: false,
  },
};

export function renderMapChart(containerSelector, worldTopo, data, state, onSelectCountry) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const metric = state.mapMetric || "total";
  const mMeta = MAP_METRICS[metric] || MAP_METRICS.total;
  const brushedSet = state.brushedIso3Set;

  const width = 760;
  const height = 425;

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("background", "#eef4fa")
    .style("border-radius", "12px");

  const mapLayer = svg.append("g");

  // Lookup por topo_id
  const byTopoId = new Map();
  data.map_countries.forEach((c) => {
    if (c.topo_id) byTopoId.set(String(c.topo_id), c);
  });

  const features = topojson
    .feature(worldTopo, worldTopo.objects.countries)
    .features.filter((f) => String(f.id) !== "010");

  const projection = d3
    .geoNaturalEarth1()
    .fitExtent(
      [
        [10, 14],
        [width - 10, height - 48],
      ],
      { type: "FeatureCollection", features }
    );

  const path = d3.geoPath(projection);

  // Escala de cores robusta (percentil 94–98 evita que extremos esmaguem o contraste)
  const validVals = data.map_countries
    .map((c) => c[metric])
    .filter((v) => v != null && v > 0)
    .sort((a, b) => a - b);

  const minVal =
    metric === "imf_gdp_pc" && validVals.length ? d3.min(validVals) : 0;
  const maxVal = validVals.length
    ? d3.quantile(validVals, metric.startsWith("medals_per") ? 0.94 : 0.98) || d3.max(validVals)
    : 100;

  const colorScale = mMeta.sqrt
    ? d3.scaleSequentialSqrt(mMeta.interpolator).domain([minVal, maxVal]).clamp(true)
    : d3.scaleSequential(mMeta.interpolator).domain([minVal, maxVal]).clamp(true);

  mapLayer
    .selectAll("path")
    .data(features)
    .join("path")
    .attr("class", (d) => {
      const rec = byTopoId.get(String(d.id));
      const classes = ["country-path"];
      if (rec && rec.iso3 === state.selectedIso3) classes.push("selected");
      if (brushedSet && (!rec || !brushedSet.has(rec.iso3))) classes.push("dimmed");
      return classes.join(" ");
    })
    .attr("d", path)
    .attr("fill", (d) => {
      const rec = byTopoId.get(String(d.id));
      if (!rec || rec[metric] == null || rec[metric] <= 0) return "#dbe4ee";
      return colorScale(rec[metric]);
    })
    .on("click", (_, d) => {
      const rec = byTopoId.get(String(d.id));
      if (rec && onSelectCountry) onSelectCountry(rec.iso3);
    })
    .on("mouseenter", (event, d) => {
      const rec = byTopoId.get(String(d.id));
      if (!rec) {
        showTooltip(
          event,
          `<div class="tt-title">${d.properties?.name || "Território"}</div>
           <div class="tt-row"><span class="tt-key">Dados olímpicos/FMI</span><span class="tt-val">Sem registro integrado</span></div>`
        );
        return;
      }
      showTooltip(
        event,
        `<div class="tt-title">${rec.name} (${rec.iso3})</div>
         <div class="tt-row"><span class="tt-key">Pódios Históricos (1896–2020)</span><span class="tt-val">${fmtInt(rec.total)} (${rec.gold}O · ${rec.silver}P · ${rec.bronze}B)</span></div>
         <div class="tt-row"><span class="tt-key">Era Moderna (1992–2020)</span><span class="tt-val">${fmtInt(rec.total_modern)} pódios</span></div>
         <div class="tt-row"><span class="tt-key">População FMI (2020)</span><span class="tt-val">${fmtPop(rec.imf_pop_m)}</span></div>
         <div class="tt-row"><span class="tt-key">PIB / PIB per capita FMI</span><span class="tt-val">${fmtGDP(rec.imf_gdp_b)} · ${fmtUSD(rec.imf_gdp_pc)}</span></div>
         <div class="tt-row"><span class="tt-key">Pódios / 10M hab (FMI)</span><span class="tt-val">${fmtDec(rec.medals_per_10m_pop, 2)}</span></div>
         <div style="margin-top:4px;font-size:0.72rem;color:#fde68a;">Clique para comparar com o Brasil em todos os gráficos</div>`
      );
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", hideTooltip);

  // Destaque permanente de borda para o Brasil
  const braFeat = features.find((f) => byTopoId.get(String(f.id))?.iso3 === "BRA");
  if (braFeat) {
    mapLayer
      .append("path")
      .datum(braFeat)
      .attr("d", path)
      .attr("fill", "none")
      .attr("stroke", "#006644")
      .attr("stroke-width", 1.8)
      .attr("pointer-events", "none");
  }

  // Zoom suave + botão Resetar Zoom
  const zoom = d3
    .zoom()
    .scaleExtent([1, 6])
    .translateExtent([
      [0, 0],
      [width, height],
    ])
    .on("zoom", (event) => {
      mapLayer.attr("transform", event.transform);
    });

  svg.call(zoom);

  const resetZoomBtn = document.getElementById("btn-reset-map-zoom");
  if (resetZoomBtn) {
    resetZoomBtn.onclick = () => {
      svg.transition().duration(350).call(zoom.transform, d3.zoomIdentity);
    };
  }

  // Barra de legenda de cores na parte inferior
  const legW = 240;
  const legH = 10;
  const legG = svg.append("g").attr("transform", `translate(20, ${height - 34})`);

  const defs = svg.append("defs");
  const gradId = `map-grad-${metric}`;
  const grad = defs.append("linearGradient").attr("id", gradId);
  d3.range(0, 1.01, 0.1).forEach((t) => {
    grad.append("stop").attr("offset", `${t * 100}%`).attr("stop-color", colorScale(minVal + t * (maxVal - minVal)));
  });

  legG
    .append("text")
    .attr("x", 0)
    .attr("y", -5)
    .attr("font-size", 10.5)
    .attr("font-weight", 700)
    .attr("fill", "#1e293b")
    .text(mMeta.label);

  legG
    .append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", legW)
    .attr("height", legH)
    .attr("rx", 4)
    .attr("fill", `url(#${gradId})`);

  legG.append("text").attr("x", 0).attr("y", 23).attr("font-size", 9.5).attr("fill", "#475569").text(mMeta.fmt(minVal));
  legG
    .append("text")
    .attr("x", legW)
    .attr("y", 23)
    .attr("text-anchor", "end")
    .attr("font-size", 9.5)
    .attr("fill", "#475569")
    .text(`${mMeta.fmt(maxVal)}+`);

  // Nota de escova ativa
  if (brushedSet) {
    svg
      .append("text")
      .attr("x", width - 16)
      .attr("y", height - 14)
      .attr("text-anchor", "end")
      .attr("font-size", 10.5)
      .attr("font-weight", 700)
      .attr("fill", "#006644")
      .text(`Filtro coordenado ativo: ${brushedSet.size} países destacados pelas Coordenadas Paralelas`);
  }

  // Atualizar painel comparativo sincronizado com a métrica do mapa
  renderCountryComparePanel(data, state.selectedIso3 || "BRA", metric);
}

export function renderCountryComparePanel(data, selectedIso3, mapMetric = "total") {
  const bra = data.map_countries.find((c) => c.iso3 === "BRA");
  const sel = data.map_countries.find((c) => c.iso3 === selectedIso3) || bra;
  if (!sel || !bra) return;

  const isHistMode = mapMetric === "total";

  document.getElementById("cmp-name").textContent = sel.name;
  document.getElementById("cmp-group").textContent = sel.group;
  document.getElementById("cmp-iso").textContent = `Código COI: ${sel.noc} - ISO-3 FMI: ${sel.iso3}`;

  const isBra = sel.iso3 === "BRA";

  const cards = [
    {
      label: isHistMode ? "Pódios (1896–2020)" : "Pódios (1992–2020)",
      val: fmtInt(isHistMode ? sel.total : sel.total_modern),
      sub: isBra
        ? isHistMode
          ? `Era moderna (92–20): ${fmtInt(sel.total_modern)}`
          : `Total histórico: ${fmtInt(sel.total)}`
        : `Brasil: ${fmtInt(isHistMode ? bra.total : bra.total_modern)}`,
    },
    {
      label: isHistMode ? "Ouros (1896–2020)" : "Ouros (1992–2020)",
      val: fmtInt(isHistMode ? sel.gold : sel.gold_modern),
      sub: isBra
        ? isHistMode
          ? `Era moderna: ${fmtInt(sel.gold_modern)} ouros`
          : `Histórico: ${fmtInt(sel.gold)} ouros`
        : `Brasil: ${fmtInt(isHistMode ? bra.gold : bra.gold_modern)}`,
    },
    {
      label: "População FMI (2020)",
      val: fmtPop(sel.imf_pop_m),
      sub: isBra ? `Projeção 2024: ${fmtPop(sel.imf_pop_m_2024)}` : `Brasil: ${fmtPop(bra.imf_pop_m)}`,
    },
    {
      label: "PIB Nominal FMI",
      val: fmtGDP(sel.imf_gdp_b),
      sub: isBra ? `PIB/hab: ${fmtUSD(sel.imf_gdp_pc)}` : `Brasil: ${fmtGDP(bra.imf_gdp_b)}`,
    },
    {
      label: "Pódios / 10M Hab (FMI)",
      val: fmtDec(sel.medals_per_10m_pop, 2),
      sub: isBra
        ? "Era moderna (92–20)"
        : `Brasil: ${fmtDec(bra.medals_per_10m_pop, 2)}`,
    },
    {
      label: "Pódios / US$100B PIB",
      val: fmtDec(sel.medals_per_100b_gdp, 2),
      sub: isBra ? "Era moderna (92–20)" : `Brasil: ${fmtDec(bra.medals_per_100b_gdp, 2)}`,
    },
    {
      label: "Delegação Média (92–20)",
      val: fmtInt(sel.avg_delegation_modern),
      sub: isBra ? "Atletas/edição" : `Brasil: ${fmtInt(bra.avg_delegation_modern)}`,
    },
    {
      label: "Altura / Peso Médios",
      val: sel.avg_height ? `${fmtDec(sel.avg_height, 1)} cm` : "-",
      sub: sel.avg_weight ? `${fmtDec(sel.avg_weight, 1)} kg (Brasil: ${fmtDec(bra.avg_height, 1)} cm)` : "Sem biometria",
    },
  ];

  const metricsBox = document.getElementById("cmp-metrics");
  metricsBox.innerHTML = cards
    .map(
      (c) => `
      <div class="mini-stat">
        <div class="mini-stat-label">${c.label}</div>
        <div class="mini-stat-val">${c.val}</div>
        <div class="mini-stat-sub">${c.sub}</div>
      </div>`
    )
    .join("");

  const insightBox = document.getElementById("cmp-insight");
  if (isBra) {
    insightBox.innerHTML = `<span><strong>Brasil em Perspectiva FMI:</strong> Com <strong>${fmtPop(bra.imf_pop_m)}</strong> de habitantes e PIB de <strong>${fmtGDP(bra.imf_gdp_b)}</strong>, o Brasil soma <strong>${fmtInt(bra.total)} pódios históricos</strong> (${fmtInt(bra.total_modern)} pós-1992) e converte <strong>${fmtDec(bra.medals_per_10m_pop, 2)} pódios/10M hab</strong>. Clique em outro país no mapa para comparar em todos os gráficos.</span>`;
  } else if (sel.medals_per_10m_pop != null && bra.medals_per_10m_pop != null) {
    const ratio = sel.medals_per_10m_pop / bra.medals_per_10m_pop;
    const compText =
      ratio >= 1.15
        ? `apresenta eficiência demográfica moderna <strong>${fmtDec(ratio, 1)}× maior</strong> que o Brasil`
        : ratio <= 0.85
        ? `apresenta eficiência demográfica moderna <strong>${fmtDec(1 / ratio, 1)}× menor</strong> que o Brasil`
        : `apresenta eficiência demográfica moderna <strong>próxima</strong> à do Brasil`;
    insightBox.innerHTML = `<span><strong>Brasil vs ${sel.name}:</strong> ${sel.name} soma <strong>${fmtInt(sel.total)} pódios históricos</strong> (${fmtInt(sel.total_modern)} entre 1992–2020, PIB/hab ${fmtUSD(sel.imf_gdp_pc)}) e ${compText}.</span>`;
  } else {
    insightBox.innerHTML = `<span><strong>Brasil vs ${sel.name}:</strong> ${sel.name} soma <strong>${fmtInt(sel.total)} pódios históricos</strong> (${fmtInt(sel.total_modern)} desde 1992). Dados demográficos completos indisponíveis na série WEO do FMI para este território.</span>`;
  }
}
