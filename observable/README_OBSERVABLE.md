# Guia Rápido: Como usar no ObservableHQ

Estes arquivos contêm todos os gráficos do projeto **A Evolução Olímpica do Brasil** já adaptados para a sintaxe reativa do **ObservableHQ** (`d3.create`, `FileAttachment`, `Inputs`, `viewof` e `mutable`).

## Passo 1 — Subir os 2 arquivos de dados (File Attachments)
No seu notebook do ObservableHQ, clique no ícone de clipe (**File attachments**) no menu lateral direito e faça upload destes 2 arquivos da pasta `docs/data/`:
1. `docs/data/dashboard_data.json`
2. `docs/data/countries-110m.json`

## Passo 2 — Colar as células na ordem
Abra cada arquivo desta pasta `observable/` e cole cada bloco marcado por `// === CÉLULA ... ===` em uma célula JavaScript do ObservableHQ:

1. `00_setup_dados_e_estilos.js` — Carrega os JSONs, `topojson`, utilitários, CSS e estado reativo (`viewof` e `mutable`).
2. `01_grafico_linhas.js` — Evolução Histórica (Brasil vs Grupo de Controle / FMI).
3. `02_modalidades.js` — Protagonismo por Modalidade + Coletivos vs Individuais / Rivais.
4. `03_mapa_coropletico.js` — Mapa Coroplético Mundial + FMI (sincronizado com Coordenadas Paralelas).
5. `04_biometria_scatter_e_tendencia.js` — Scatterplot Altura × Peso (com 2D Brush) + Tendência por Década.
6. `05_coordenadas_paralelas_e_radar.js` — Coordenadas Paralelas multi-eixo (filtra o Mapa ao arrastar nos eixos!) + Radar Biométrico.

> **Dica:** O `d3` v7 e `Inputs` já vêm embutidos nativamente no ObservableHQ — não precisa importar!
