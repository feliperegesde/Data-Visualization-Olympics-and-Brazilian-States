/**
 * app.js
 * Orquestrador principal das visualizações, scrollytelling reativo (IntersectionObserver),
 * contadores animados, dock flutuante de filtros ativos e estado global coordenado.
 */

import {
  getCountryColor,
  fmtInt,
  fmtDec,
  fmtPop,
  fmtGDP,
  fmtUSD,
} from "./utils.js";
import { renderLineChart, isLineMetricImf } from "./charts/lineChart.js";
import { renderSportsChart, renderSportDetailChart } from "./charts/sportsChart.js";
import { renderScatterChart, renderBioTrendChart } from "./charts/scatterChart.js";
import { renderMapChart, renderCountryComparePanel } from "./charts/mapChart.js";
import {
  renderParallelChart,
  renderRadarChart,
} from "./charts/parallelChart.js";

const PRESETS = {
  latam: ["BRA", "ARG", "MEX", "COL", "CUB", "CHI"],
  world_avg: ["BRA"],
  emerging: ["BRA", "CHN", "IND", "RSA", "TUR"],
  powers: ["BRA", "USA", "GBR", "FRA", "JPN", "AUS", "CHN"],
};

const state = {
  selectedIso3: "BRA",
  selectedSport: "ALL",
  selectedSex: "ALL",
  lineMetric: "total",
  linePreset: "latam",
  lineCountries: [...PRESETS.latam],
  sportsMetric: "podiums",
  sportDetailView: "rivals",
  mapMetric: "total",
  scatterMode: "medalists",
  trendMetric: "avg_height",
  brushedIso3Set: null,
  scatterBrushedPoints: null,
};

let dashboardData = null;
let worldTopo = null;
let activeSceneByGroup = { line: "line-latam", sport: "sport-all", map: "map-total", bio: "bio-all" };

function animateNumber(el, target, formatter, duration = 900) {
  if (!el || target == null) return;
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatter(target * eased);
    if (t < 1) requestAnimationFrame(tick);
    else el.textContent = formatter(target);
  };
  requestAnimationFrame(tick);
}

function populateKPIs(data) {
  const k = data.kpis;
  const braMap = data.map_countries.find((c) => c.iso3 === "BRA");

  animateNumber(document.getElementById("kpi-podiums"), k.bra_total_podiums, (v) => fmtInt(v));
  document.getElementById("kpi-podiums-detail").textContent =
    `${k.bra_total_gold} Ouros · ${k.bra_total_silver} Pratas · ${k.bra_total_bronze} Bronzes (${fmtInt(k.bra_total_athlete_medals)} atletas-medalha)`;

  if (braMap) {
    const pctModern = (braMap.total_modern / Math.max(braMap.total, 1)) * 100;
    animateNumber(document.getElementById("kpi-modern-share"), pctModern, (v) => `${fmtDec(v, 0)}%`);
    document.getElementById("kpi-modern-detail").textContent =
      `${braMap.total_modern} de ${braMap.total} pódios entre 1992 e 2020`;

    animateNumber(document.getElementById("kpi-imf-eff"), braMap.medals_per_10m_pop, (v) => fmtDec(v, 2));
    document.getElementById("kpi-imf-detail").textContent =
      `Pódios/10M hab (Pop FMI ${fmtPop(braMap.imf_pop_m)} · acima da China 4,06 e México 2,57)`;
  }

  animateNumber(
    document.getElementById("kpi-records"),
    Math.round(k.dataset_records / 1000),
    (v) => `${Math.round(v)}k+`
  );
  document.getElementById("kpi-records-detail").textContent =
    `${fmtInt(k.dataset_records)} registros · ${k.imf_countries_integrated} países integrados ao FMI`;
}

function populateGlobalSportSelect(data) {
  const sel = document.getElementById("global-sport");
  data.meta.focus_sports.forEach((sp) => {
    const opt = document.createElement("option");
    opt.value = sp;
    opt.textContent = data.meta.sport_pt[sp] || sp;
    sel.appendChild(opt);
  });
}

