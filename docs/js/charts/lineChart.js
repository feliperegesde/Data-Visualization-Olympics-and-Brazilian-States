
import {
  getCountryColor,
  fmtInt,
  fmtDec,
  fmtPop,
  fmtGDP,
  showTooltip,
  moveTooltip,
  hideTooltip,
} from "../utils.js";

const METRIC_META = {
  total: { label: "Pódios Oficiais por Edição", invert: false, imfOnly: false, fmt: fmtInt },
  athlete_medals: { label: "Medalhas por Atleta (incl. Coletivos)", invert: false, imfOnly: false, fmt: fmtInt },
  cum_total: { label: "Pódios Acumulados", invert: false, imfOnly: false, fmt: fmtInt },
  rank_total: { label: "Posição no Ranking (menor = melhor)", invert: true, imfOnly: false, fmt: (v) => (v ? `#${v}` : "-") },
  medals_per_10m_pop: { label: "Pódios por 10M Habitantes (FMI)", invert: false, imfOnly: true, fmt: (v) => fmtDec(v, 2) },
  medals_per_100b_gdp: { label: "Pódios por US$ 100B de PIB (FMI)", invert: false, imfOnly: true, fmt: (v) => fmtDec(v, 2) },
};

export function isLineMetricImf(metric) {
  return Boolean(METRIC_META[metric]?.imfOnly);
}

