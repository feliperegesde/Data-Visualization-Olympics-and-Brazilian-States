# A Evolução Olímpica do Brasil: Uma Análise Visual de 120 Anos de História, Biometria e Demografia

**Equipe:** Felipe Reges de Albuquerque e Cauã Nobre Fagundes Moura  
**Disciplina:** Visualização de Dados (UFC) — Projeto Final  

---

## Como Executar Localmente

Na pasta raiz do projeto (`evolucao-olimpica-brasil`), execute:

```bash
python3 -m http.server
```
*(No Windows, caso `python3` não esteja no PATH, use `python -m http.server`.)*

Depois abra `http://localhost:8000` no navegador. O arquivo `index.html` da raiz redireciona automaticamente para a aplicação web em `docs/`.

### Reproduzir o pipeline de dados (opcional — os dados já estão processados em `docs/data/`)
```bash
pip install -r requirements.txt
python scripts/run_pipeline.py
```

### Publicação no GitHub Pages
No repositório do GitHub, basta ativar **Settings → Pages → Deploy from a branch** apontando para a branch principal (`main` ou `master`), pasta `/docs` (ou raiz `/`).

---

## Fontes de Dados Integradas

1. **Olympic Historical Dataset From Olympedia.org** ([Kaggle](https://www.kaggle.com/datasets/josephcheng123456/olympic-historical-dataset-from-olympediaorg) / [repositório oficial](https://github.com/josephwccheng/olympedia_web_scraping)):
   - `Olympic_Athlete_Bio.csv` — 155.031 biografias (altura, peso, nascimento, sexo, país)
   - `Olympic_Athlete_Event_Results.csv` — 314.907 resultados por evento (Jogos de Verão 1896–2020)
   - `Olympic_Games_Medal_Tally.csv`, `Olympics_Games.csv`, `Olympics_Country.csv`
2. **Fundo Monetário Internacional (FMI) — World Economic Outlook (DataMapper API v1):**
   - `LP` (População em milhões), `NGDPD` (PIB nominal em US$ bilhões), `NGDPDPC` (PIB per capita nominal) e `PPPPC` (PIB per capita PPC)
3. **Malha Cartográfica Mundial:** `world-atlas` (`countries-110m.json` TopoJSON) integrada via crosswalk `NOC ↔ ISO-3 ↔ ISO-Numérico` cobrindo **158 países**.

---

## Visualizações Implementadas (100% Web em D3.js v7)

### Gráficos Básicos
1. **Gráfico de Linhas Histórico (`docs/js/charts/lineChart.js`):** Evolução olímpica (1896–2020) comparando Brasil com América Latina, BRICS/Emergentes, Potências e Média Mundial, com métricas absolutas, Ranking Mundial e normalização por População/PIB do FMI (1980–2020).
2. **Gráficos de Barras e Barras Empilhadas (`docs/js/charts/sportsChart.js`):** Protagonismo por modalidade (Ouro/Prata/Bronze, Atletas-Medalha e % Mundial), Coletivos vs. Individuais por década, Rivais Mundiais e evolução do Brasil por edição em cada esporte.
3. **Scatterplot Biométrico + Linhas de Tendência Secular (`docs/js/charts/scatterChart.js`):** Dispersão Altura × Peso com curvas de IMC, centróides médios, destaque do país selecionado, seleção retangular (**2D Brush**) e evolução biométrica por década (1920–2020).

### Gráficos Especiais
1. **Mapa Coroplético Mundial (`docs/js/charts/mapChart.js`):** Distribuição global de medalhas e eficiência demográfica/econômica do FMI com zoom/pan, legenda contínua e painel comparativo Raio-X Brasil vs. País Selecionado.
2. **Coordenadas Paralelas Multi-Eixo (`docs/js/charts/parallelChart.js`):** 7 dimensões simultâneas (Pódios, Ouros, Delegação, Pódios/10M hab FMI, População FMI, PIB/hab FMI e Altura Média) com **brushing vertical independente em cada eixo**.
3. **Radar Biométrico (`docs/js/charts/parallelChart.js`):** Assinatura física normalizada comparando medalhistas brasileiros, elite mundial e o subgrupo filtrado no Scatterplot.

### Visões Coordenadas
- **Clicar em uma modalidade** (barras ou barra superior) atualiza o painel de rivais/edições, o Scatterplot biométrico, a Tendência por Década e o Radar Biométrico.
- **Clicar em um país** (Mapa, Gráfico de Linhas, Coordenadas Paralelas ou Tabela) sincroniza o destaque desse país no Mapa, Raio-X FMI, Gráfico de Linhas, Scatterplot, Coordenadas Paralelas e Tabela.
- **Arrastar escovas nas Coordenadas Paralelas** filtra simultaneamente o Mapa Coroplético, o Gráfico de Linhas e a Tabela Coordenada.
- **Arrastar o 2D Brush no Scatterplot Biométrico** filtra e sobrepõe o subgrupo selecionado tanto na Tendência por Década quanto no Radar Biométrico.

---

## Estrutura de Pastas

```text
evolucao-olimpica-brasil/
├── index.html                     # Redireciona automaticamente para docs/ (python3 -m http.server na raiz)
├── README.md
├── requirements.txt
├── scripts/                       # Pipeline Python/Pandas + API do FMI
├── data/                          # Dados brutos (raw/) e CSVs limpos (processed/)
├── notebooks/                     # Notebook exploratório (analise_exploratoria.ipynb)
├── observable/                    # Versão dos gráficos adaptada para células do ObservableHQ
└── docs/                          # Aplicação web interativa (HTML5 + CSS3 + JS + D3.js v7)
```