function renderCountryChips() {
  const box = document.getElementById("line-country-chips");
  box.innerHTML = "";
  const allNocs = Object.keys(dashboardData.timeline_countries);
  const imfActive = isLineMetricImf(state.lineMetric);

  allNocs.forEach((noc) => {
    const c = dashboardData.timeline_countries[noc];
    const hasImf = c.series.some((p) => p[state.lineMetric] != null && p.year >= 1980);
    const missingImf = imfActive && !hasImf;
    const isActive = state.lineCountries.includes(noc);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip ${isActive && !missingImf ? (noc === "BRA" ? "active-brazil" : "active") : ""} ${missingImf ? "no-imf" : ""}`;
    btn.title = missingImf
      ? `${c.name_pt} não possui série disponível na base WEO do FMI`
      : `Mostrar/ocultar ${c.name_pt}`;
    btn.innerHTML = `<span class="dot" style="background:${getCountryColor(noc)}"></span>${c.name_pt}${missingImf ? " (s/ FMI)" : ""}`;
    btn.onclick = () => {
      if (noc === "BRA") {
        handleSelectCountry("BRA");
        return;
      }
      if (state.lineCountries.includes(noc)) {
        state.lineCountries = state.lineCountries.filter((x) => x !== noc);
      } else {
        state.lineCountries = [...state.lineCountries, noc];
      }
      state.linePreset = "custom";
      document.querySelectorAll("#line-preset-group button").forEach((b) => b.classList.remove("active"));
      renderCountryChips();
      renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
    };
    box.appendChild(btn);
  });
}

function updateCountryBadge() {
  const badge = document.getElementById("global-country-badge");
  const found = dashboardData.map_countries.find((c) => c.iso3 === state.selectedIso3);
  badge.textContent = found ? `${found.name} (${found.iso3})` : state.selectedIso3;
}

function renderFloatingFilterDock() {
  const dock = document.getElementById("floating-filter-dock");
  if (!dock || !dashboardData) return;

  const pills = [];
  if (state.selectedIso3 !== "BRA") {
    const found = dashboardData.map_countries.find((c) => c.iso3 === state.selectedIso3);
    pills.push({
      key: "country",
      label: `País: ${found ? found.name : state.selectedIso3}`,
    });
  }
  if (state.selectedSport !== "ALL") {
    pills.push({
      key: "sport",
      label: `Modalidade: ${dashboardData.meta.sport_pt[state.selectedSport] || state.selectedSport}`,
    });
  }
  if (state.selectedSex !== "ALL") {
    pills.push({
      key: "sex",
      label: `Sexo: ${state.selectedSex === "Male" ? "Masculino" : "Feminino"}`,
    });
  }
  if (state.brushedIso3Set) {
    pills.push({
      key: "pc",
      label: `Paralelas: ${state.brushedIso3Set.size} países`,
    });
  }
  if (state.scatterBrushedPoints && state.scatterBrushedPoints.length >= 2) {
    pills.push({
      key: "scatter",
      label: `Brush Biométrico: ${state.scatterBrushedPoints.length} atl.`,
    });
  }

  if (pills.length === 0) {
    dock.classList.remove("visible");
    dock.innerHTML = "";
    return;
  }

  dock.innerHTML = `
    <span class="dock-label">Filtros ativos</span>
    ${pills
      .map(
        (p) =>
          `<span class="dock-pill">${p.label}<button type="button" data-clear-key="${p.key}" aria-label="Remover ${p.label}">×</button></span>`
      )
      .join("")}
    <button type="button" class="dock-clear" id="dock-clear-all">Limpar tudo</button>
  `;
  dock.classList.add("visible");

  dock.querySelectorAll("button[data-clear-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.clearKey;
      if (key === "country") handleSelectCountry("BRA");
      else if (key === "sport") handleSelectSport("ALL");
      else if (key === "sex") {
        state.selectedSex = "ALL";
        document.getElementById("global-sex").value = "ALL";
        state.scatterBrushedPoints = null;
        renderScatterChart("#chart-scatter", dashboardData, state, handleScatterBrush);
        renderBioTrendChart("#chart-bio-trend", dashboardData, state);
        renderRadarChart("#chart-radar", dashboardData, state);
        renderFloatingFilterDock();
      } else if (key === "pc") {
        const clearPc = document.getElementById("btn-clear-pc-brush");
        if (clearPc) clearPc.click();
        else handleParallelBrush(null);
      } else if (key === "scatter") {
        const clearSc = document.getElementById("btn-clear-scatter-brush");
        if (clearSc) clearSc.click();
        else handleScatterBrush(null);
      }
    });
  });

  const clearAll = document.getElementById("dock-clear-all");
  if (clearAll) {
    clearAll.addEventListener("click", () => {
      document.getElementById("btn-reset-all").click();
    });
  }
}

function handleSelectCountry(iso3) {
  if (!iso3) return;
  state.selectedIso3 = iso3;

  const matchNoc = Object.keys(dashboardData.timeline_countries).find(
    (noc) => dashboardData.timeline_countries[noc].iso3 === iso3
  );
  if (matchNoc && !state.lineCountries.includes(matchNoc)) {
    state.lineCountries = [...state.lineCountries, matchNoc];
    renderCountryChips();
  }

  updateCountryBadge();
  renderFloatingFilterDock();
  renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
  renderSportDetailChart("#chart-sport-detail", dashboardData, state, handleSelectCountry);
  renderMapChart("#chart-map", worldTopo, dashboardData, state, handleSelectCountry);
  renderCountryComparePanel(dashboardData, state.selectedIso3, state.mapMetric);
  renderScatterChart("#chart-scatter", dashboardData, state, handleScatterBrush);
  renderParallelChart(
    "#chart-parallel",
    dashboardData,
    state,
    handleParallelBrush,
    handleSelectCountry
  );
}

function handleSelectSport(sport) {
  state.selectedSport = sport || "ALL";
  state.scatterBrushedPoints = null;
  document.getElementById("global-sport").value = state.selectedSport;
  renderFloatingFilterDock();
  renderSportsChart("#chart-sports", dashboardData, state, handleSelectSport);
  renderSportDetailChart("#chart-sport-detail", dashboardData, state, handleSelectCountry);
  renderScatterChart("#chart-scatter", dashboardData, state, handleScatterBrush);
  renderBioTrendChart("#chart-bio-trend", dashboardData, state);
  renderRadarChart("#chart-radar", dashboardData, state);
}

function handleParallelBrush(matchedSet) {
  state.brushedIso3Set = matchedSet;
  renderFloatingFilterDock();
  renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
  renderMapChart("#chart-map", worldTopo, dashboardData, state, handleSelectCountry);
}

function handleScatterBrush(pickedPoints) {
  state.scatterBrushedPoints = pickedPoints;
  renderFloatingFilterDock();
  renderBioTrendChart("#chart-bio-trend", dashboardData, state);
  renderRadarChart("#chart-radar", dashboardData, state);
}

function bindSegmented(groupId, attr, onChange) {
  const group = document.getElementById(groupId);
  if (!group) return;
  group.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      group.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      onChange(btn.dataset[attr]);
    });
  });
}

function setActiveButton(groupId, attr, value) {
  document.querySelectorAll(`#${groupId} button`).forEach((b) => {
    b.classList.toggle("active", b.dataset[attr] === value);
  });
}