export function renderLineChart(containerSelector, data, state, onSelectCountry) {
  const container = d3.select(containerSelector);
  container.selectAll("*").remove();

  const metric = state.lineMetric || "total";
  const meta = METRIC_META[metric] || METRIC_META.total;
  const activeNocs = state.lineCountries || ["BRA", "ARG", "MEX", "COL", "CHI"];
  const showWorldAvg = state.linePreset === "world_avg";
  const brushedSet = state.brushedIso3Set;

  const width = 1040;
  const height = 405;
  const margin = { top: 30, right: 126, bottom: 44, left: 62 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = container
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", `Gráfico de linhas: ${meta.label}`);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const minYear = meta.imfOnly ? 1980 : 1896;
  const maxYear = 2020;

  // Montar séries ativas
  const seriesList = [];
  activeNocs.forEach((noc) => {
    const c = data.timeline_countries[noc];
    if (!c) return;
    const pts = c.series
      .filter((d) => d.year >= minYear && d.year <= maxYear && d[metric] != null)
      .map((d) => ({ ...d, value: d[metric] }));
    if (pts.length > 0) {
      seriesList.push({
        id: noc,
        iso3: c.iso3,
        name: c.name_pt,
        color: getCountryColor(noc),
        isBrazil: noc === "BRA",
        isSelected: c.iso3 === state.selectedIso3,
        isDimmed: Boolean(brushedSet && !brushedSet.has(c.iso3) && noc !== "BRA"),
        isWorldAvg: false,
        points: pts,
      });
    }
  });

  if (showWorldAvg && (metric === "total" || metric === "athlete_medals")) {
    const key = metric === "total" ? "avg_podiums" : "avg_athlete_medals";
    const wPts = data.world_series
      .filter((d) => d.year >= minYear && d.year <= maxYear)
      .map((d) => ({ year: d.year, value: d[key] }));
    seriesList.push({
      id: "WORLD_AVG",
      iso3: null,
      name: "Média Mundial (países medalhistas)",
      color: "#64748b",
      isBrazil: false,
      isSelected: false,
      isDimmed: false,
      isWorldAvg: true,
      points: wPts,
    });
  }

  const allValues = seriesList.flatMap((s) => s.points.map((p) => p.value));
  const yMax = Math.max(d3.max(allValues) || 10, 5);

  const x = d3.scaleLinear().domain([minYear, maxYear]).range([0, innerW]);
  const y = meta.invert
    ? d3.scaleLinear().domain([1, Math.min(yMax + 4, 85)]).range([0, innerH])
    : d3.scaleLinear().domain([0, yMax * 1.12]).nice().range([innerH, 0]);

  // Grid horizontal
  g.append("g")
    .selectAll("line")
    .data(y.ticks(6))
    .join("line")
    .attr("class", "grid-line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d));

  // Marco 1920: Estreia oficial do Brasil em Antuérpia
  if (minYear < 1920) {
    g.append("line")
      .attr("x1", x(1920))
      .attr("x2", x(1920))
      .attr("y1", 0)
      .attr("y2", innerH)
      .attr("stroke", "#94a3b8")
      .attr("stroke-width", 1.1)
      .attr("stroke-dasharray", "3 4")
      .attr("opacity", 0.85);

    g.append("text")
      .attr("x", x(1920) + 5)
      .attr("y", 13)
      .attr("fill", "#475569")
      .attr("font-size", 10)
      .attr("font-weight", 700)
      .text("1920 - Estreia do Brasil");
  }

  // Faixa de destaque Pós-1990 (Barcelona 1992 em diante)
  if (minYear <= 1992) {
    g.append("rect")
      .attr("x", x(1992))
      .attr("y", 0)
      .attr("width", innerW - x(1992))
      .attr("height", innerH)
      .attr("fill", "#00875a")
      .attr("opacity", 0.045);

    g.append("line")
      .attr("x1", x(1992))
      .attr("x2", x(1992))
      .attr("y1", 0)
      .attr("y2", innerH)
      .attr("stroke", "#00875a")
      .attr("stroke-width", 1.2)
      .attr("stroke-dasharray", "4 4")
      .attr("opacity", 0.65);

    g.append("text")
      .attr("x", x(1992) + 6)
      .attr("y", 13)
      .attr("fill", "#006644")
      .attr("font-size", 10.5)
      .attr("font-weight", 700)
      .text("Barcelona 1992 - Salto Olímpico do Brasil");
  }

  // Eixos
  const xTickYears = meta.imfOnly
    ? [1980, 1984, 1988, 1992, 1996, 2000, 2004, 2008, 2012, 2016, 2020]
    : [1896, 1908, 1920, 1932, 1948, 1960, 1972, 1984, 1992, 2000, 2008, 2020];

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).tickValues(xTickYears).tickFormat(d3.format("d")));

  g.append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).ticks(6).tickFormat((d) => (meta.invert ? `#${d}` : d)));

  // Rótulo do eixo Y
  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerH / 2)
    .attr("y", -46)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .attr("font-weight", 600)
    .attr("fill", "#475569")
    .text(meta.label);

  // Gerador de linha
  const lineGen = d3
    .line()
    .x((d) => x(d.year))
    .y((d) => y(d.value))
    .curve(d3.curveLinear); //para evitar gerar algum tipo de curva suavizada entre algum ponto

  // Desenhar linhas (Brasil e selecionado por cima) e coletar rótulos finais para descolisão vertical
  const ordered = [...seriesList].sort((a, b) => {
    const score = (s) => (s.isBrazil ? 3 : s.isSelected ? 2 : s.isDimmed ? 0 : 1);
    return score(a) - score(b);
  });
  const endLabels = [];

  ordered.forEach((s) => {
    const strokeW = s.isBrazil ? 3.4 : s.isSelected ? 2.8 : s.isWorldAvg ? 2.1 : 1.9;
    const opacity = s.isDimmed ? 0.14 : s.isBrazil || s.isSelected ? 1 : s.isWorldAvg ? 0.85 : 0.72;

    g.append("path")
      .datum(s.points)
      .attr("fill", "none")
      .attr("stroke", s.color)
      .attr("stroke-width", strokeW)
      .attr("stroke-dasharray", s.isWorldAvg ? "6 4" : null)
      .attr("opacity", opacity)
      .attr("d", lineGen)
      .style("cursor", s.iso3 ? "pointer" : "default")
      .on("click", () => {
        if (s.iso3 && onSelectCountry) onSelectCountry(s.iso3);
      });

    // Pontos
    g.selectAll(`.pt-${s.id}`)
      .data(s.points)
      .join("circle")
      .attr("cx", (d) => x(d.year))
      .attr("cy", (d) => y(d.value))
      .attr("r", s.isBrazil ? 4 : 3)
      .attr("fill", s.isBrazil ? "#ffffff" : s.color)
      .attr("stroke", s.color)
      .attr("stroke-width", s.isBrazil ? 2.3 : 1.2)
      .attr("opacity", opacity)
      .style("cursor", s.iso3 ? "pointer" : "default")
      .on("click", () => {
        if (s.iso3 && onSelectCountry) onSelectCountry(s.iso3);
      });

    const last = s.points[s.points.length - 1];
    if (last && !s.isDimmed) {
      endLabels.push({
        x: x(last.year) + 8,
        y: y(last.value) + 4,
        rawY: y(last.value) + 4,
        isBrazil: s.isBrazil,
        color: s.color,
        text: `${s.isWorldAvg ? "Média Mundial" : s.name} (${meta.fmt(last.value)})`,
      });
    }
  });

  // Relaxamento vertical anti-sobreposição para os rótulos à direita
  const minGap = 18;
  endLabels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < minGap) {
      endLabels[i].y = endLabels[i - 1].y + minGap;
    }
  }
  for (let i = endLabels.length - 1; i >= 0; i--) {
    if (endLabels[i].y > innerH + 2) {
      endLabels[i].y = innerH + 2;
    }
    if (i > 0 && endLabels[i].y - endLabels[i - 1].y < minGap) {
      endLabels[i - 1].y = endLabels[i].y - minGap;
    }
  }
  endLabels.forEach((lbl) => {
    if (Math.abs(lbl.y - lbl.rawY) > 3) {
      g.append("line")
        .attr("x1", lbl.x - 6)
        .attr("x2", lbl.x - 1)
        .attr("y1", lbl.rawY - 3)
        .attr("y2", lbl.y - 3)
        .attr("stroke", lbl.color)
        .attr("stroke-width", 0.9)
        .attr("opacity", 0.6);
    }
    g.append("text")
      .attr("x", lbl.x)
      .attr("y", lbl.y)
      .attr("font-size", lbl.isBrazil ? 11.2 : 10.2)
      .attr("font-weight", lbl.isBrazil ? 800 : 600)
      .attr("fill", lbl.color)
      .text(lbl.text);
  });

  // Crosshair interativo sincronizado por edição
  const hoverLine = g
    .append("line")
    .attr("y1", 0)
    .attr("y2", innerH)
    .attr("stroke", "#0f172a")
    .attr("stroke-width", 1.2)
    .attr("stroke-dasharray", "3 3")
    .style("opacity", 0);

  const availableYears = Array.from(
    new Set(seriesList.flatMap((s) => s.points.map((p) => p.year)))
  ).sort((a, b) => a - b);

  g.append("rect")
    .attr("width", innerW)
    .attr("height", innerH)
    .attr("fill", "transparent")
    .on("mousemove", (event) => {
      const [mx] = d3.pointer(event);
      const yrHover = x.invert(mx);
      if (!availableYears.length) return;
      const closestYear = availableYears.reduce((prev, curr) =>
        Math.abs(curr - yrHover) < Math.abs(prev - yrHover) ? curr : prev
      );

      hoverLine.attr("x1", x(closestYear)).attr("x2", x(closestYear)).style("opacity", 0.6);

      const rows = [];
      let cityLabel = "";
      ordered
        .slice()
        .reverse()
        .forEach((s) => {
          if (s.isDimmed) return;
          const pt = s.points.find((p) => p.year === closestYear);
          if (pt) {
            if (!cityLabel && pt.city) cityLabel = ` (${pt.city})`;
            let extra = "";
            if (meta.imfOnly && pt.imf_pop_m) {
              extra = ` · Pop ${fmtPop(pt.imf_pop_m)}`;
            } else if (!s.isWorldAvg && pt.delegation) {
              extra = ` · ${pt.delegation} atl.`;
            }
            rows.push(
              `<div class="tt-row"><span class="tt-key" style="color:${s.isBrazil ? "#6ee7b7" : "#cbd5e1"}">● ${s.isWorldAvg ? "Média Mundial" : s.name}</span><span class="tt-val">${meta.fmt(pt.value)}${extra}</span></div>`
            );
          }
        });

      const braPt = data.timeline_countries.BRA?.series.find((p) => p.year === closestYear);
      let imfFoot = "";
      if (braPt && braPt.imf_pop_m) {
        imfFoot = `<div style="margin-top:5px;padding-top:4px;border-top:1px solid rgba(255,255,255,0.14);font-size:0.73rem;color:#94a3b8;">FMI Brasil (${closestYear}): Pop ${fmtPop(braPt.imf_pop_m)} - PIB ${fmtGDP(braPt.imf_gdp_b)}</div>`;
      }

      showTooltip(
        event,
        `<div class="tt-title">Jogos de ${closestYear}${cityLabel}</div>${rows.join("")}${imfFoot}`
      );
    })
    .on("mouseleave", () => {
      hoverLine.style("opacity", 0);
      hideTooltip();
    });

  // Nota contextual no topo direito
  if (meta.imfOnly) {
    g.append("text")
      .attr("x", innerW)
      .attr("y", -10)
      .attr("text-anchor", "end")
      .attr("font-size", 10.5)
      .attr("fill", "#64748b")
      .text("Série demográfica/econômica do FMI (WEO) disponível de 1980 em diante");
  } else if (brushedSet) {
    g.append("text")
      .attr("x", innerW)
      .attr("y", -10)
      .attr("text-anchor", "end")
      .attr("font-size", 10.5)
      .attr("font-weight", 700)
      .attr("fill", "#006644")
      .text(`Sincronizado com Coordenadas Paralelas (${brushedSet.size} países no filtro)`);
  }

  // Atualizar descoberta dinâmica da Seção 1
  updateLineInsight(data, state, meta, seriesList);
}

