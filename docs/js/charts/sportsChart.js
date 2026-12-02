/**
 * sportsChart.js
 * Visualização de Protagonismo por Modalidade + Painel Detalhado:
 *   - Modo Geral (ALL): Evolução de Esportes Coletivos vs Individuais por década
 *   - Modalidade selecionada: alternância entre Rivais Mundiais (1992–2020, clicáveis!)
 *     e Evolução do Brasil por Edição (Ouro / Prata / Bronze ao longo do tempo).
 */

import { fmtInt, fmtDec, showTooltip, moveTooltip, hideTooltip } from "../utils.js";

export function renderSportsChart(containerSelector, data, state, onSelectSport) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const smetric = state.sportsMetric || "podiums";
  const selectedSport = state.selectedSport || "ALL";

  const items = [...data.sports_summary];
  if (smetric === "athletes") {
    items.sort((a, b) => b.bra_athlete_medals - a.bra_athlete_medals);
  } else if (smetric === "share") {
    items.sort((a, b) => b.bra_share_modern_pct - a.bra_share_modern_pct);
  } else {
    items.sort((a, b) => b.bra_podiums - a.bra_podiums);
  }

  const width = 620;
  const rowH = 31;
  const margin = { top: 18, right: 86, bottom: 30, left: 132 };
  const height = items.length * rowH + margin.top + margin.bottom;
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const getVal = (d) =>
    smetric === "athletes"
      ? d.bra_athlete_medals
      : smetric === "share"
      ? d.bra_share_modern_pct
      : d.bra_podiums;

  const x = d3
    .scaleLinear()
    .domain([0, (d3.max(items, getVal) || 10) * 1.12])
    .nice()
    .range([0, innerW]);

  const y = d3
    .scaleBand()
    .domain(items.map((d) => d.sport))
    .range([0, innerH])
    .padding(0.24);

  // Grid vertical
  g.append("g")
    .selectAll("line")
    .data(x.ticks(5))
    .join("line")
    .attr("class", "grid-line")
    .attr("x1", (d) => x(d))
    .attr("x2", (d) => x(d))
    .attr("y1", 0)
    .attr("y2", innerH);

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat((d) => (smetric === "share" ? `${d}%` : d)));

  // Barras por modalidade
  const rowGroups = g
    .selectAll(".sport-row")
    .data(items)
    .join("g")
    .attr("class", "sport-row")
    .style("cursor", "pointer")
    .on("click", (_, d) => {
      onSelectSport(selectedSport === d.sport ? "ALL" : d.sport);
    })
    .on("mouseenter", (event, d) => {
      showTooltip(
        event,
        `<div class="tt-title">${d.sport_pt} ${d.is_team ? "(Coletivo)" : "(Individual)"}</div>
         <div class="tt-row"><span class="tt-key">Pódios Oficiais (Total)</span><span class="tt-val">${d.bra_podiums} (${d.bra_gold}O · ${d.bra_silver}P · ${d.bra_bronze}B)</span></div>
         <div class="tt-row"><span class="tt-key">Atletas-Medalha</span><span class="tt-val">${d.bra_athlete_medals}</span></div>
         <div class="tt-row"><span class="tt-key">Ranking Mundial (1992–2020)</span><span class="tt-val">#${d.bra_rank_modern || "-"}</span></div>
         <div class="tt-row"><span class="tt-key">% dos Pódios Mundiais (92–20)</span><span class="tt-val">${fmtDec(d.bra_share_modern_pct, 1)}%</span></div>
         <div style="margin-top:4px;font-size:0.72rem;color:#6ee7b7;">Clique para filtrar toda a página por ${d.sport_pt}</div>`
      );
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", hideTooltip);

  // Highlight de fundo da barra selecionada
  rowGroups
    .append("rect")
    .attr("x", -margin.left + 4)
    .attr("y", (d) => y(d.sport) - 3)
    .attr("width", width - 8)
    .attr("height", y.bandwidth() + 6)
    .attr("rx", 6)
    .attr("fill", (d) => (d.sport === selectedSport ? "#e6f6ef" : "transparent"));

  // Rótulo da modalidade
  rowGroups
    .append("text")
    .attr("x", -10)
    .attr("y", (d) => y(d.sport) + y.bandwidth() / 2 + 4)
    .attr("text-anchor", "end")
    .attr("font-size", 11.2)
    .attr("font-weight", (d) => (d.sport === selectedSport ? 800 : 500))
    .attr("fill", (d) => (d.sport === selectedSport ? "#006644" : "#1e293b"))
    .text((d) => d.sport_pt);

  if (smetric === "podiums") {
    // Barras empilhadas Ouro / Prata / Bronze
    rowGroups.each(function (d) {
      const grp = d3.select(this);
      const isDim = selectedSport !== "ALL" && d.sport !== selectedSport;
      const op = isDim ? 0.28 : 0.96;

      const segs = [
        { x0: 0, x1: d.bra_gold, color: "#f59e0b" },
        { x0: d.bra_gold, x1: d.bra_gold + d.bra_silver, color: "#94a3b8" },
        { x0: d.bra_gold + d.bra_silver, x1: d.bra_podiums, color: "#b45309" },
      ];

      segs.forEach((s) => {
        if (s.x1 > s.x0) {
          grp
            .append("rect")
            .attr("x", x(s.x0))
            .attr("y", y(d.sport))
            .attr("width", Math.max(2, x(s.x1) - x(s.x0)))
            .attr("height", y.bandwidth())
            .attr("rx", 2)
            .attr("fill", s.color)
            .attr("opacity", op);
        }
      });
    });
  } else {
    rowGroups
      .append("rect")
      .attr("x", 0)
      .attr("y", (d) => y(d.sport))
      .attr("width", (d) => Math.max(2, x(getVal(d))))
      .attr("height", y.bandwidth())
      .attr("rx", 4)
      .attr("fill", (d) => (d.is_team ? "#00875a" : "#1d4ed8"))
      .attr("opacity", (d) => (selectedSport !== "ALL" && d.sport !== selectedSport ? 0.28 : 0.92));
  }

  // Valor e badge de ranking mundial (#1 em destaque)
  rowGroups
    .append("text")
    .attr("x", (d) => x(getVal(d)) + 6)
    .attr("y", (d) => y(d.sport) + y.bandwidth() / 2 + 4)
    .attr("font-size", 10.8)
    .attr("font-weight", 700)
    .attr("fill", (d) => (d.bra_rank_modern === 1 ? "#006644" : "#334155"))
    .text((d) => {
      const valStr = smetric === "share" ? `${fmtDec(d.bra_share_modern_pct, 1)}%` : fmtInt(getVal(d));
      const rankTag = d.bra_rank_modern && d.bra_rank_modern <= 3 ? ` (#${d.bra_rank_modern})` : "";
      return `${valStr}${rankTag}`;
    });

  // Legenda compacta
  const leg = svg.append("g").attr("transform", `translate(${margin.left}, 6)`);
  if (smetric === "podiums") {
    [
      { lbl: "Ouro", c: "#f59e0b", x: 0 },
      { lbl: "Prata", c: "#94a3b8", x: 56 },
      { lbl: "Bronze", c: "#b45309", x: 114 },
    ].forEach((it) => {
      leg.append("rect").attr("x", it.x).attr("y", -4).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", it.c);
      leg.append("text").attr("x", it.x + 14).attr("y", 5).attr("font-size", 10).attr("fill", "#475569").text(it.lbl);
    });
  } else {
    [
      { lbl: "Modalidade Coletiva", c: "#00875a", x: 0 },
      { lbl: "Modalidade Individual", c: "#1d4ed8", x: 130 },
    ].forEach((it) => {
      leg.append("rect").attr("x", it.x).attr("y", -4).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", it.c);
      leg.append("text").attr("x", it.x + 14).attr("y", 5).attr("font-size", 10).attr("fill", "#475569").text(it.lbl);
    });
  }
}

export function renderSportDetailChart(containerSelector, data, state, onSelectCountry) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const titleEl = document.getElementById("sport-detail-title");
  const subEl = document.getElementById("sport-detail-subtitle");
  const insightEl = document.getElementById("insight-sport");
  const modeGroup = document.getElementById("sport-detail-mode-group");

  const width = 480;
  const height = 290;
  const margin = { top: 26, right: 24, bottom: 38, left: 46 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container.append("svg").attr("viewBox", `0 0 ${width} ${height}`);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const selectedSport = state.selectedSport || "ALL";
  const detailView = state.sportDetailView || "rivals";

  if (modeGroup) {
    modeGroup.style.display = selectedSport === "ALL" ? "none" : "inline-flex";
  }

  if (selectedSport === "ALL") {
    titleEl.textContent = "Coletivos vs Individuais: Pódios do Brasil por Década";
    subEl.textContent = "Como o Brasil expandiu sua base competitiva desde os anos 1990";
    insightEl.innerHTML =
      "<span><strong>Protagonismo Global:</strong> Desde 1992, o Brasil lidera o ranking mundial em <strong>Vôlei de Praia (#1 - 31% dos pódios)</strong>, <strong>Vôlei (#1 - 21%)</strong> e <strong>Futebol (#1 - 16%)</strong>, enquanto Judô (24) e Vela (19, sendo 8 ouros) sustentam a regularidade individual.</span>";

    const rows = data.team_vs_individual;
    const x = d3
      .scaleBand()
      .domain(rows.map((d) => `${d.decade}s`))
      .range([0, innerW])
      .padding(0.28);

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(rows, (d) => d.coletivo + d.individual) * 1.15])
      .nice()
      .range([innerH, 0]);

    g.append("g")
      .selectAll("line")
      .data(y.ticks(5))
      .join("line")
      .attr("class", "grid-line")
      .attr("x1", 0)
      .attr("x2", innerW)
      .attr("y1", (d) => y(d))
      .attr("y2", (d) => y(d));

    g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));

    // Individual (base)
    g.selectAll(".bar-ind")
      .data(rows)
      .join("rect")
      .attr("x", (d) => x(`${d.decade}s`))
      .attr("y", (d) => y(d.individual))
      .attr("width", x.bandwidth())
      .attr("height", (d) => innerH - y(d.individual))
      .attr("fill", "#2563eb")
      .attr("rx", 2)
      .on("mouseenter", (event, d) => {
        showTooltip(
          event,
          `<div class="tt-title">Década de ${d.decade}</div>
           <div class="tt-row"><span class="tt-key">Pódios Individuais</span><span class="tt-val">${d.individual}</span></div>
           <div class="tt-row"><span class="tt-key">Pódios Coletivos</span><span class="tt-val">${d.coletivo}</span></div>
           <div class="tt-row"><span class="tt-key">Total</span><span class="tt-val">${d.individual + d.coletivo}</span></div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseleave", hideTooltip);

    // Coletivo (topo)
    g.selectAll(".bar-col")
      .data(rows)
      .join("rect")
      .attr("x", (d) => x(`${d.decade}s`))
      .attr("y", (d) => y(d.individual + d.coletivo))
      .attr("width", x.bandwidth())
      .attr("height", (d) => y(d.individual) - y(d.individual + d.coletivo))
      .attr("fill", "#00875a")
      .attr("rx", 2)
      .on("mouseenter", (event, d) => {
        showTooltip(
          event,
          `<div class="tt-title">Década de ${d.decade}</div>
           <div class="tt-row"><span class="tt-key">Pódios Coletivos</span><span class="tt-val">${d.coletivo}</span></div>
           <div class="tt-row"><span class="tt-key">Pódios Individuais</span><span class="tt-val">${d.individual}</span></div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseleave", hideTooltip);

    // Legenda
    const leg = g.append("g").attr("transform", "translate(0, -16)");
    leg.append("rect").attr("x", 0).attr("y", 0).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", "#00875a");
    leg.append("text").attr("x", 14).attr("y", 9).attr("font-size", 10.5).attr("fill", "#334155").text("Esportes Coletivos");
    leg.append("rect").attr("x", 132).attr("y", 0).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", "#2563eb");
    leg.append("text").attr("x", 146).attr("y", 9).attr("font-size", 10.5).attr("fill", "#334155").text("Esportes Individuais");
    return;
  }

  const sp = data.sports_summary.find((s) => s.sport === selectedSport);
  if (!sp) return;

  insightEl.innerHTML = `<span><strong>${sp.sport_pt}:</strong> O Brasil soma <strong>${sp.bra_podiums} pódios históricos</strong> (${sp.bra_gold} ouros, ${sp.bra_silver} pratas, ${sp.bra_bronze} bronzes) e <strong>${sp.bra_athlete_medals} atletas-medalha</strong>. Na era pós-1990, ocupa a posição <strong>#${sp.bra_rank_modern || "-"}</strong> no mundo (${fmtDec(sp.bra_share_modern_pct, 1)}% dos pódios).</span>`;

  if (detailView === "timeline") {
    titleEl.textContent = `${sp.sport_pt}: Evolução de Pódios do Brasil por Edição`;
    subEl.textContent = `${sp.timeline.length} edições com medalha - Ouro, Prata e Bronze ao longo do tempo`;

    const tl = sp.timeline || [];
    const x = d3.scaleBand().domain(tl.map((d) => String(d.year))).range([0, innerW]).padding(0.28);
    const yMax = Math.max(d3.max(tl, (d) => d.total) || 3, 3);
    const y = d3.scaleLinear().domain([0, yMax + 0.6]).nice().range([innerH, 0]);

    g.append("g")
      .selectAll("line")
      .data(y.ticks(Math.min(5, yMax + 1)))
      .join("line")
      .attr("class", "grid-line")
      .attr("x1", 0)
      .attr("x2", innerW)
      .attr("y1", (d) => y(d))
      .attr("y2", (d) => y(d));

    g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
    g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(Math.min(5, yMax + 1)).tickFormat(d3.format("d")));

    tl.forEach((d) => {
      const segs = [
        { y0: 0, y1: d.bronze, c: "#b45309" },
        { y0: d.bronze, y1: d.bronze + d.silver, c: "#94a3b8" },
        { y0: d.bronze + d.silver, y1: d.total, c: "#f59e0b" },
      ];
      segs.forEach((s) => {
        if (s.y1 > s.y0) {
          g.append("rect")
            .attr("x", x(String(d.year)))
            .attr("y", y(s.y1))
            .attr("width", x.bandwidth())
            .attr("height", Math.max(2, y(s.y0) - y(s.y1)))
            .attr("rx", 2)
            .attr("fill", s.c)
            .on("mouseenter", (event) => {
              showTooltip(
                event,
                `<div class="tt-title">${sp.sport_pt} - Jogos de ${d.year}</div>
                 <div class="tt-row"><span class="tt-key">Ouro / Prata / Bronze</span><span class="tt-val">${d.gold}O · ${d.silver}P · ${d.bronze}B</span></div>
                 <div class="tt-row"><span class="tt-key">Total de Pódios</span><span class="tt-val">${d.total}</span></div>`
              );
            })
            .on("mousemove", moveTooltip)
            .on("mouseleave", hideTooltip);
        }
      });

      g.append("text")
        .attr("x", x(String(d.year)) + x.bandwidth() / 2)
        .attr("y", y(d.total) - 5)
        .attr("text-anchor", "middle")
        .attr("font-size", 10.5)
        .attr("font-weight", 700)
        .attr("fill", "#1e293b")
        .text(d.total);
    });

    const leg = g.append("g").attr("transform", "translate(0, -16)");
    [
      { lbl: "Ouro", c: "#f59e0b", x: 0 },
      { lbl: "Prata", c: "#94a3b8", x: 56 },
      { lbl: "Bronze", c: "#b45309", x: 114 },
    ].forEach((it) => {
      leg.append("rect").attr("x", it.x).attr("y", 0).attr("width", 10).attr("height", 10).attr("rx", 2).attr("fill", it.c);
      leg.append("text").attr("x", it.x + 14).attr("y", 9).attr("font-size", 10).attr("fill", "#475569").text(it.lbl);
    });
    return;
  }

  // Modo padrão: Top 6 Potências Mundiais (1992-2020) na modalidade selecionada
  titleEl.textContent = `${sp.sport_pt}: Brasil vs Potências Mundiais (1992–2020)`;
  subEl.textContent = `Ranking moderno do Brasil: #${sp.bra_rank_modern || "-"} - Clique em um país para focar`;

  const rivals = [...sp.top_rivals_modern];
  if (!rivals.some((r) => r.noc === "BRA")) {
    rivals.push({ noc: "BRA", podiums: sp.bra_podiums_modern });
  }

  const x = d3.scaleBand().domain(rivals.map((d) => d.noc)).range([0, innerW]).padding(0.3);
  const y = d3.scaleLinear().domain([0, (d3.max(rivals, (d) => d.podiums) || 5) * 1.18]).nice().range([innerH, 0]);

  g.append("g")
    .selectAll("line")
    .data(y.ticks(5))
    .join("line")
    .attr("class", "grid-line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d));

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));

  const nocToIso3 = (noc) => {
    const found = data.map_countries.find((c) => c.noc === noc || c.iso3 === noc);
    return found ? found.iso3 : null;
  };

  g.selectAll(".rival-bar")
    .data(rivals)
    .join("rect")
    .attr("x", (d) => x(d.noc))
    .attr("y", (d) => y(d.podiums))
    .attr("width", x.bandwidth())
    .attr("height", (d) => innerH - y(d.podiums))
    .attr("rx", 5)
    .attr("fill", (d) => {
      const iso = nocToIso3(d.noc);
      if (d.noc === "BRA") return "#00875a";
      if (iso && iso === state.selectedIso3) return "#d97706";
      return "#94a3b8";
    })
    .style("cursor", "pointer")
    .on("click", (_, d) => {
      const iso = nocToIso3(d.noc);
      if (iso && onSelectCountry) onSelectCountry(iso);
    })
    .on("mouseenter", (event, d) => {
      showTooltip(
        event,
        `<div class="tt-title">${d.noc} em ${sp.sport_pt}</div>
         <div class="tt-row"><span class="tt-key">Pódios (1992–2020)</span><span class="tt-val">${d.podiums}</span></div>
         <div style="margin-top:4px;font-size:0.72rem;color:#fde68a;">Clique para destacar ${d.noc} nos demais gráficos</div>`
      );
    })
    .on("mousemove", moveTooltip)
    .on("mouseleave", hideTooltip);

  g.selectAll(".rival-lbl")
    .data(rivals)
    .join("text")
    .attr("x", (d) => x(d.noc) + x.bandwidth() / 2)
    .attr("y", (d) => y(d.podiums) - 6)
    .attr("text-anchor", "middle")
    .attr("font-size", 11.5)
    .attr("font-weight", (d) => (d.noc === "BRA" ? 800 : 600))
    .attr("fill", (d) => (d.noc === "BRA" ? "#006644" : "#334155"))
    .text((d) => d.podiums);
}