function pulseChartFade(selectors) {
  selectors.forEach((sel) => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.classList.remove("scene-fade");
    void el.offsetWidth;
    el.classList.add("scene-fade");
  });
}

function applyScene(sc) {
  // Capítulo I (Linhas)
  if (sc === "line-latam") {
    state.lineMetric = "total";
    state.linePreset = "latam";
    state.lineCountries = [...PRESETS.latam];
    setActiveButton("line-metric-group", "metric", "total");
    setActiveButton("line-preset-group", "preset", "latam");
    renderCountryChips();
    renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
    pulseChartFade(["#chart-line"]);
  } else if (sc === "line-world") {
    state.lineMetric = "athlete_medals";
    state.linePreset = "world_avg";
    state.lineCountries = [...PRESETS.world_avg];
    setActiveButton("line-metric-group", "metric", "athlete_medals");
    setActiveButton("line-preset-group", "preset", "world_avg");
    renderCountryChips();
    renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
    pulseChartFade(["#chart-line"]);
  } else if (sc === "line-rank") {
    state.lineMetric = "rank_total";
    state.linePreset = "latam";
    state.lineCountries = [...PRESETS.latam];
    setActiveButton("line-metric-group", "metric", "rank_total");
    setActiveButton("line-preset-group", "preset", "latam");
    renderCountryChips();
    renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
    pulseChartFade(["#chart-line"]);
  } else if (sc === "line-imf") {
    state.lineMetric = "medals_per_10m_pop";
    state.linePreset = "emerging";
    state.lineCountries = ["BRA", "CHN", "MEX", "ARG", "IND"];
    setActiveButton("line-metric-group", "metric", "medals_per_10m_pop");
    setActiveButton("line-preset-group", "preset", "emerging");
    renderCountryChips();
    renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
    pulseChartFade(["#chart-line"]);
  }
  // Capítulo II (Modalidades)
  else if (sc === "sport-all") {
    handleSelectSport("ALL");
    pulseChartFade(["#chart-sports", "#chart-sport-detail"]);
  } else if (sc === "sport-volley") {
    state.sportDetailView = "rivals";
    setActiveButton("sport-detail-mode-group", "sdview", "rivals");
    handleSelectSport("Volleyball");
    pulseChartFade(["#chart-sports", "#chart-sport-detail"]);
  } else if (sc === "sport-judo") {
    state.sportDetailView = "timeline";
    setActiveButton("sport-detail-mode-group", "sdview", "timeline");
    handleSelectSport("Judo");
    pulseChartFade(["#chart-sports", "#chart-sport-detail"]);
  } else if (sc === "sport-sailing") {
    state.sportDetailView = "timeline";
    setActiveButton("sport-detail-mode-group", "sdview", "timeline");
    handleSelectSport("Sailing");
    pulseChartFade(["#chart-sports", "#chart-sport-detail"]);
  }
  // Capítulo III (Mapa & FMI)
  else if (sc === "map-total") {
    state.mapMetric = "total";
    setActiveButton("map-metric-group", "mmetric", "total");
    handleSelectCountry("BRA");
    pulseChartFade(["#chart-map"]);
  } else if (sc === "map-pop") {
    state.mapMetric = "medals_per_10m_pop";
    setActiveButton("map-metric-group", "mmetric", "medals_per_10m_pop");
    handleSelectCountry("BRA");
    pulseChartFade(["#chart-map"]);
  } else if (sc === "map-chn") {
    state.mapMetric = "medals_per_10m_pop";
    setActiveButton("map-metric-group", "mmetric", "medals_per_10m_pop");
    handleSelectCountry("CHN");
    pulseChartFade(["#chart-map"]);
  } else if (sc === "map-jam") {
    state.mapMetric = "medals_per_10m_pop";
    setActiveButton("map-metric-group", "mmetric", "medals_per_10m_pop");
    handleSelectCountry("JAM");
    pulseChartFade(["#chart-map"]);
  }
  // Capítulo IV (Biometria)
  else if (sc === "bio-all") {
    handleSelectSport("ALL");
    pulseChartFade(["#chart-scatter", "#chart-bio-trend"]);
  } else if (sc === "bio-volley") {
    handleSelectSport("Volleyball");
    pulseChartFade(["#chart-scatter", "#chart-bio-trend"]);
  } else if (sc === "bio-judo") {
    handleSelectSport("Judo");
    pulseChartFade(["#chart-scatter", "#chart-bio-trend"]);
  } else if (sc === "bio-gym") {
    handleSelectSport("Artistic Gymnastics");
    pulseChartFade(["#chart-scatter", "#chart-bio-trend"]);
  }
}

