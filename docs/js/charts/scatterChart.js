
import { fmtDec, fmtInt, showTooltip, moveTooltip, hideTooltip } from "../utils.js";

function findSelectedNoc(data, selectedIso3) {
  if (!selectedIso3 || selectedIso3 === "BRA") return null;
  const found = data.map_countries.find((c) => c.iso3 === selectedIso3);
  return found ? found.noc : selectedIso3;
}

export function renderScatterChart(containerSelector, data, state, onScatterBrush) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const sportFilter = state.selectedSport || "ALL";
  const sexFilter = state.selectedSex || "ALL";
  const mode = state.scatterMode || "medalists";
  const selNoc = findSelectedNoc(data, state.selectedIso3);
  const selCountryObj = selNoc ? data.map_countries.find((c) => c.iso3 === state.selectedIso3) : null;

  const pts = data.scatter_points.filter((p) => {
    if (sportFilter !== "ALL" && p.sp !== sportFilter) return false;
    if (sexFilter === "Male" && p.sx !== "M") return false;
    if (sexFilter === "Female" && p.sx !== "F") return false;
    if (mode === "medalists" && p.m === "None") return false;
    return true;
  });

  const subEl = document.getElementById("scatter-subtitle");
  const brushInfoEl = document.getElementById("scatter-brush-info");
  const spLabel = sportFilter === "ALL" ? "Todas as modalidades medalhistas" : data.meta.sport_pt[sportFilter] || sportFilter;
  const sexLabel = sexFilter === "ALL" ? "Ambos os sexos" : sexFilter === "Male" ? "Masculino" : "Feminino";
  subEl.textContent = `${spLabel} - ${sexLabel} - ${fmtInt(pts.length)} atletas exibidos`;

  const width = 580;
  const height = 390;
  const margin = { top: 24, right: 24, bottom: 44, left: 54 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container.append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const xDom = pts.length
    ? [Math.max(135, d3.min(pts, (d) => d.h) - 6), Math.min(225, d3.max(pts, (d) => d.h) + 6)]
    : [145, 215];
  const yDom = pts.length
    ? [Math.max(35, d3.min(pts, (d) => d.w) - 6), Math.min(165, d3.max(pts, (d) => d.w) + 8)]
    : [40, 130];

  const x = d3.scaleLinear().domain(xDom).nice().range([0, innerW]);
  const y = d3.scaleLinear().domain(yDom).nice().range([innerH, 0]);

  // Grid
  g.append("g")
    .selectAll("line")
    .data(y.ticks(6))
    .join("line")
    .attr("class", "grid-line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d));

  g.append("g")
    .selectAll("line")
    .data(x.ticks(6))
    .join("line")
    .attr("class", "grid-line")
    .attr("x1", (d) => x(d))
    .attr("x2", (d) => x(d))
    .attr("y1", 0)
    .attr("y2", innerH);

  // Curvas de referência de IMC (IMC = 20 e IMC = 25)
  const hSeq = d3.range(x.domain()[0], x.domain()[1] + 1, 2);
  [20, 25].forEach((bmiVal) => {
    const curvePts = hSeq
      .map((h) => ({ h, w: bmiVal * (h / 100) * (h / 100) }))
      .filter((p) => p.w >= y.domain()[0] && p.w <= y.domain()[1]);
    if (curvePts.length > 2) {
      g.append("path")
        .datum(curvePts)
        .attr("fill", "none")
        .attr("stroke", "#94a3b8")
        .attr("stroke-dasharray", "4 4")
        .attr("stroke-width", 1)
        .attr("opacity", 0.6)
        .attr("d", d3.line().x((d) => x(d.h)).y((d) => y(d.w)));

      const last = curvePts[curvePts.length - 1];
      g.append("text")
        .attr("x", x(last.h) - 4)
        .attr("y", y(last.w) - 4)
        .attr("text-anchor", "end")
        .attr("font-size", 9.5)
        .attr("fill", "#64748b")
        .text(`IMC ${bmiVal}`);
    }
  });

  // Eixos
  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(7));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));

  g.append("text")
    .attr("x", innerW / 2)
    .attr("y", innerH + 36)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-weight", 600)
    .attr("fill", "#475569")
    .text("Altura (cm)");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerH / 2)
    .attr("y", -38)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-weight", 600)
    .attr("fill", "#475569")
    .text("Peso (kg)");

  // Ordenar: Medalhistas BRA e País Selecionado no topo
  const isSelPt = (p) => Boolean(selNoc && p.c === selNoc);
  const ordered = [...pts].sort((a, b) => {
    const score = (p) =>
      p.o === "BRA" && p.m !== "None"
        ? 4
        : isSelPt(p)
        ? 3
        : p.o === "BRA"
        ? 2
        : 1;
    return score(a) - score(b);
  });

  const baseOpacity = (d) => {
    if (d.o === "BRA" && d.m !== "None") return 0.92;
    if (isSelPt(d)) return 0.9;
    if (d.o === "BRA") return 0.55;
    return selNoc ? 0.18 : 0.34;
  };

  const circles = g
    .append("g")
    .selectAll("circle")
    .data(ordered)
    .join("circle")
    .attr("cx", (d) => x(d.h))
    .attr("cy", (d) => y(d.w))
    .attr("r", (d) =>
      d.o === "BRA" && d.m !== "None" ? 4.4 : isSelPt(d) ? 4.2 : d.o === "BRA" ? 3.2 : 2.8
    )
    .attr("fill", (d) => {
      if (d.o === "BRA" && d.m !== "None") return "#00875a";
      if (isSelPt(d)) return "#d97706";
      if (d.o === "BRA") return "#6ee7b7";
      return "#3b82f6";
    })
    .attr("stroke", (d) =>
      d.o === "BRA" && d.m !== "None"
        ? "#f59e0b"
        : isSelPt(d)
        ? "#78350f"
        : "#ffffff"
    )
    .attr("stroke-width", (d) =>
      d.o === "BRA" && d.m !== "None" ? 1.2 : isSelPt(d) ? 1.1 : 0.4
    )
    .attr("opacity", baseOpacity);

  // Centróides Médios (Brasil medalhistas vs Mundo medalhistas vs Algum pais selecionado)
  const braMed = pts.filter((p) => p.o === "BRA" && p.m !== "None");
  const wldMed = pts.filter((p) => p.o === "WORLD" && p.m !== "None");
  const selPts = selNoc ? pts.filter((p) => p.c === selNoc) : [];

  const centroids = [];
  if (wldMed.length >= 2) {
    centroids.push({
      id: "wld",
      mh: d3.mean(wldMed, (d) => d.h),
      mw: d3.mean(wldMed, (d) => d.w),
      color: "#1d4ed8",
      label: "Média Mundo",
    });
  }
  if (braMed.length >= 2) {
    centroids.push({
      id: "bra",
      mh: d3.mean(braMed, (d) => d.h),
      mw: d3.mean(braMed, (d) => d.w),
      color: "#006644",
      label: "Média BRA",
    });
  }
  if (selPts.length >= 2 && selCountryObj) {
    centroids.push({
      id: "sel",
      mh: d3.mean(selPts, (d) => d.h),
      mw: d3.mean(selPts, (d) => d.w),
      color: "#b45309",
      label: `Média ${selCountryObj.name}`,
    });
  }

  centroids.forEach((c) => {
    c.cx = x(c.mh);
    c.cy = y(c.mw);
    c.labelY = c.id === "bra" ? c.cy - 18 : c.id === "sel" ? c.cy - 36 : c.cy + 22;
  });

  // Relaxamento vertical generalizado para evitar colisão entre 2 ou 3 etiquetas
  centroids.sort((a, b) => a.labelY - b.labelY);
  const minLabelGap = 19;
  for (let i = 1; i < centroids.length; i++) {
    if (centroids[i].labelY - centroids[i - 1].labelY < minLabelGap) {
      centroids[i].labelY = centroids[i - 1].labelY + minLabelGap;
    }
  }
  for (let i = centroids.length - 1; i >= 0; i--) {
    if (centroids[i].labelY > innerH - 8) centroids[i].labelY = innerH - 8;
    if (i > 0 && centroids[i].labelY - centroids[i - 1].labelY < minLabelGap) {
      centroids[i - 1].labelY = centroids[i].labelY - minLabelGap;
    }
  }

  centroids.forEach((c) => {
    const cg = g.append("g").attr("pointer-events", "none");
    cg.append("circle").attr("cx", c.cx).attr("cy", c.cy).attr("r", 7.5).attr("fill", "none").attr("stroke", c.color).attr("stroke-width", 2.4);
    cg.append("line").attr("x1", c.cx - 10).attr("x2", c.cx + 10).attr("y1", c.cy).attr("y2", c.cy).attr("stroke", c.color).attr("stroke-width", 2);
    cg.append("line").attr("x1", c.cx).attr("x2", c.cx).attr("y1", c.cy - 10).attr("y2", c.cy + 10).attr("stroke", c.color).attr("stroke-width", 2);

    const textStr = `${c.label} (${fmtDec(c.mh, 1)}cm, ${fmtDec(c.mw, 1)}kg)`;
    const alignRight = c.cx > innerW * 0.56;
    const lx = alignRight ? c.cx - 12 : c.cx + 12;
    const estW = textStr.length * 5.6 + 10;

    cg.append("rect")
      .attr("x", alignRight ? lx - estW : lx - 4)
      .attr("y", c.labelY - 10)
      .attr("width", estW)
      .attr("height", 15)
      .attr("rx", 4)
      .attr("fill", "rgba(255, 255, 255, 0.94)")
      .attr("stroke", c.color)
      .attr("stroke-width", 0.9);

    cg.append("text")
      .attr("x", lx)
      .attr("y", c.labelY + 1)
      .attr("text-anchor", alignRight ? "end" : "start")
      .attr("font-size", 9.8)
      .attr("font-weight", 800)
      .attr("fill", c.color)
      .text(textStr);
  });

  // 2D Brush coordenado com Tendência por Década e Radar Biométrico
  const clearBrushBtn = document.getElementById("btn-clear-scatter-brush");

  const updateBrushSummary = (selected) => {
    if (!selected || selected.length === ordered.length) {
      if (clearBrushBtn) clearBrushBtn.style.display = "none";
      const bh = braMed.length ? fmtDec(d3.mean(braMed, (d) => d.h), 1) : "-";
      const bw = braMed.length ? fmtDec(d3.mean(braMed, (d) => d.w), 1) : "-";
      const wh = wldMed.length ? fmtDec(d3.mean(wldMed, (d) => d.h), 1) : "-";
      const ww = wldMed.length ? fmtDec(d3.mean(wldMed, (d) => d.w), 1) : "-";
      const selStr =
        selPts.length > 0 && selCountryObj
          ? ` | Destaque <strong>${selCountryObj.name}</strong> (${selPts.length} atl., média ${fmtDec(d3.mean(selPts, (d) => d.h), 1)} cm)`
          : "";
      brushInfoEl.innerHTML = `<span><strong>Média Medalhistas:</strong> Brasil <strong>${bh} cm / ${bw} kg</strong> vs Mundo <strong>${wh} cm / ${ww} kg</strong>${selStr}. Arraste no gráfico para filtrar a Tendência e o Radar.</span>`;
      return;
    }
    if (clearBrushBtn) clearBrushBtn.style.display = "inline-block";
    const nBra = selected.filter((p) => p.o === "BRA" && p.m !== "None").length;
    const mh = fmtDec(d3.mean(selected, (d) => d.h), 1);
    const mw = fmtDec(d3.mean(selected, (d) => d.w), 1);
    const topSp = d3.rollups(selected, (v) => v.length, (d) => d.sp).sort((a, b) => b[1] - a[1])[0];
    const topSpName = topSp ? data.meta.sport_pt[topSp[0]] || topSp[0] : "-";
    brushInfoEl.innerHTML = `<span><strong>Zona selecionada (Brush):</strong> ${fmtInt(selected.length)} atletas (${nBra} medalhistas BRA) - Média <strong>${mh} cm / ${mw} kg</strong> - Modalidade dominante: <strong>${topSpName}</strong> (Tendência e Radar atualizados!)</span>`;
  };

  updateBrushSummary(null);

  const brush = d3
    .brush()
    .extent([[0, 0], [innerW, innerH]])
    .on("brush end", ({ selection, type }) => {
      if (!selection) {
        circles.attr("opacity", baseOpacity);
        updateBrushSummary(null);
        if (onScatterBrush) onScatterBrush(null);
        return;
      }
      const [[x0, y0], [x1, y1]] = selection;
      const picked = [];
      circles.attr("opacity", (d) => {
        const cx = x(d.h);
        const cy = y(d.w);
        const inside = cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
        if (inside) picked.push(d);
        return inside ? 0.95 : 0.08;
      });
      updateBrushSummary(picked);
      // Propaga para Tendência por Década e Radar no fim do arraste (ou em tempo real com custo baixo)
      if (onScatterBrush && (type === "end" || picked.length > 0)) {
        onScatterBrush(picked.length >= 2 ? picked : null);
      }
    });

  const brushG = g.append("g").attr("class", "brush").call(brush);

  if (clearBrushBtn) {
    clearBrushBtn.onclick = () => {
      brushG.call(brush.move, null);
      circles.attr("opacity", baseOpacity);
      updateBrushSummary(null);
      if (onScatterBrush) onScatterBrush(null);
    };
  }

  // Tooltip via busca do ponto mais próximo (compatível com brush)
  svg.on("mousemove", (event) => {
    const [mx, my] = d3.pointer(event, g.node());
    if (mx < 0 || mx > innerW || my < 0 || my > innerH) {
      hideTooltip();
      return;
    }
    let best = null;
    let bestDist = 144;
    for (let i = ordered.length - 1; i >= 0; i--) {
      const p = ordered[i];
      const dx = x(p.h) - mx;
      const dy = y(p.w) - my;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) {
        bestDist = d2;
        best = p;
      }
    }
    if (best) {
      const medalPt = { Gold: "Ouro", Silver: "Prata", Bronze: "Bronze", None: "Sem medalha" }[best.m];
      showTooltip(
        event,
        `<div class="tt-title">${best.n} (${best.c})</div>
         <div class="tt-row"><span class="tt-key">Modalidade</span><span class="tt-val">${data.meta.sport_pt[best.sp] || best.sp} (${best.y})</span></div>
         <div class="tt-row"><span class="tt-key">Resultado</span><span class="tt-val">${medalPt}</span></div>
         <div class="tt-row"><span class="tt-key">Altura / Peso</span><span class="tt-val">${best.h} cm - ${best.w} kg</span></div>
         <div class="tt-row"><span class="tt-key">IMC / Idade</span><span class="tt-val">${best.bmi} - ${best.age || "-"} anos</span></div>`
      );
    } else {
      hideTooltip();
    }
  }).on("mouseleave", hideTooltip);

  // Legenda superior
  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 12)`);
  const legItems = [
    { lbl: "Medalhistas BRA", fill: "#00875a", stroke: "#f59e0b", x: 0 },
    { lbl: "Medalhistas Mundo", fill: "#3b82f6", stroke: "#ffffff", x: 118 },
  ];
  if (selNoc && selCountryObj && selPts.length > 0) {
    legItems.push({ lbl: selCountryObj.name, fill: "#d97706", stroke: "#78350f", x: 248 });
  } else if (mode === "all") {
    legItems.push({ lbl: "BRA (sem medalha)", fill: "#6ee7b7", stroke: "#00875a", x: 248 });
  }
  legItems.forEach((it) => {
    leg.append("circle").attr("cx", it.x).attr("cy", 0).attr("r", 4.5).attr("fill", it.fill).attr("stroke", it.stroke).attr("stroke-width", 1.2);
    leg.append("text").attr("x", it.x + 9).attr("y", 4).attr("font-size", 10.2).attr("fill", "#334155").text(it.lbl);
  });
}

export function renderBioTrendChart(containerSelector, data, state) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const sportFilter = state.selectedSport || "ALL";
  const sexFilter = state.selectedSex || "ALL";
  const metric = state.trendMetric || "avg_height";
  const brushedPts = state.scatterBrushedPoints;
  const metricLabel = {
    avg_height: "Altura Média (cm)",
    avg_weight: "Peso Médio (kg)",
    avg_bmi: "IMC Médio (kg/m²)",
  }[metric];

  const rows = data.decade_trends.filter(
    (r) => r.sport === sportFilter && r.sex === sexFilter && r.decade >= 1920
  );

  const braRows = rows.filter((r) => r.origin === "BRA").sort((a, b) => a.decade - b.decade);
  const wldRows = rows.filter((r) => r.origin === "WORLD").sort((a, b) => a.decade - b.decade);

  // Agregar seleção do 2D Brush por década (quando ativa!)
  let brushRows = [];
  if (brushedPts && brushedPts.length >= 2) {
    const grouped = d3.rollups(
      brushedPts.filter((p) => p.d >= 1920),
      (arr) => ({
        avg_height: d3.mean(arr, (d) => d.h),
        avg_weight: d3.mean(arr, (d) => d.w),
        avg_bmi: d3.mean(arr, (d) => d.bmi),
        n: arr.length,
      }),
      (d) => d.d
    );
    brushRows = grouped
      .map(([decade, vals]) => ({ decade, ...vals }))
      .sort((a, b) => a.decade - b.decade);
  }

  const subEl = document.getElementById("trend-subtitle");
  const insightEl = document.getElementById("insight-bio");
  const spLabel = sportFilter === "ALL" ? "Todas as modalidades" : data.meta.sport_pt[sportFilter] || sportFilter;
  const sexLabel = sexFilter === "ALL" ? "Todos" : sexFilter === "Male" ? "Masculino" : "Feminino";
  subEl.textContent = brushRows.length
    ? `${spLabel} (${sexLabel}) - ${metricLabel} + Zona Brush (${brushedPts.length} atl.)`
    : `${spLabel} (${sexLabel}) - ${metricLabel}`;

  const width = 560;
  const height = 365;
  const margin = { top: 26, right: 34, bottom: 42, left: 54 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container.append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const allPts = [...braRows, ...wldRows, ...brushRows];
  if (allPts.length === 0) {
    g.append("text").attr("x", innerW / 2).attr("y", innerH / 2).attr("text-anchor", "middle").attr("fill", "#64748b").text("Sem dados suficientes para este recorte.");
    return;
  }

  const x = d3.scaleLinear().domain([1920, 2020]).range([0, innerW]);
  const [yMin, yMax] = d3.extent(allPts, (d) => d[metric]);
  const pad = Math.max((yMax - yMin) * 0.18, 2);
  const y = d3.scaleLinear().domain([yMin - pad, yMax + pad]).nice().range([innerH, 0]);

  g.append("g")
    .selectAll("line")
    .data(y.ticks(6))
    .join("line")
    .attr("class", "grid-line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d));

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).tickValues([1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]).tickFormat((d) => (d === 2020 ? "2020" : `${d}s`)));

  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerH / 2)
    .attr("y", -40)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-weight", 600)
    .attr("fill", "#475569")
    .text(metricLabel);

  const line = d3.line().x((d) => x(d.decade)).y((d) => y(d[metric])).curve(d3.curveMonotoneX);

  const drawSeries = (arr, color, label, dashArray, opacity = 1) => {
    if (!arr.length) return;
    g.append("path")
      .datum(arr)
      .attr("fill", "none")
      .attr("stroke", color)
      .attr("stroke-width", dashArray ? 2.4 : 3.2)
      .attr("stroke-dasharray", dashArray)
      .attr("opacity", opacity)
      .attr("d", line);

    g.selectAll(`.bt-${label.replace(/\s+/g, "")}`)
      .data(arr)
      .join("circle")
      .attr("cx", (d) => x(d.decade))
      .attr("cy", (d) => y(d[metric]))
      .attr("r", dashArray ? 3.5 : 4.5)
      .attr("fill", dashArray ? color : "#ffffff")
      .attr("stroke", color)
      .attr("stroke-width", 2)
      .attr("opacity", opacity)
      .style("cursor", "pointer")
      .on("mouseenter", (event, d) => {
        showTooltip(
          event,
          `<div class="tt-title">${label} - Década de ${d.decade}</div>
           <div class="tt-row"><span class="tt-key">Altura Média</span><span class="tt-val">${fmtDec(d.avg_height, 1)} cm</span></div>
           <div class="tt-row"><span class="tt-key">Peso Médio</span><span class="tt-val">${fmtDec(d.avg_weight, 1)} kg</span></div>
           <div class="tt-row"><span class="tt-key">IMC Médio</span><span class="tt-val">${fmtDec(d.avg_bmi, 1)}</span></div>
           <div class="tt-row"><span class="tt-key">Amostra</span><span class="tt-val">${fmtInt(d.n)} atletas</span></div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseleave", hideTooltip);
  };

  const dimBase = brushRows.length > 0 ? 0.35 : 1;
  drawSeries(wldRows, "#2563eb", "Resto do Mundo", "6 4", dimBase);
  drawSeries(braRows, "#00875a", "Brasil", null, dimBase);
  if (brushRows.length > 0) {
    drawSeries(brushRows, "#d97706", "Seleção Brush", null, 1);
  }

  // Legenda
  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 12)`);
  leg.append("line").attr("x1", 0).attr("x2", 18).attr("y1", 0).attr("y2", 0).attr("stroke", "#00875a").attr("stroke-width", 3);
  leg.append("text").attr("x", 23).attr("y", 4).attr("font-size", 10.5).attr("font-weight", 700).attr("fill", "#006644").text("Brasil");
  leg.append("line").attr("x1", 74).attr("x2", 92).attr("y1", 0).attr("y2", 0).attr("stroke", "#2563eb").attr("stroke-width", 2.4).attr("stroke-dasharray", "5 3");
  leg.append("text").attr("x", 97).attr("y", 4).attr("font-size", 10.5).attr("font-weight", 600).attr("fill", "#1d4ed8").text("Resto do Mundo");
  if (brushRows.length > 0) {
    leg.append("line").attr("x1", 206).attr("x2", 224).attr("y1", 0).attr("y2", 0).attr("stroke", "#d97706").attr("stroke-width", 3);
    leg.append("text").attr("x", 229).attr("y", 4).attr("font-size", 10.5).attr("font-weight", 700).attr("fill", "#b45309").text("Seleção Brush");
  }

  // Insight dinâmico
  if (brushRows.length >= 1) {
    const peakDec = [...brushRows].sort((a, b) => b.n - a.n)[0];
    insightEl.innerHTML = `<span><strong>Filtro Coordenado (Brush):</strong> Os <strong>${fmtInt(brushedPts.length)} atletas</strong> da faixa corporal selecionada no Scatterplot concentram-se na década de <strong>${peakDec.decade}s</strong> (${peakDec.n} atletas), com média de <strong>${fmtDec(d3.mean(brushedPts, (d) => d.h), 1)} cm</strong> e <strong>${fmtDec(d3.mean(brushedPts, (d) => d.w), 1)} kg</strong>.</span>`;
  } else if (braRows.length >= 2) {
    const first = braRows[0];
    const last = braRows[braRows.length - 1];
    const diff = last[metric] - first[metric];
    const sign = diff >= 0 ? "+" : "";
    const unit = metric === "avg_height" ? "cm" : metric === "avg_weight" ? "kg" : "pts";
    const lastW = wldRows.find((r) => r.decade === last.decade);
    const gapStr = lastW
      ? ` Em ${last.decade}s, Brasil (${fmtDec(last[metric], 1)} ${unit}) vs Mundo (${fmtDec(lastW[metric], 1)} ${unit}).`
      : "";
    insightEl.innerHTML = `<span><strong>Tendência em ${spLabel}:</strong> Entre os anos ${first.decade} e ${last.decade}, a média brasileira variou <strong>${sign}${fmtDec(diff, 1)} ${unit}</strong>.${gapStr}</span>`;
  }
}
