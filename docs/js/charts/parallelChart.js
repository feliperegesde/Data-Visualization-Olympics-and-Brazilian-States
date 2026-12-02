
import {
  GROUP_COLORS,
  fmtInt,
  fmtDec,
  fmtPop,
  fmtGDP,
  fmtUSD,
  showTooltip,
  moveTooltip,
  hideTooltip,
} from "../utils.js";

const PC_DIMENSIONS = [
  { key: "total_modern", label: "Pódios (92–20)", fmt: fmtInt },
  { key: "gold_modern", label: "Ouros (92–20)", fmt: fmtInt },
  { key: "avg_delegation_modern", label: "Delegação Méd.", fmt: fmtInt },
  { key: "medals_per_10m_pop", label: "Pódios/10M (FMI)", fmt: (v) => fmtDec(v, 1) },
  { key: "imf_pop_m", label: "População FMI (M)", fmt: (v) => `${fmtDec(v, 0)}M` },
  { key: "imf_gdp_pc", label: "PIB/hab FMI ($)", fmt: (v) => `$${Math.round(v / 1000)}k` },
  { key: "avg_height", label: "Altura Méd. (cm)", fmt: (v) => `${fmtDec(v, 0)}` },
];

export function getParallelDataset(data, selectedIso3 = null) {
  const valid = data.map_countries
    .filter(
      (c) =>
        c.imf_pop_m != null &&
        c.imf_gdp_pc != null &&
        c.avg_height != null &&
        c.medals_per_10m_pop != null
    )
    .sort((a, b) => b.total_modern - a.total_modern);

  const top20 = valid.filter((c) => c.total_modern >= 12).slice(0, 20);
  if (selectedIso3 && !top20.some((c) => c.iso3 === selectedIso3)) {
    const extra = valid.find((c) => c.iso3 === selectedIso3);
    if (extra) top20.push(extra);
  }
  return top20;
}