function wireScrollytelling() {
  const stepGroups = document.querySelectorAll(".scrolly-steps");

  stepGroups.forEach((groupEl) => {
    const groupKey = groupEl.dataset.scrollGroup;
    const cards = Array.from(groupEl.querySelectorAll(".step-card"));

    const activateCard = (card, triggerScene = true) => {
      const sc = card.dataset.scene;
      cards.forEach((c) => c.classList.toggle("is-active", c === card));
      if (triggerScene && activeSceneByGroup[groupKey] !== sc) {
        activeSceneByGroup[groupKey] = sc;
        applyScene(sc);
      }
    };

    // Clique direto no passo sempre funciona imediatamente
    cards.forEach((card) => {
      card.addEventListener("click", () => {
        activeSceneByGroup[groupKey] = null; // força reaplicar se usuário mudou filtros manualmente
        activateCard(card, true);
      });
    });

    // Scroll-trigger suave (ativa o passo que entra na zona central da viewport)
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            activateCard(entry.target, true);
          }
        });
      },
      {
        rootMargin: "-32% 0px -46% 0px",
        threshold: 0.15,
      }
    );

    cards.forEach((card) => io.observe(card));
  });

  // Destaque do capítulo ativo na barra de navegação
  const navLinks = Array.from(document.querySelectorAll("#nav-pills a"));
  const sections = document.querySelectorAll(".chapter-section");
  const secObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = `#${entry.target.id}`;
          navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === id));
        }
      });
    },
    { rootMargin: "-25% 0px -60% 0px", threshold: 0.05 }
  );
  sections.forEach((s) => secObserver.observe(s));
}

function wireReadingProgress() {
  const bar = document.getElementById("reading-progress");
  if (!bar) return;
  const update = () => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight =
      document.documentElement.scrollHeight - document.documentElement.clientHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
    bar.style.width = `${pct}%`;
  };
  window.addEventListener("scroll", update, { passive: true });
  update();
}

