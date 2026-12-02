// ============================================================================
// 04_biometria_scatter_e_tendencia.js — Seção 4: Scatterplot Biométrico (2D Brush)
// e Evolução Biométrica por Década (1920–2020).
// Cole cada bloco abaixo em uma célula separada no ObservableHQ.
// ============================================================================


// === CÉLULA 19: Filtro Medalhistas vs Todos para o Scatterplot ===
viewof scatterMode = Inputs.radio(
  new Map([
    ["Apenas Medalhistas", "medalists"],
    ["Todos os Atletas", "all"],
  ]),
  { label: "Amostra Biométrica", value: "medalists" }
)


// === CÉLULA 20: Scatterplot Biométrico (Altura x Peso) com 2D Brush ===
chartScatter = {
  const wrapper = document.createElement("div");
  wrapper.className = "obs-chart-wrap";

  const pts = data.scatter_points.filter((p) => {
    if (selectedSport !== "ALL" && p.sp !== selectedSport) return false;
    if (selectedSex === "Male" && p.sx !== "M") return false;
    if (selectedSex === "Female" && p.sx !== "F") return false;
    if (scatterMode === "medalists" && p.m === "None") return false;
    return true;
  });

  const width = 640;
  const height = 410;
  const margin = { top: 26, right: 24, bottom: 44, left: 54 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const xDom = pts.length ? [Math.max(135, d3.min(pts, (d) => d.h) - 6), Math.min(225, d3.max(pts, (d) => d.h) + 6)] : [145, 215];
  const yDom = pts.length ? [Math.max(35, d3.min(pts, (d) => d.w) - 6), Math.min(165, d3.max(pts, (d) => d.w) + 8)] : [40, 130];

  const x = d3.scaleLinear().domain(xDom).nice().range([0, innerW]);
  const y = d3.scaleLinear().domain(yDom).nice().range([innerH, 0]);

  g.append("g").selectAll("line").data(y.ticks(6)).join("line").attr("class", "grid-line").attr("x1", 0).attr("x2", innerW).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
  g.append("g").selectAll("line").data(x.ticks(6)).join("line").attr("class", "grid-line").attr("x1", (d) => x(d)).attr("x2", (d) => x(d)).attr("y1", 0).attr("y2", innerH);

  // Curvas de IMC (20 e 25)
  const hSeq = d3.range(x.domain()[0], x.domain()[1] + 1, 2);
  [20, 25].forEach((bmiVal) => {
    const cPts = hSeq.map((h) => ({ h, w: bmiVal * (h / 100) ** 2 })).filter((p) => p.w >= y.domain()[0] && p.w <= y.domain()[1]);
    if (cPts.length > 2) {
      g.append("path").datum(cPts).attr("fill", "none").attr("stroke", "#94a3b8").attr("stroke-dasharray", "4 4").attr("opacity", 0.65)
        .attr("d", d3.line().x((d) => x(d.h)).y((d) => y(d.w)));
      const last = cPts[cPts.length - 1];
      g.append("text").attr("x", x(last.h) - 4).attr("y", y(last.w) - 4).attr("text-anchor", "end").attr("font-size", 9.5).attr("fill", "#64748b").text(`IMC ${bmiVal}`);
    }
  });

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(7));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));
  g.append("text").attr("x", innerW / 2).attr("y", innerH + 36).attr("text-anchor", "middle").attr("font-size", 11).attr("font-weight", 600).attr("fill", "#475569").text("Altura (cm)");
  g.append("text").attr("transform", "rotate(-90)").attr("x", -innerH / 2).attr("y", -38).attr("text-anchor", "middle").attr("font-size", 11).attr("font-weight", 600).attr("fill", "#475569").text("Peso (kg)");

  const ordered = [...pts].sort((a, b) => (a.o === "BRA" && a.m !== "None" ? 3 : a.o === "BRA" ? 2 : 1) - (b.o === "BRA" && b.m !== "None" ? 3 : b.o === "BRA" ? 2 : 1));

  const circles = g.append("g").selectAll("circle").data(ordered).join("circle")
    .attr("cx", (d) => x(d.h)).attr("cy", (d) => y(d.w))
    .attr("r", (d) => (d.o === "BRA" && d.m !== "None" ? 4.4 : d.o === "BRA" ? 3.2 : 2.8))
    .attr("fill", (d) => (d.o === "BRA" && d.m !== "None" ? "#00875a" : d.o === "BRA" ? "#6ee7b7" : "#3b82f6"))
    .attr("stroke", (d) => (d.o === "BRA" && d.m !== "None" ? "#f59e0b" : "#ffffff"))
    .attr("stroke-width", (d) => (d.o === "BRA" && d.m !== "None" ? 1.2 : 0.4))
    .attr("opacity", (d) => (d.o === "BRA" && d.m !== "None" ? 0.92 : d.o === "BRA" ? 0.55 : 0.34));

  // Centróides Médios com descolisão
  const braMed = pts.filter((p) => p.o === "BRA" && p.m !== "None");
  const wldMed = pts.filter((p) => p.o === "WORLD" && p.m !== "None");
  const centroids = [];
  if (wldMed.length >= 2) centroids.push({ id: "wld", mh: d3.mean(wldMed, (d) => d.h), mw: d3.mean(wldMed, (d) => d.w), color: "#1d4ed8", label: "Média Mundo" });
  if (braMed.length >= 2) centroids.push({ id: "bra", mh: d3.mean(braMed, (d) => d.h), mw: d3.mean(braMed, (d) => d.w), color: "#006644", label: "Média BRA" });

  centroids.forEach((c) => { c.cx = x(c.mh); c.cy = y(c.mw); c.labelY = c.id === "bra" ? c.cy - 18 : c.cy + 22; });
  if (centroids.length === 2 && Math.abs(centroids[0].labelY - centroids[1].labelY) < 22) {
    const upper = centroids[0].cy <= centroids[1].cy ? centroids[0] : centroids[1];
    const lower = upper === centroids[0] ? centroids[1] : centroids[0];
    upper.labelY = Math.max(14, upper.cy - 20);
    lower.labelY = Math.min(innerH - 8, lower.cy + 24);
  }
  centroids.forEach((c) => {
    const cg = g.append("g").attr("pointer-events", "none");
    cg.append("circle").attr("cx", c.cx).attr("cy", c.cy).attr("r", 7.5).attr("fill", "none").attr("stroke", c.color).attr("stroke-width", 2.4);
    const txt = `${c.label} (${utils.fmtDec(c.mh, 1)}cm, ${utils.fmtDec(c.mw, 1)}kg)`;
    const alignRight = c.cx > innerW * 0.56;
    const lx = alignRight ? c.cx - 12 : c.cx + 12;
    const estW = txt.length * 5.6 + 10;
    cg.append("rect").attr("x", alignRight ? lx - estW : lx - 4).attr("y", c.labelY - 10).attr("width", estW).attr("height", 15).attr("rx", 4).attr("fill", "rgba(255,255,255,0.92)").attr("stroke", c.color).attr("stroke-width", 0.8);
    cg.append("text").attr("x", lx).attr("y", c.labelY + 1).attr("text-anchor", alignRight ? "end" : "start").attr("font-size", 9.8).attr("font-weight", 800).attr("fill", c.color).text(txt);
  });

  // Painel de resumo do 2D Brush
  const summaryDiv = document.createElement("div");
  summaryDiv.className = "obs-summary";
  const updateSummary = (picked) => {
    if (!picked) {
      summaryDiv.innerHTML = `<strong>${utils.fmtInt(ordered.length)} atletas visíveis.</strong> Arraste um retângulo sobre o gráfico para filtrar uma faixa corporal (Altura × Peso).`;
      return;
    }
    const nBra = picked.filter((p) => p.o === "BRA" && p.m !== "None").length;
    const topSp = d3.rollups(picked, (v) => v.length, (d) => d.sp).sort((a, b) => b[1] - a[1])[0];
    summaryDiv.innerHTML = `<strong>Zona selecionada:</strong> ${utils.fmtInt(picked.length)} atletas (${nBra} medalhistas BRA) - Média <strong>${utils.fmtDec(d3.mean(picked, (d) => d.h), 1)} cm / ${utils.fmtDec(d3.mean(picked, (d) => d.w), 1)} kg</strong> - Esporte dominante: <strong>${topSp ? data.meta.sport_pt[topSp[0]] || topSp[0] : "—"}</strong>`;
  };
  updateSummary(null);

  g.append("g").call(
    d3.brush().extent([[0, 0], [innerW, innerH]]).on("brush end", ({ selection }) => {
      if (!selection) {
        circles.attr("opacity", (d) => (d.o === "BRA" && d.m !== "None" ? 0.92 : d.o === "BRA" ? 0.55 : 0.34));
        updateSummary(null);
        return;
      }
      const [[x0, y0], [x1, y1]] = selection;
      const picked = [];
      circles.attr("opacity", (d) => {
        const inside = x(d.h) >= x0 && x(d.h) <= x1 && y(d.w) >= y0 && y(d.w) <= y1;
        if (inside) picked.push(d);
        return inside ? 0.95 : 0.08;
      });
      updateSummary(picked);
    })
  );

  // Tooltip por proximidade
  svg.on("mousemove", (event) => {
    const [mx, my] = d3.pointer(event, g.node());
    if (mx < 0 || mx > innerW || my < 0 || my > innerH) { utils.hideTooltip(); return; }
    let best = null, bestD = 144;
    for (let i = ordered.length - 1; i >= 0; i--) {
      const p = ordered[i];
      const d2 = (x(p.h) - mx) ** 2 + (y(p.w) - my) ** 2;
      if (d2 < bestD) { bestD = d2; best = p; }
    }
    if (best) {
      utils.showTooltip(event, `<div class="tt-title">${best.n} (${best.c})</div>
        <div class="tt-row"><span class="tt-key">Modalidade</span><span class="tt-val">${data.meta.sport_pt[best.sp] || best.sp} (${best.y})</span></div>
        <div class="tt-row"><span class="tt-key">Altura / Peso</span><span class="tt-val">${best.h} cm - ${best.w} kg (IMC ${best.bmi})</span></div>`);
    } else utils.hideTooltip();
  }).on("mouseleave", utils.hideTooltip);

  wrapper.appendChild(svg.node());
  wrapper.appendChild(summaryDiv);
  return wrapper;
}


