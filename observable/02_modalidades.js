// ============================================================================
// 02_modalidades.js — Seção 2: Protagonismo por Modalidade & Coletivos vs Individuais
// Cole cada bloco abaixo em uma célula separada no ObservableHQ.
// ============================================================================


// === CÉLULA 13: Seletor de métrica de modalidades ===
viewof sportsMetric = Inputs.radio(
  new Map([
    ["Pódios Oficiais", "podiums"],
    ["Atletas-Medalha", "athletes"],
    ["% Mundial (1992–2020)", "share"],
  ]),
  { label: "Visão de Modalidades", value: "podiums" }
)


// === CÉLULA 14: Gráfico de Barras — Modalidades de Destaque do Brasil ===
chartSports = {
  const items = [...data.sports_summary];
  if (sportsMetric === "athletes") items.sort((a, b) => b.bra_athlete_medals - a.bra_athlete_medals);
  else if (sportsMetric === "share") items.sort((a, b) => b.bra_share_modern_pct - a.bra_share_modern_pct);
  else items.sort((a, b) => b.bra_podiums - a.bra_podiums);

  const width = 660;
  const rowH = 31;
  const margin = { top: 20, right: 90, bottom: 30, left: 135 };
  const height = items.length * rowH + margin.top + margin.bottom;
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const getVal = (d) =>
    sportsMetric === "athletes" ? d.bra_athlete_medals : sportsMetric === "share" ? d.bra_share_modern_pct : d.bra_podiums;

  const x = d3.scaleLinear().domain([0, (d3.max(items, getVal) || 10) * 1.12]).nice().range([0, innerW]);
  const y = d3.scaleBand().domain(items.map((d) => d.sport)).range([0, innerH]).padding(0.24);

  g.append("g").selectAll("line").data(x.ticks(5)).join("line")
    .attr("class", "grid-line").attr("x1", (d) => x(d)).attr("x2", (d) => x(d)).attr("y1", 0).attr("y2", innerH);
  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat((d) => (sportsMetric === "share" ? `${d}%` : d)));

  const rows = g.selectAll(".sport-row").data(items).join("g")
    .on("mouseenter", (event, d) => {
      utils.showTooltip(
        event,
        `<div class="tt-title">${d.sport_pt} ${d.is_team ? "(Coletivo)" : "(Individual)"}</div>
         <div class="tt-row"><span class="tt-key">Pódios Oficiais</span><span class="tt-val">${d.bra_podiums} (${d.bra_gold}O · ${d.bra_silver}P · ${d.bra_bronze}B)</span></div>
         <div class="tt-row"><span class="tt-key">Atletas-Medalha</span><span class="tt-val">${d.bra_athlete_medals}</span></div>
         <div class="tt-row"><span class="tt-key">Rank Mundial (92–20)</span><span class="tt-val">#${d.bra_rank_modern || "—"} (${utils.fmtDec(d.bra_share_modern_pct, 1)}%)</span></div>`
      );
    })
    .on("mousemove", utils.moveTooltip)
    .on("mouseleave", utils.hideTooltip);

  rows.append("text").attr("x", -10).attr("y", (d) => y(d.sport) + y.bandwidth() / 2 + 4).attr("text-anchor", "end")
    .attr("font-size", 11.5).attr("font-weight", (d) => (d.sport === selectedSport ? 800 : 600))
    .attr("fill", (d) => (d.sport === selectedSport ? "#006644" : "#1e293b")).text((d) => d.sport_pt);

  if (sportsMetric === "podiums") {
    rows.each(function (d) {
      const grp = d3.select(this);
      const op = selectedSport !== "ALL" && d.sport !== selectedSport ? 0.32 : 0.95;
      [
        { x0: 0, x1: d.bra_gold, c: "#f59e0b" },
        { x0: d.bra_gold, x1: d.bra_gold + d.bra_silver, c: "#94a3b8" },
        { x0: d.bra_gold + d.bra_silver, x1: d.bra_podiums, c: "#b45309" },
      ].forEach((s) => {
        if (s.x1 > s.x0) {
          grp.append("rect").attr("x", x(s.x0)).attr("y", y(d.sport))
            .attr("width", Math.max(2, x(s.x1) - x(s.x0))).attr("height", y.bandwidth()).attr("rx", 2).attr("fill", s.c).attr("opacity", op);
        }
      });
    });
  } else {
    rows.append("rect").attr("x", 0).attr("y", (d) => y(d.sport))
      .attr("width", (d) => Math.max(2, x(getVal(d)))).attr("height", y.bandwidth()).attr("rx", 4)
      .attr("fill", (d) => (d.is_team ? "#00875a" : "#1d4ed8"))
      .attr("opacity", (d) => (selectedSport !== "ALL" && d.sport !== selectedSport ? 0.32 : 0.92));
  }

  rows.append("text").attr("x", (d) => x(getVal(d)) + 6).attr("y", (d) => y(d.sport) + y.bandwidth() / 2 + 4)
    .attr("font-size", 11).attr("font-weight", 700).attr("fill", (d) => (d.bra_rank_modern === 1 ? "#006644" : "#334155"))
    .text((d) => `${sportsMetric === "share" ? utils.fmtDec(d.bra_share_modern_pct, 1) + "%" : utils.fmtInt(getVal(d))}${d.bra_rank_modern <= 3 ? ` (#${d.bra_rank_modern})` : ""}`);

  return svg.node();
}


// === CÉLULA 15: Detalhe — Coletivos vs Individuais (ou Rivais na modalidade selecionada) ===
chartSportDetail = {
  const width = 560;
  const height = 300;
  const margin = { top: 34, right: 24, bottom: 38, left: 46 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3.create("svg").attr("viewBox", `0 0 ${width} ${height}`).style("max-width", "100%");
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  if (selectedSport === "ALL") {
    const rows = data.team_vs_individual;
    const x = d3.scaleBand().domain(rows.map((d) => `${d.decade}s`)).range([0, innerW]).padding(0.28);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.coletivo + d.individual) * 1.15]).nice().range([innerH, 0]);

    g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));

    g.selectAll(".ind").data(rows).join("rect").attr("x", (d) => x(`${d.decade}s`)).attr("y", (d) => y(d.individual))
      .attr("width", x.bandwidth()).attr("height", (d) => innerH - y(d.individual)).attr("fill", "#2563eb").attr("rx", 2);
    g.selectAll(".col").data(rows).join("rect").attr("x", (d) => x(`${d.decade}s`)).attr("y", (d) => y(d.individual + d.coletivo))
      .attr("width", x.bandwidth()).attr("height", (d) => y(d.individual) - y(d.individual + d.coletivo)).attr("fill", "#00875a").attr("rx", 2);

    svg.append("text").attr("x", margin.left).attr("y", 18).attr("font-size", 12).attr("font-weight", 700).attr("fill", "#0f172a")
      .text("Pódios do Brasil por Década: Coletivos (verde) vs Individuais (azul)");
  } else {
    const sp = data.sports_summary.find((s) => s.sport === selectedSport);
    const rivals = [...sp.top_rivals_modern];
    if (!rivals.some((r) => r.noc === "BRA")) rivals.push({ noc: "BRA", podiums: sp.bra_podiums_modern });

    const x = d3.scaleBand().domain(rivals.map((d) => d.noc)).range([0, innerW]).padding(0.3);
    const y = d3.scaleLinear().domain([0, (d3.max(rivals, (d) => d.podiums) || 5) * 1.18]).nice().range([innerH, 0]);

    g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));

    g.selectAll("rect").data(rivals).join("rect")
      .attr("x", (d) => x(d.noc)).attr("y", (d) => y(d.podiums))
      .attr("width", x.bandwidth()).attr("height", (d) => innerH - y(d.podiums)).attr("rx", 5)
      .attr("fill", (d) => (d.noc === "BRA" ? "#00875a" : "#94a3b8"));

    g.selectAll(".lbl").data(rivals).join("text")
      .attr("x", (d) => x(d.noc) + x.bandwidth() / 2).attr("y", (d) => y(d.podiums) - 6)
      .attr("text-anchor", "middle").attr("font-size", 11.5).attr("font-weight", 700)
      .attr("fill", (d) => (d.noc === "BRA" ? "#006644" : "#334155")).text((d) => d.podiums);

    svg.append("text").attr("x", margin.left).attr("y", 18).attr("font-size", 12).attr("font-weight", 700).attr("fill", "#0f172a")
      .text(`${sp.sport_pt}: Brasil (#${sp.bra_rank_modern}) vs Potências Mundiais (1992–2020)`);
  }

  return svg.node();
}