function wireControls() {
  document.getElementById("global-sport").addEventListener("change", (e) => {
    handleSelectSport(e.target.value);
  });

  document.getElementById("global-sex").addEventListener("change", (e) => {
    state.selectedSex = e.target.value;
    state.scatterBrushedPoints = null;
    renderFloatingFilterDock();
    renderScatterChart("#chart-scatter", dashboardData, state, handleScatterBrush);
    renderBioTrendChart("#chart-bio-trend", dashboardData, state);
    renderRadarChart("#chart-radar", dashboardData, state);
  });

  document.getElementById("btn-reset-all").addEventListener("click", () => {
    state.selectedIso3 = "BRA";
    state.selectedSport = "ALL";
    state.selectedSex = "ALL";
    state.lineMetric = "total";
    state.linePreset = "latam";
    state.lineCountries = [...PRESETS.latam];
    state.sportDetailView = "rivals";
    state.mapMetric = "total";
    state.brushedIso3Set = null;
    state.scatterBrushedPoints = null;
    document.getElementById("global-sport").value = "ALL";
    document.getElementById("global-sex").value = "ALL";

    setActiveButton("line-metric-group", "metric", "total");
    setActiveButton("line-preset-group", "preset", "latam");
    setActiveButton("map-metric-group", "mmetric", "total");
    setActiveButton("sport-detail-mode-group", "sdview", "rivals");

    renderAll();
  });

  bindSegmented("line-metric-group", "metric", (val) => {
    state.lineMetric = val;
    renderCountryChips();
    renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
  });

  bindSegmented("line-preset-group", "preset", (val) => {
    state.linePreset = val;
    state.lineCountries = [...PRESETS[val]];
    renderCountryChips();
    renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
  });

  bindSegmented("sports-metric-group", "smetric", (val) => {
    state.sportsMetric = val;
    renderSportsChart("#chart-sports", dashboardData, state, handleSelectSport);
  });

  bindSegmented("sport-detail-mode-group", "sdview", (val) => {
    state.sportDetailView = val;
    renderSportDetailChart("#chart-sport-detail", dashboardData, state, handleSelectCountry);
  });

  bindSegmented("map-metric-group", "mmetric", (val) => {
    state.mapMetric = val;
    renderMapChart("#chart-map", worldTopo, dashboardData, state, handleSelectCountry);
  });

  bindSegmented("scatter-mode-group", "scmode", (val) => {
    state.scatterMode = val;
    state.scatterBrushedPoints = null;
    renderFloatingFilterDock();
    renderScatterChart("#chart-scatter", dashboardData, state, handleScatterBrush);
    renderBioTrendChart("#chart-bio-trend", dashboardData, state);
    renderRadarChart("#chart-radar", dashboardData, state);
  });

  bindSegmented("trend-metric-group", "tmetric", (val) => {
    state.trendMetric = val;
    renderBioTrendChart("#chart-bio-trend", dashboardData, state);
  });

  wireScrollytelling();
  wireReadingProgress();
}

function renderAll() {
  updateCountryBadge();
  renderFloatingFilterDock();
  renderCountryChips();
  renderLineChart("#chart-line", dashboardData, state, handleSelectCountry);
  renderSportsChart("#chart-sports", dashboardData, state, handleSelectSport);
  renderSportDetailChart("#chart-sport-detail", dashboardData, state, handleSelectCountry);
  renderMapChart("#chart-map", worldTopo, dashboardData, state, handleSelectCountry);
  renderScatterChart("#chart-scatter", dashboardData, state, handleScatterBrush);
  renderBioTrendChart("#chart-bio-trend", dashboardData, state);
  renderParallelChart(
    "#chart-parallel",
    dashboardData,
    state,
    handleParallelBrush,
    handleSelectCountry
  );
  renderRadarChart("#chart-radar", dashboardData, state);
}

async function init() {
  try {
    const [dataRes, topoRes] = await Promise.all([
      fetch("data/dashboard_data.json"),
      fetch("data/countries-110m.json"),
    ]);
    if (!dataRes.ok || !topoRes.ok) {
      throw new Error("Falha ao carregar arquivos JSON locais.");
    }
    dashboardData = await dataRes.json();
    worldTopo = await topoRes.json();

    populateKPIs(dashboardData);
    populateGlobalSportSelect(dashboardData);
    wireControls();
    renderAll();
  } catch (err) {
    console.error("Erro na inicialização:", err);
    document.querySelector("main").innerHTML = `
      <div class="card" style="border-color:#fca5a5;background:#fef2f2;color:#991b1b;">
        <h3>Erro ao carregar os dados da visualização</h3>
        <p>${err.message}</p>
        <p>Certifique-se de abrir o site via servidor HTTP local na pasta raiz (ex.: <code>python3 -m http.server</code>).</p>
      </div>`;
  }
}

init();