function updateLineInsight(data, state, meta, seriesList) {
  const el = document.getElementById("insight-line");
  if (!el) return;
  const metric = state.lineMetric || "total";
  const preset = state.linePreset || "latam";
  const braSeries = data.timeline_countries.BRA?.series || [];
  const bra2020 = braSeries.find((p) => p.year === 2020);
  const wld2020 = data.world_series.find((p) => p.year === 2020);

  if (metric === "medals_per_10m_pop" && bra2020) {
    el.innerHTML = `<span><strong>Eficiência Demográfica (FMI):</strong> Em Tóquio 2020, o Brasil alcançou <strong>${fmtDec(bra2020.medals_per_10m_pop, 2)} pódios por 10M hab</strong> (população de ${fmtPop(bra2020.imf_pop_m)}) - superando México (${fmtDec(data.timeline_countries.MEX?.series.find((p) => p.year === 2020)?.medals_per_10m_pop, 2)}) e China (${fmtDec(data.timeline_countries.CHN?.series.find((p) => p.year === 2020)?.medals_per_10m_pop, 2)}). Países sem série WEO no FMI (como Cuba) aparecem sinalizados nos filtros.</span>`;
    return;
  }
  if (metric === "medals_per_100b_gdp" && bra2020) {
    el.innerHTML = `<span><strong>Eficiência Econômica (FMI):</strong> Em 2020, o Brasil gerou <strong>${fmtDec(bra2020.medals_per_100b_gdp, 2)} pódios por US$ 100 bilhões de PIB</strong> (PIB FMI de ${fmtGDP(bra2020.imf_gdp_b)}), superando potências econômicas como EUA (${fmtDec(data.timeline_countries.USA?.series.find((p) => p.year === 2020)?.medals_per_100b_gdp, 2)}) e China (${fmtDec(data.timeline_countries.CHN?.series.find((p) => p.year === 2020)?.medals_per_100b_gdp, 2)}).</span>`;
    return;
  }
  if (metric === "rank_total" && bra2020) {
    el.innerHTML = `<span><strong>Escalada no Ranking Mundial:</strong> Após oscilar fora do Top 25 até os anos 1980, o Brasil se firmou entre as 15 maiores delegações medalhistas do mundo nas últimas quatro edições, alcançando a posição <strong>#${bra2020.rank_total} em total de medalhas</strong> (#${bra2020.rank_gold} em ouros) em Tóquio 2020.</span>`;
    return;
  }
  if (metric === "athlete_medals" && bra2020 && wld2020) {
    el.innerHTML = `<span><strong>Peso das Modalidades Coletivas:</strong> Contabilizando cada atleta premiado (e não apenas 1 pódio por equipe), o Brasil salta para <strong>${bra2020.athlete_medals} atletas-medalha em 2020</strong> (com pico de 85 em Pequim 2008), bem acima da média mundial de <strong>${fmtDec(wld2020.avg_athlete_medals, 1)}</strong>.</span>`;
    return;
  }
  if (preset === "world_avg" && bra2020 && wld2020) {
    el.innerHTML = `<span><strong>Brasil vs Média Mundial:</strong> Estreando em Antuérpia 1920, o Brasil ficou abaixo da média mundial durante quase todo o século XX, mas ultrapassou esse patamar definitivamente após 1992 e chegou a <strong>${bra2020.total} pódios em 2020</strong> contra média mundial de <strong>${fmtDec(wld2020.avg_podiums, 1)}</strong>.</span>`;
    return;
  }
  if (preset === "emerging") {
    el.innerHTML = `<span><strong>Brasil entre BRICS & Emergentes:</strong> Embora a China lidere em volume absoluto (634 pódios históricos), o Brasil se destaca como segunda força emergente do grupo de controle (150 pódios, sendo 114 pós-1992), muito à frente de Índia (35) e África do Sul (91).</span>`;
    return;
  }
  if (preset === "powers") {
    el.innerHTML = `<span><strong>Brasil vs Potências Tradicionais:</strong> O gráfico mostra a distância histórica acumulada pelas potências desde 1896, mas revela que a inclinação de crescimento brasileira pós-1992 aproximou o país do segundo escalão global em volume de pódios por edição.</span>`;
    return;
  }
  el.innerHTML = `<span><strong>Destaque dos Dados (${meta.label}):</strong> Estreando em <strong>Antuérpia 1920</strong>, o Brasil rompe a curva linear da América Latina a partir de <strong>Barcelona 1992</strong> e soma <strong>114 pódios entre 1992 e 2020</strong> - mais que o triplo de Argentina (31) e México (33) no mesmo período, com recorde de 21 pódios em Tóquio 2020.</span>`;
}