export function renderParallelChart(containerSelector, data, state, onBrushChange, onSelectCountry) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const rows = getParallelDataset(data, state.selectedIso3);
  const width = 760;
  const height = 395;
  const margin = { top: 68, right: 50, bottom: 26, left: 42 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container.append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3
    .scalePoint()
    .domain(PC_DIMENSIONS.map((d) => d.key))
    .range([0, innerW]);

  const yScales = {};
  PC_DIMENSIONS.forEach((dim) => {
    const ext = d3.extent(rows, (d) => d[dim.key]);
    // Limitar topo extremo de população (China/Índia) ou eficiência (Jamaica) com scaleSqrt para melhor legibilidade visual
    if (dim.key === "imf_pop_m" || dim.key === "medals_per_10m_pop") {
      yScales[dim.key] = d3.scaleSqrt().domain([0, ext[1]]).nice().range([innerH, 0]);
    } else if (dim.key === "avg_height") {
      yScales[dim.key] = d3.scaleLinear().domain([ext[0] - 1, ext[1] + 1]).range([innerH, 0]);
    } else {
      yScales[dim.key] = d3.scaleLinear().domain([0, ext[1]]).nice().range([innerH, 0]);
    }
  });

  const linePath = (d) =>
    d3.line()(PC_DIMENSIONS.map((dim) => [x(dim.key), yScales[dim.key](d[dim.key])]));

  // Estado local das escovas por eixo
  const activeBrushes = new Map();

  // Ordenar para Brasil e país selecionado ficarem por cima
  const ordered = [...rows].sort((a, b) => {
    const rank = (c) => (c.iso3 === "BRA" ? 3 : c.iso3 === state.selectedIso3 ? 2 : 1);
    return rank(a) - rank(b);
  });

  const paths = g
    .append("g")
    .selectAll("path")
    .data(ordered)
    .join("path")
    .attr("class", "pc-line")
    .attr("d", linePath)
    .attr("stroke", (d) => {
      if (d.iso3 === "BRA") return "#00875a";
      if (d.iso3 === state.selectedIso3) return "#d97706";
      return GROUP_COLORS[d.group] || "#94a3b8";
    })
    .attr("stroke-width", (d) =>
      d.iso3 === "BRA" ? 3.8 : d.iso3 === state.selectedIso3 ? 3.2 : 1.75
    )
    .attr("opacity", (d) =>
      d.iso3 === "BRA" || d.iso3 === state.selectedIso3 ? 0.98 : 0.55
    )
    .style("cursor", "pointer")
    .on("click", (_, d) => {
      if (onSelectCountry) onSelectCountry(d.iso3);
    })
    .on("mouseenter", function (event, d) {
      d3.select(this).attr("stroke-width", 4).attr("opacity", 1).raise();
      showTooltip(
        event,
        `<div class="tt-title">${d.name} (${d.iso3}) - ${d.group}</div>
         <div class="tt-row"><span class="tt-key">Pódios / Ouros (92–20)</span><span class="tt-val">${d.total_modern} / ${d.gold_modern}</span></div>
         <div class="tt-row"><span class="tt-key">Delegação Média</span><span class="tt-val">${fmtInt(d.avg_delegation_modern)} atletas</span></div>
         <div class="tt-row"><span class="tt-key">População FMI</span><span class="tt-val">${fmtPop(d.imf_pop_m)}</span></div>
         <div class="tt-row"><span class="tt-key">PIB per capita FMI</span><span class="tt-val">${fmtUSD(d.imf_gdp_pc)}</span></div>
         <div class="tt-row"><span class="tt-key">Pódios / 10M hab</span><span class="tt-val">${fmtDec(d.medals_per_10m_pop, 2)}</span></div>
         <div class="tt-row"><span class="tt-key">Altura Média Atletas</span><span class="tt-val">${fmtDec(d.avg_height, 1)} cm</span></div>`
      );
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", function (_, d) {
      applyBrushStyling();
      hideTooltip();
    });

  function applyBrushStyling() {
    const matched = new Set();
    const hasBrush = activeBrushes.size > 0;

    paths.each(function (d) {
      let ok = true;
      if (hasBrush) {
        for (const [key, [minVal, maxVal]] of activeBrushes.entries()) {
          const val = d[key];
          if (val < minVal || val > maxVal) {
            ok = false;
            break;
          }
        }
      }
      if (ok) matched.add(d.iso3);

      const isBra = d.iso3 === "BRA";
      const isSel = d.iso3 === state.selectedIso3;
      d3.select(this)
        .attr("opacity", ok ? (isBra || isSel ? 0.98 : hasBrush ? 0.85 : 0.55) : 0.08)
        .attr("stroke-width", isBra ? 3.8 : isSel ? 3.2 : ok && hasBrush ? 2.2 : 1.75);
    });

    const summaryEl = document.getElementById("pc-summary");
    if (hasBrush) {
      summaryEl.innerHTML = `<span><strong>Escovas ativas (${activeBrushes.size} eixo${activeBrushes.size > 1 ? "s" : ""}):</strong> <strong>${matched.size}</strong> de ${rows.length} países atendem aos critérios - Mapa e Linhas atualizados!</span>`;
    } else {
      summaryEl.innerHTML = `<span>Exibindo <strong>${rows.length} países</strong> com dados completos Olímpico + FMI. <strong>Brasil</strong> destacado em verde esmeralda.</span>`;
    }
    return { hasBrush, matched };
  }

  // Eixos verticais + brushY em cada eixo
  const brushBehaviors = [];
  PC_DIMENSIONS.forEach((dim, idx) => {
    const axisG = g.append("g").attr("transform", `translate(${x(dim.key)},0)`);
    const axisGen = idx === PC_DIMENSIONS.length - 1 ? d3.axisRight : d3.axisLeft;

    axisG
      .append("g")
      .attr("class", "axis")
      .call(axisGen(yScales[dim.key]).ticks(5).tickFormat(dim.fmt));

    axisG
      .append("text")
      .attr("class", "pc-axis-title")
      .attr("y", -16)
      .text(dim.label);

    const brush = d3
      .brushY()
      .extent([
        [-14, 0],
        [14, innerH],
      ])
      .on("brush end", ({ selection }) => {
        if (!selection) {
          activeBrushes.delete(dim.key);
        } else {
          const [y0, y1] = selection;
          const vMax = yScales[dim.key].invert(y0);
          const vMin = yScales[dim.key].invert(y1);
          activeBrushes.set(dim.key, [vMin, vMax]);
        }
        const { hasBrush, matched } = applyBrushStyling();
        if (onBrushChange) onBrushChange(hasBrush ? matched : null);
      });

    const brushG = axisG.append("g").attr("class", "pc-brush").call(brush);
    brushBehaviors.push({ brushG, brush });
  });

  // Botão limpar escovas
  const clearBtn = document.getElementById("btn-clear-pc-brush");
  if (clearBtn) {
    clearBtn.onclick = () => {
      activeBrushes.clear();
      brushBehaviors.forEach(({ brushG, brush }) => brushG.call(brush.move, null));
      applyBrushStyling();
      if (onBrushChange) onBrushChange(null);
    };
  }

  // Legenda de grupos no topo
  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 14)`);
  [
    { lbl: "Brasil", c: "#00875a", x: 0 },
    { lbl: "BRICS / Emergentes", c: "#e11d48", x: 74 },
    { lbl: "Potências Olímpicas", c: "#1d4ed8", x: 222 },
    { lbl: "Outros (Top 20)", c: "#94a3b8", x: 372 },
    { lbl: "País Selecionado", c: "#d97706", x: 496 },
  ].forEach((it) => {
    leg.append("line").attr("x1", it.x).attr("x2", it.x + 14).attr("y1", 0).attr("y2", 0).attr("stroke", it.c).attr("stroke-width", 3);
    leg.append("text").attr("x", it.x + 19).attr("y", 4).attr("font-size", 10).attr("font-weight", 600).attr("fill", "#334155").text(it.lbl);
  });

  applyBrushStyling();
}

export function renderRadarChart(containerSelector, data, state) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const targetSport = state.selectedSport === "ALL" ? "Volleyball" : state.selectedSport;
  const spName = data.meta.sport_pt[targetSport] || targetSport;

  const subEl = document.getElementById("radar-subtitle");
  const insightEl = document.getElementById("insight-radar");
  subEl.textContent = `Modalidade: ${spName} - Medalhistas Brasil vs Medalhistas Mundo`;

  const braProf = data.sport_bio_profiles.find(
    (p) => p.sport === targetSport && p.cohort === "BRA_MEDAL"
  );
  const wldProf = data.sport_bio_profiles.find(
    (p) => p.sport === targetSport && p.cohort === "WORLD_MEDAL"
  );

  if (!braProf || !wldProf) {
    container.append("p").style("padding", "1rem").style("color", "#64748b").text("Sem dados biométricos suficientes para o radar.");
    return;
  }

  // Normalização em escala 0–100 com referência fisiológica olímpica
  const axes = [
    { key: "avg_height", label: "Altura (cm)", min: 150, max: 205, unit: "cm" },
    { key: "avg_weight", label: "Peso (kg)", min: 45, max: 105, unit: "kg" },
    { key: "avg_bmi", label: "IMC", min: 18, max: 28, unit: "" },
    { key: "avg_age", label: "Idade (anos)", min: 18, max: 34, unit: "a" },
    { key: "homog_h", label: "Especialização\n(Estatura)", min: 0, max: 100, unit: "%" },
  ];

  // Especialização corporal = 100 - desvio padrão normalizado (quanto menor o desvio, mais afunilado!)
  const calcSpecial = (std) => Math.max(10, Math.min(98, 100 - (std || 8) * 4.5));

  const braVals = { ...braProf, homog_h: calcSpecial(braProf.std_height) };
  const wldVals = { ...wldProf, homog_h: calcSpecial(wldProf.std_height) };

  // Subgrupo selecionado via 2D Brush no Scatterplot (Visão Coordenada!)
  const brushedPts = state.scatterBrushedPoints;
  let brushVals = null;
  if (brushedPts && brushedPts.length >= 3) {
    const ages = brushedPts.map((p) => p.age).filter((a) => a != null);
    const stdH = d3.deviation(brushedPts, (p) => p.h) || 6;
    brushVals = {
      avg_height: d3.mean(brushedPts, (p) => p.h),
      avg_weight: d3.mean(brushedPts, (p) => p.w),
      avg_bmi: d3.mean(brushedPts, (p) => p.bmi),
      avg_age: ages.length ? d3.mean(ages) : braProf.avg_age,
      homog_h: calcSpecial(stdH),
      n: brushedPts.length,
    };
    subEl.textContent = `Modalidade: ${spName} - Brasil vs Mundo + Seleção Brush (${brushVals.n} atl.)`;
  }

  const norm = (val, ax) => Math.max(0.08, Math.min(1, ((val ?? ax.min) - ax.min) / (ax.max - ax.min)));

  const width = 420;
  const height = 340;
  const radius = 115;
  const cx = width / 2;
  const cy = height / 2 + 10;

  const svg = container.append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);

  const angleSlice = (Math.PI * 2) / axes.length;

  // Anéis concêntricos
  [0.25, 0.5, 0.75, 1].forEach((lvl) => {
    const pts = axes.map((_, i) => [
      Math.cos(angleSlice * i - Math.PI / 2) * radius * lvl,
      Math.sin(angleSlice * i - Math.PI / 2) * radius * lvl,
    ]);
    g.append("polygon")
      .attr("points", pts.map((p) => p.join(",")).join(" "))
      .attr("fill", lvl === 1 ? "#f8fafc" : "none")
      .attr("stroke", "#cbd5e1")
      .attr("stroke-dasharray", lvl < 1 ? "3 3" : null);
  });

  // Eixos radiais e rótulos
  axes.forEach((ax, i) => {
    const angle = angleSlice * i - Math.PI / 2;
    const x2 = Math.cos(angle) * radius;
    const y2 = Math.sin(angle) * radius;
    g.append("line").attr("x1", 0).attr("y1", 0).attr("x2", x2).attr("y2", y2).attr("stroke", "#cbd5e1");

    const lx = Math.cos(angle) * (radius + 26);
    const ly = Math.sin(angle) * (radius + 20);
    g.append("text")
      .attr("x", lx)
      .attr("y", ly)
      .attr("text-anchor", "middle")
      .attr("font-size", 10.5)
      .attr("font-weight", 700)
      .attr("fill", "#334155")
      .text(ax.label.replace("\n", " "));
  });

  const buildPolygon = (vals) =>
    axes.map((ax, i) => {
      const r = norm(vals[ax.key], ax) * radius;
      const angle = angleSlice * i - Math.PI / 2;
      return {
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        ax,
        raw: vals[ax.key],
      };
    });

  const wldPoly = buildPolygon(wldVals);
  const braPoly = buildPolygon(braVals);

  // Polígono Mundo
  g.append("polygon")
    .attr("points", wldPoly.map((p) => `${p.x},${p.y}`).join(" "))
    .attr("fill", "rgba(37, 99, 235, 0.14)")
    .attr("stroke", "#2563eb")
    .attr("stroke-width", 2.2)
    .attr("stroke-dasharray", "5 3");

  // Polígono Brasil
  g.append("polygon")
    .attr("points", braPoly.map((p) => `${p.x},${p.y}`).join(" "))
    .attr("fill", "rgba(0, 135, 90, 0.22)")
    .attr("stroke", "#00875a")
    .attr("stroke-width", 2.8);

  // Polígono Seleção Brush (coordenado com o Scatterplot!)
  const brushPoly = brushVals ? buildPolygon(brushVals) : null;
  if (brushPoly) {
    g.append("polygon")
      .attr("points", brushPoly.map((p) => `${p.x},${p.y}`).join(" "))
      .attr("fill", "rgba(217, 119, 6, 0.18)")
      .attr("stroke", "#d97706")
      .attr("stroke-width", 2.5)
      .attr("stroke-dasharray", "4 2");
  }

  // Vértices interativos
  const addDots = (poly, label, color) => {
    g.selectAll(`.rd-${label}`)
      .data(poly)
      .join("circle")
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", 4.5)
      .attr("fill", color)
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 1.5)
      .style("cursor", "pointer")
      .on("mouseenter", (event, d) => {
        const braVal = braVals[d.ax.key];
        const wldVal = wldVals[d.ax.key];
        const brushRow = brushVals
          ? `<div class="tt-row"><span class="tt-key" style="color:#fcd34d">● Seleção Brush</span><span class="tt-val">${fmtDec(brushVals[d.ax.key], 1)} ${d.ax.unit}</span></div>`
          : "";
        showTooltip(
          event,
          `<div class="tt-title">${spName} - ${d.ax.label.replace("\n", " ")}</div>
           <div class="tt-row"><span class="tt-key" style="color:#6ee7b7">● Medalhistas Brasil</span><span class="tt-val">${fmtDec(braVal, 1)} ${d.ax.unit}</span></div>
           <div class="tt-row"><span class="tt-key" style="color:#93c5fd">● Medalhistas Mundo</span><span class="tt-val">${fmtDec(wldVal, 1)} ${d.ax.unit}</span></div>${brushRow}`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseleave", hideTooltip);
  };

  addDots(wldPoly, "WLD", "#2563eb");
  addDots(braPoly, "BRA", "#00875a");
  if (brushPoly) addDots(brushPoly, "BRUSH", "#d97706");

  // Legenda
  const leg = svg.append("g").attr("transform", `translate(16, 16)`);
  leg.append("rect").attr("x", 0).attr("y", -6).attr("width", 11).attr("height", 11).attr("rx", 3).attr("fill", "#00875a");
  leg.append("text").attr("x", 16).attr("y", 4).attr("font-size", 10.5).attr("font-weight", 700).attr("fill", "#006644").text(`Brasil (n=${braProf.n})`);
  leg.append("rect").attr("x", 122).attr("y", -6).attr("width", 11).attr("height", 11).attr("rx", 3).attr("fill", "#2563eb");
  leg.append("text").attr("x", 138).attr("y", 4).attr("font-size", 10.5).attr("font-weight", 600).attr("fill", "#1d4ed8").text(`Mundo (n=${wldProf.n})`);
  if (brushVals) {
    leg.append("rect").attr("x", 252).attr("y", -6).attr("width", 11).attr("height", 11).attr("rx", 3).attr("fill", "#d97706");
    leg.append("text").attr("x", 268).attr("y", 4).attr("font-size", 10.5).attr("font-weight", 700).attr("fill", "#b45309").text(`Brush (n=${brushVals.n})`);
  }

  const diffH = braProf.avg_height - wldProf.avg_height;
  const diffW = braProf.avg_weight - wldProf.avg_weight;
  if (brushVals) {
    insightEl.innerHTML = `<span><strong>Coordenado com Scatterplot:</strong> O subgrupo selecionado no Brush (${brushVals.n} atletas) tem perfil médio de <strong>${fmtDec(brushVals.avg_height, 1)} cm</strong>, <strong>${fmtDec(brushVals.avg_weight, 1)} kg</strong> e IMC <strong>${fmtDec(brushVals.avg_bmi, 1)}</strong>, sobreposto em dourado frente aos medalhistas de ${spName}.</span>`;
  } else {
    insightEl.innerHTML = `<span><strong>${spName}:</strong> Medalhistas brasileiros medem em média <strong>${fmtDec(braProf.avg_height, 1)} cm</strong> (${diffH >= 0 ? "+" : ""}${fmtDec(diffH, 1)} cm vs mundo) e pesam <strong>${fmtDec(braProf.avg_weight, 1)} kg</strong> (${diffW >= 0 ? "+" : ""}${fmtDec(diffW, 1)} kg vs mundo), com IMC médio de <strong>${fmtDec(braProf.avg_bmi, 1)}</strong>.</span>`;
  }
}