// === CÉLULA 21: Métrica da Tendência Biométrica por Década ===
viewof trendMetric = Inputs.radio(
  new Map([
    ["Altura Média (cm)", "avg_height"],
    ["Peso Médio (kg)", "avg_weight"],
    ["IMC Médio", "avg_bmi"],
  ]),
  { label: "Métrica Histórica", value: "avg_height" }
)


// === CÉLULA 22: Gráfico de Evolução Biométrica por Década (Brasil vs Mundo) ===
chartBioTrend = {
  const rows = data.decade_trends.filter((r) => r.sport === selectedSport && r.sex === selectedSex && r.decade >= 1920);
  const bra = rows.filter((r) => r.origin === "BRA").sort((a, b) => a.decade - b.decade);
  const wld = rows.filter((r) => r.origin === "WORLD").sort((a, b) => a.decade - b.decade);

  const width = 640;
  const height = 360;
  const margin = { top: 28, right: 34, bottom: 42, left: 54 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const allPts = [...bra, ...wld];
  const x = d3.scaleLinear().domain([1920, 2020]).range([0, innerW]);
  const [yMin, yMax] = d3.extent(allPts, (d) => d[trendMetric]);
  const pad = Math.max((yMax - yMin) * 0.18, 2);
  const y = d3.scaleLinear().domain([yMin - pad, yMax + pad]).nice().range([innerH, 0]);

  g.append("g").selectAll("line").data(y.ticks(6)).join("line").attr("class", "grid-line").attr("x1", 0).attr("x2", innerW).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x).tickValues([1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]).tickFormat((d) => `${d}s`));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));

  const line = d3.line().x((d) => x(d.decade)).y((d) => y(d[trendMetric])).curve(d3.curveMonotoneX);

  const draw = (arr, color, label, dashed) => {
    if (!arr.length) return;
    g.append("path").datum(arr).attr("fill", "none").attr("stroke", color).attr("stroke-width", dashed ? 2.4 : 3.2).attr("stroke-dasharray", dashed ? "6 4" : null).attr("d", line);
    g.selectAll(`.bt-${label}`).data(arr).join("circle").attr("cx", (d) => x(d.decade)).attr("cy", (d) => y(d[trendMetric]))
      .attr("r", dashed ? 3.5 : 4.5).attr("fill", dashed ? color : "#ffffff").attr("stroke", color).attr("stroke-width", 2)
      .on("mouseenter", (event, d) => {
        utils.showTooltip(event, `<div class="tt-title">${label} - ${d.decade}s</div>
          <div class="tt-row"><span class="tt-key">Altura / Peso</span><span class="tt-val">${utils.fmtDec(d.avg_height, 1)} cm · ${utils.fmtDec(d.avg_weight, 1)} kg</span></div>
          <div class="tt-row"><span class="tt-key">IMC / Amostra</span><span class="tt-val">${utils.fmtDec(d.avg_bmi, 1)} · ${utils.fmtInt(d.n)} atletas</span></div>`);
      })
      .on("mousemove", utils.moveTooltip).on("mouseleave", utils.hideTooltip);
  };

  draw(wld, "#2563eb", "Resto do Mundo", true);
  draw(bra, "#00875a", "Brasil", false);

  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 14)`);
  leg.append("line").attr("x1", 0).attr("x2", 20).attr("stroke", "#00875a").attr("stroke-width", 3);
  leg.append("text").attr("x", 26).attr("y", 4).attr("font-size", 11).attr("font-weight", 700).attr("fill", "#006644").text("Brasil");
  leg.append("line").attr("x1", 86).attr("x2", 106).attr("stroke", "#2563eb").attr("stroke-width", 2.4).attr("stroke-dasharray", "5 3");
  leg.append("text").attr("x", 112).attr("y", 4).attr("font-size", 11).attr("font-weight", 600).attr("fill", "#1d4ed8").text("Resto do Mundo");

  return svg.node();
}
