"""
02_etl_merge_imf.py
-------------------
Pipeline ETL em Python/Pandas conforme Seções 5 e 8 da Proposta:
  1. Carrega e limpa os CSVs relacionais do Olympedia.org (+300 mil registros).
  2. Trata valores nulos e formatos inconsistentes de altura, peso e ano de nascimento.
  3. Carrega os indicadores demográficos e econômicos reais do FMI (World Economic Outlook API):
     - LP (População em milhões)
     - NGDPD (PIB nominal em US$ bilhões)
     - NGDPDPC (PIB per capita em US$)
     - PPPPC (PIB per capita PPC em Int$)
  4. Realiza crosswalk completo NOC (COI) <-> ISO-3 (FMI) <-> ISO-Numérico (TopoJSON mundial).
  5. Exporta:
     - CSVs limpos em data/processed/ (para auditoria, Tableau e notebooks)
     - JSON agregado otimizado em docs/data/dashboard_data.json (para o front-end D3.js)
"""

from __future__ import annotations

import json
import re
from pathlib import Path
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_OLY = BASE_DIR / "data" / "raw" / "olympedia"
RAW_IMF = BASE_DIR / "data" / "raw" / "imf"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
DOCS_DATA_DIR = BASE_DIR / "docs" / "data"

# Crosswalk oficial de códigos NOC (COI) que diferem do ISO-3 usado pelo FMI
NOC_TO_ISO3 = {
    "ALG": "DZA", "AND": "AND", "ANG": "AGO", "ANT": "ATG", "ARU": "ABW",
    "ASA": "ASM", "BAH": "BHS", "BAN": "BGD", "BAR": "BRB", "BER": "BMU",
    "BHU": "BTN", "BIZ": "BLZ", "BOT": "BWA", "BRN": "BHR", "BRU": "BRN",
    "BUL": "BGR", "BUR": "BFA", "CAF": "CAF", "CAM": "KHM", "CAY": "CYM",
    "CGO": "COG", "CHA": "TCD", "CHI": "CHL", "CRC": "CRI", "CRO": "HRV",
    "DEN": "DNK", "ESA": "SLV", "FIJ": "FJI", "GAM": "GMB", "GBS": "GNB",
    "GEQ": "GNQ", "GER": "DEU", "GRE": "GRC", "GRN": "GRD", "GUA": "GTM",
    "GUI": "GIN", "HAI": "HTI", "HON": "HND", "INA": "IDN", "IRI": "IRN",
    "ISV": "VIR", "IVB": "VGB", "KSA": "SAU", "KUW": "KWT", "LAT": "LVA",
    "LBA": "LBY", "LES": "LSO", "MAD": "MDG", "MAS": "MYS", "MAW": "MWI",
    "MGL": "MNG", "MON": "MCO", "MRI": "MUS", "MTN": "MRT", "MYA": "MMR",
    "NCA": "NIC", "NED": "NLD", "NEP": "NPL", "NGR": "NGA", "NIG": "NER",
    "OMA": "OMN", "PAR": "PRY", "PHI": "PHL", "PLE": "WBG", "POR": "PRT",
    "PUR": "PRI", "ROC": "RUS", "RSA": "ZAF", "SAM": "WSM", "SEY": "SYC",
    "SIN": "SGP", "SKN": "KNA", "SLO": "SVN", "SOL": "SLB", "SRI": "LKA",
    "SUD": "SDN", "SUI": "CHE", "TAN": "TZA", "TGA": "TON", "TOG": "TGO",
    "TPE": "TWN", "TRI": "TTO", "UAE": "ARE", "URU": "URY", "VAN": "VUT",
    "VIE": "VNM", "VIN": "VCT", "ZAM": "ZMB", "ZIM": "ZWE",
}

# Países do grupo de controle (América Latina, BRICS/Emergentes e Potências Olímpicas)
CONTROL_GROUPS = {
    "BRA": {"name_pt": "Brasil", "group": "Brasil", "region": "América Latina"},
    "ARG": {"name_pt": "Argentina", "group": "América Latina", "region": "América Latina"},
    "MEX": {"name_pt": "México", "group": "América Latina", "region": "América Latina"},
    "COL": {"name_pt": "Colômbia", "group": "América Latina", "region": "América Latina"},
    "CUB": {"name_pt": "Cuba", "group": "América Latina", "region": "América Latina"},
    "CHI": {"name_pt": "Chile", "group": "América Latina", "region": "América Latina"},
    "JAM": {"name_pt": "Jamaica", "group": "América Latina", "region": "América Latina"},
    "IND": {"name_pt": "Índia", "group": "Emergentes / BRICS", "region": "Ásia"},
    "CHN": {"name_pt": "China", "group": "Emergentes / BRICS", "region": "Ásia"},
    "RSA": {"name_pt": "África do Sul", "group": "Emergentes / BRICS", "region": "África"},
    "TUR": {"name_pt": "Turquia", "group": "Emergentes / BRICS", "region": "Europa/Ásia"},
    "USA": {"name_pt": "Estados Unidos", "group": "Potências Olímpicas", "region": "América do Norte"},
    "GBR": {"name_pt": "Reino Unido", "group": "Potências Olímpicas", "region": "Europa"},
    "FRA": {"name_pt": "França", "group": "Potências Olímpicas", "region": "Europa"},
    "GER": {"name_pt": "Alemanha", "group": "Potências Olímpicas", "region": "Europa"},
    "ITA": {"name_pt": "Itália", "group": "Potências Olímpicas", "region": "Europa"},
    "JPN": {"name_pt": "Japão", "group": "Potências Olímpicas", "region": "Ásia"},
    "AUS": {"name_pt": "Austrália", "group": "Potências Olímpicas", "region": "Oceania"},
    "NED": {"name_pt": "Países Baixos", "group": "Potências Olímpicas", "region": "Europa"},
    "KOR": {"name_pt": "Coreia do Sul", "group": "Potências Olímpicas", "region": "Ásia"},
    "CAN": {"name_pt": "Canadá", "group": "Potências Olímpicas", "region": "América do Norte"},
    "ESP": {"name_pt": "Espanha", "group": "Potências Olímpicas", "region": "Europa"},
    "RUS": {"name_pt": "Rússia", "group": "Potências Olímpicas", "region": "Europa"},
    "KEN": {"name_pt": "Quênia", "group": "Emergentes / BRICS", "region": "África"},
}

SPORT_PT = {
    "Judo": "Judô",
    "Sailing": "Vela",
    "Athletics": "Atletismo",
    "Swimming": "Natação",
    "Beach Volleyball": "Vôlei de Praia",
    "Volleyball": "Vôlei",
    "Football": "Futebol",
    "Boxing": "Boxe",
    "Artistic Gymnastics": "Ginástica Artística",
    "Basketball": "Basquete",
    "Canoe Sprint": "Canoagem Velocidade",
    "Shooting": "Tiro Esportivo",
    "Equestrian Jumping": "Hipismo Saltos",
    "Skateboarding": "Skate",
    "Surfing": "Surfe",
    "Tennis": "Tênis",
    "Taekwondo": "Taekwondo",
    "Modern Pentathlon": "Pentatlo Moderno",
    "Weightlifting": "Levantamento de Peso",
    "Rowing": "Remo",
    "Marathon Swimming": "Maratona Aquática",
}

FOCUS_SPORTS = [
    "Volleyball",
    "Beach Volleyball",
    "Judo",
    "Football",
    "Athletics",
    "Swimming",
    "Sailing",
    "Basketball",
    "Boxing",
    "Artistic Gymnastics",
    "Canoe Sprint",
    "Shooting",
]

# Mapeamento manual de nomes/ISO3 para IDs numéricos do world-atlas (countries-110m.json)
# Complementado automaticamente por normalização de nomes
TOPO_NAME_TO_ISO3 = {
    "United States of America": "USA",
    "Brazil": "BRA",
    "Argentina": "ARG",
    "Mexico": "MEX",
    "Colombia": "COL",
    "Chile": "CHL",
    "Peru": "PER",
    "Ecuador": "ECU",
    "Venezuela": "VEN",
    "Uruguay": "URY",
    "Paraguay": "PRY",
    "Bolivia": "BOL",
    "Cuba": "CUB",
    "Jamaica": "JAM",
    "Dominican Rep.": "DOM",
    "Puerto Rico": "PRI",
    "Canada": "CAN",
    "United Kingdom": "GBR",
    "France": "FRA",
    "Germany": "DEU",
    "Italy": "ITA",
    "Spain": "ESP",
    "Portugal": "PRT",
    "Netherlands": "NLD",
    "Belgium": "BEL",
    "Switzerland": "CHE",
    "Austria": "AUT",
    "Poland": "POL",
    "Sweden": "SWE",
    "Norway": "NOR",
    "Finland": "FIN",
    "Denmark": "DNK",
    "Ireland": "IRL",
    "Greece": "GRC",
    "Hungary": "HUN",
    "Romania": "ROU",
    "Bulgaria": "BGR",
    "Czechia": "CZE",
    "Slovakia": "SVK",
    "Croatia": "HRV",
    "Serbia": "SRB",
    "Slovenia": "SVN",
    "Ukraine": "UKR",
    "Belarus": "BLR",
    "Russia": "RUS",
    "Estonia": "EST",
    "Latvia": "LVA",
    "Lithuania": "LTU",
    "Georgia": "GEO",
    "Armenia": "ARM",
    "Azerbaijan": "AZE",
    "Turkey": "TUR",
    "China": "CHN",
    "Japan": "JPN",
    "South Korea": "KOR",
    "North Korea": "PRK",
    "India": "IND",
    "Indonesia": "IDN",
    "Thailand": "THA",
    "Vietnam": "VNM",
    "Philippines": "PHL",
    "Malaysia": "MYS",
    "Kazakhstan": "KAZ",
    "Uzbekistan": "UZB",
    "Iran": "IRN",
    "Iraq": "IRQ",
    "Israel": "ISR",
    "Saudi Arabia": "SAU",
    "United Arab Emirates": "ARE",
    "Qatar": "QAT",
    "Kuwait": "KWT",
    "Mongolia": "MNG",
    "Pakistan": "PAK",
    "Taiwan": "TWN",
    "Australia": "AUS",
    "New Zealand": "NZL",
    "Fiji": "FJI",
    "South Africa": "ZAF",
    "Kenya": "KEN",
    "Ethiopia": "ETH",
    "Egypt": "EGY",
    "Morocco": "MAR",
    "Algeria": "DZA",
    "Tunisia": "TUN",
    "Nigeria": "NGA",
    "Ghana": "GHA",
    "Cameroon": "CMR",
    "Uganda": "UGA",
    "Tanzania": "TZA",
    "Zimbabwe": "ZWE",
    "Namibia": "NAM",
    "Botswana": "BWA",
    "Côte d'Ivoire": "CIV",
    "Senegal": "SEN",
    "Zambia": "ZMB",
    "Mozambique": "MOZ",
    "Sudan": "SDN",
    "Angola": "AGO",
    "Guatemala": "GTM",
    "Costa Rica": "CRI",
    "Panama": "PAN",
    "Honduras": "HND",
    "El Salvador": "SLV",
    "Nicaragua": "NIC",
    "Haiti": "HTI",
    "Trinidad and Tobago": "TTO",
    "Bahamas": "BHS",
    "Suriname": "SUR",
    "Guyana": "GUY",
    "Iceland": "ISL",
    "Luxembourg": "LUX",
    "Moldova": "MDA",
    "North Macedonia": "MKD",
    "Macedonia": "MKD",
    "Bosnia and Herz.": "BIH",
    "Montenegro": "MNE",
    "Albania": "ALB",
    "Kosovo": "UVK",
    "Cyprus": "CYP",
    "Jordan": "JOR",
    "Lebanon": "LBN",
    "Syria": "SYR",
    "Afghanistan": "AFG",
    "Kyrgyzstan": "KGZ",
    "Tajikistan": "TJK",
    "Turkmenistan": "TKM",
    "Sri Lanka": "LKA",
    "Nepal": "NPL",
    "Bangladesh": "BGD",
    "Myanmar": "MMR",
    "Cambodia": "KHM",
    "Laos": "LAO",
    "Papua New Guinea": "PNG",
    "Dem. Rep. Congo": "COD",
    "Congo": "COG",
    "Gabon": "GAB",
    "Niger": "NER",
    "Burkina Faso": "BFA",
    "Mali": "MLI",
    "Madagascar": "MDG",
    "Eritrea": "ERI",
    "Djibouti": "DJI",
    "Togo": "TGO",
    "Benin": "BEN",
    "Libya": "LBY",
    "Rwanda": "RWA",
    "Burundi": "BDI",
}


def parse_numeric_measure(series: pd.Series) -> pd.Series:
    """Converte strings de altura/peso do Olympedia (ex: '175.0', '70-75', '68, 72', 'na') em float."""
    def _clean(val):
        if pd.isna(val):
            return np.nan
        s = str(val).strip()
        if not s or s.lower() == "na":
            return np.nan
        nums = re.findall(r"\d+(?:\.\d+)?", s)
        if not nums:
            return np.nan
        vals = [float(x) for x in nums]
        return float(np.mean(vals))

    return series.map(_clean)


def extract_birth_year(series: pd.Series) -> pd.Series:
    return series.astype(str).str.extract(r"(\d{4})")[0].astype(float)


def load_imf_data() -> tuple[dict, dict[str, dict[str, dict[str, float]]]]:
    """Carrega países e séries temporais do FMI (WEO API)."""
    with open(RAW_IMF / "imf_countries.json", "r", encoding="utf-8") as f:
        imf_countries = json.load(f)["countries"]

    indicators = {}
    for code in ["LP", "NGDPD", "NGDPDPC", "PPPPC"]:
        with open(RAW_IMF / f"imf_{code}.json", "r", encoding="utf-8") as f:
            raw = json.load(f)
        indicators[code] = raw["values"].get(code, {})
    return imf_countries, indicators


def get_imf_value(indicator_dict: dict, iso3: str, year: int) -> float | None:
    """Retorna valor do FMI para o país/ano, com fallback para o ano válido mais próximo (±3 anos)."""
    country_series = indicator_dict.get(iso3)
    if not country_series:
        return None
    if str(year) in country_series and country_series[str(year)] is not None:
        return float(country_series[str(year)])
    for delta in [1, -1, 2, -2, 3, -3]:
        y = str(year + delta)
        if y in country_series and country_series[y] is not None:
            return float(country_series[y])
    return None


def noc_to_iso3(noc: str) -> str:
    return NOC_TO_ISO3.get(noc, noc)


def main() -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DATA_DIR.mkdir(parents=True, exist_ok=True)

    print("1. Carregando datasets brutos do Olympedia.org...")
    bio = pd.read_csv(RAW_OLY / "Olympic_Athlete_Bio.csv", low_memory=False)
    results = pd.read_csv(RAW_OLY / "Olympic_Athlete_Event_Results.csv", low_memory=False)
    tally = pd.read_csv(RAW_OLY / "Olympic_Games_Medal_Tally.csv", low_memory=False)
    games = pd.read_csv(RAW_OLY / "Olympics_Games.csv", low_memory=False)
    countries_ref = pd.read_csv(RAW_OLY / "Olympics_Country.csv", low_memory=False)

    print(f"   - Biografias: {len(bio):,} | Resultados: {len(results):,} | Quadro de Medalhas: {len(tally):,}")

    print("2. Limpando atributos biométricos (altura, peso, ano de nascimento, IMC)...")
    bio["height_cm"] = parse_numeric_measure(bio["height"])
    bio["weight_kg"] = parse_numeric_measure(bio["weight"])
    bio["birth_year"] = extract_birth_year(bio["born"])

    # Filtrar outliers fisicamente impossíveis ou erros de digitação
    bio.loc[(bio["height_cm"] < 120) | (bio["height_cm"] > 235), "height_cm"] = np.nan
    bio.loc[(bio["weight_kg"] < 28) | (bio["weight_kg"] > 220), "weight_kg"] = np.nan
    bio["bmi"] = (bio["weight_kg"] / ((bio["height_cm"] / 100.0) ** 2)).round(2)

    # Preparar tabela de edições (Foco: Jogos Olímpicos de Verão, 1896–2020)
    games_summer = games[games["edition"].str.contains("Summer Olympics", na=False)].copy()
    games_summer = games_summer[games_summer["year"] <= 2020]
    edition_year_map = games_summer.set_index("edition_id")["year"].to_dict()
    edition_city_map = games_summer.set_index("edition_id")["city"].to_dict()

    # Filtrar resultados de Jogos de Verão (excluindo edições não realizadas)
    res_summer = results[results["edition_id"].isin(edition_year_map.keys())].copy()
    res_summer["year"] = res_summer["edition_id"].map(edition_year_map)
    res_summer["city"] = res_summer["edition_id"].map(edition_city_map)
    res_summer["decade"] = (res_summer["year"] // 10) * 10
    res_summer["is_medal"] = res_summer["medal"].isin(["Gold", "Silver", "Bronze"])
    res_summer["iso3"] = res_summer["country_noc"].map(noc_to_iso3)

    # Merge relacional resultados + biometria
    merged = res_summer.merge(
        bio[["athlete_id", "sex", "height_cm", "weight_kg", "bmi", "birth_year"]],
        on="athlete_id",
        how="left",
    )
    merged["age"] = merged["year"] - merged["birth_year"]
    merged.loc[(merged["age"] < 10) | (merged["age"] > 80), "age"] = np.nan

    print(f"   - Registros Jogos de Verão (1896-2020): {len(merged):,}")
    print(f"   - Com biometria completa (altura & peso): {merged[['height_cm', 'weight_kg']].notna().all(axis=1).sum():,}")

    print("3. Carregando e integrando indicadores demográficos/econômicos do FMI (WEO)...")
    imf_countries, imf_ind = load_imf_data()

    # --- A. Quadro de Medalhas Histórico + Delegação + Indicadores FMI ---
    tally_summer = tally[tally["edition"].str.contains("Summer Olympics", na=False)].copy()
    tally_summer = tally_summer[tally_summer["year"] <= 2020]
    tally_summer["iso3"] = tally_summer["country_noc"].map(noc_to_iso3)

    # Ranking oficial por edição (ordenado por ouro, prata, bronze)
    tally_summer = tally_summer.sort_values(
        ["year", "gold", "silver", "bronze"], ascending=[True, False, False, False]
    )
    tally_summer["rank_gold"] = tally_summer.groupby("year").cumcount() + 1

    tally_summer = tally_summer.sort_values(
        ["year", "total", "gold", "silver"], ascending=[True, False, False, False]
    )
    tally_summer["rank_total"] = tally_summer.groupby("year").cumcount() + 1

    # Tamanho da delegação (atletas distintos por país/edição) e medalhas por atleta
    delegation_stats = (
        merged.groupby(["year", "country_noc"])
        .agg(
            delegation_athletes=("athlete_id", "nunique"),
            athlete_medals=("is_medal", "sum"),
            avg_height=("height_cm", "mean"),
            avg_weight=("weight_kg", "mean"),
        )
        .reset_index()
    )

    # Unir todas as combinações país-edição presentes no tally ou na delegação do grupo de controle
    hist_df = delegation_stats.merge(
        tally_summer[["year", "country_noc", "country", "gold", "silver", "bronze", "total", "rank_gold", "rank_total"]],
        on=["year", "country_noc"],
        how="outer",
    )
    hist_df[["gold", "silver", "bronze", "total", "athlete_medals"]] = (
        hist_df[["gold", "silver", "bronze", "total", "athlete_medals"]].fillna(0).astype(int)
    )
    hist_df["delegation_athletes"] = hist_df["delegation_athletes"].fillna(0).astype(int)
    hist_df["iso3"] = hist_df["country_noc"].map(noc_to_iso3)

    # Cruzar com FMI por ano (a partir de 1980, quando começa a série WEO do FMI)
    hist_df["imf_pop_m"] = [
        get_imf_value(imf_ind["LP"], iso, int(yr)) if yr >= 1980 else None
        for iso, yr in zip(hist_df["iso3"], hist_df["year"])
    ]
    hist_df["imf_gdp_b"] = [
        get_imf_value(imf_ind["NGDPD"], iso, int(yr)) if yr >= 1980 else None
        for iso, yr in zip(hist_df["iso3"], hist_df["year"])
    ]
    hist_df["imf_gdp_pc"] = [
        get_imf_value(imf_ind["NGDPDPC"], iso, int(yr)) if yr >= 1980 else None
        for iso, yr in zip(hist_df["iso3"], hist_df["year"])
    ]
    hist_df["imf_ppp_pc"] = [
        get_imf_value(imf_ind["PPPPC"], iso, int(yr)) if yr >= 1980 else None
        for iso, yr in zip(hist_df["iso3"], hist_df["year"])
    ]

    hist_df["medals_per_10m_pop"] = np.where(
        hist_df["imf_pop_m"] > 0, (hist_df["total"] / hist_df["imf_pop_m"]) * 10.0, np.nan
    )
    hist_df["medals_per_100b_gdp"] = np.where(
        hist_df["imf_gdp_b"] > 0, (hist_df["total"] / hist_df["imf_gdp_b"]) * 100.0, np.nan
    )

    # Exportar CSV limpo histórico (Brasil vs Grupo de Controle + Mundo)
    hist_df.to_csv(PROCESSED_DIR / "olympic_brazil_vs_world.csv", index=False)

    # --- B. Série Temporal Consolidada para o Gráfico de Linhas (Brasil vs Controle vs Média Mundial) ---
    summer_years = sorted(games_summer["year"].unique().tolist())
    world_avg_by_year = (
        hist_df[hist_df["delegation_athletes"] > 0]
        .groupby("year")
        .agg(
            world_avg_podiums=("total", "mean"),
            world_avg_athlete_medals=("athlete_medals", "mean"),
            countries_with_medals=("country_noc", "nunique"),
            total_podiums_edition=("total", "sum"),
        )
        .reset_index()
    )
    world_avg_map = world_avg_by_year.set_index("year").to_dict(orient="index")

    timeline_countries = {}
    for noc, meta in CONTROL_GROUPS.items():
        sub = hist_df[hist_df["country_noc"] == noc].sort_values("year")
        records = []
        cum_total = 0
        cum_gold = 0
        for _, row in sub.iterrows():
            yr = int(row["year"])
            cum_total += int(row["total"])
            cum_gold += int(row["gold"])
            w_info = world_avg_map.get(yr, {})
            records.append({
                "year": yr,
                "city": edition_city_map.get(
                    games_summer.loc[games_summer["year"] == yr, "edition_id"].iloc[0], ""
                ) if len(games_summer.loc[games_summer["year"] == yr]) else "",
                "gold": int(row["gold"]),
                "silver": int(row["silver"]),
                "bronze": int(row["bronze"]),
                "total": int(row["total"]),
                "cum_total": cum_total,
                "cum_gold": cum_gold,
                "athlete_medals": int(row["athlete_medals"]),
                "delegation": int(row["delegation_athletes"]),
                "rank_gold": int(row["rank_gold"]) if pd.notna(row["rank_gold"]) else None,
                "rank_total": int(row["rank_total"]) if pd.notna(row["rank_total"]) else None,
                "imf_pop_m": round(float(row["imf_pop_m"]), 2) if pd.notna(row["imf_pop_m"]) else None,
                "imf_gdp_b": round(float(row["imf_gdp_b"]), 2) if pd.notna(row["imf_gdp_b"]) else None,
                "imf_gdp_pc": round(float(row["imf_gdp_pc"]), 1) if pd.notna(row["imf_gdp_pc"]) else None,
                "medals_per_10m_pop": round(float(row["medals_per_10m_pop"]), 3) if pd.notna(row["medals_per_10m_pop"]) else None,
                "medals_per_100b_gdp": round(float(row["medals_per_100b_gdp"]), 3) if pd.notna(row["medals_per_100b_gdp"]) else None,
                "world_avg_podiums": round(float(w_info.get("world_avg_podiums", 0)), 2),
                "world_avg_athlete_medals": round(float(w_info.get("world_avg_athlete_medals", 0)), 2),
            })
        timeline_countries[noc] = {
            "noc": noc,
            "iso3": noc_to_iso3(noc),
            "name_pt": meta["name_pt"],
            "group": meta["group"],
            "region": meta["region"],
            "series": records,
        }

    world_series = [
        {
            "year": int(r["year"]),
            "avg_podiums": round(float(r["world_avg_podiums"]), 2),
            "avg_athlete_medals": round(float(r["world_avg_athlete_medals"]), 2),
            "countries_with_medals": int(r["countries_with_medals"]),
            "total_podiums": int(r["total_podiums_edition"]),
        }
        for _, r in world_avg_by_year.sort_values("year").iterrows()
    ]

    # --- C. Mapa Coroplético Mundial + Coordenadas Paralelas (Países + FMI) ---
    print("4. Construindo base mundial para Mapa Coroplético e Coordenadas Paralelas (com FMI)...")
    with open(DOCS_DATA_DIR / "countries-110m.json", "r", encoding="utf-8") as f:
        topo = json.load(f)
    topo_geoms = topo["objects"]["countries"]["geometries"]

    # Mapear ISO3 -> TopoJSON ID e nome
    imf_name_to_iso3 = {
        v["label"].lower(): k
        for k, v in imf_countries.items()
        if isinstance(v, dict) and v.get("label")
    }
    iso3_to_topo_id = {}
    topo_id_to_name = {}
    for g in topo_geoms:
        if "id" not in g or g["id"] is None:
            continue
        tid = str(g["id"])
        tname = g["properties"]["name"]
        topo_id_to_name[tid] = tname
        iso = TOPO_NAME_TO_ISO3.get(tname)
        if not iso:
            iso = imf_name_to_iso3.get(tname.lower())
        if iso:
            iso3_to_topo_id[iso] = tid

    # Agregar medalhas de Verão por ISO3 (todos os tempos e era moderna 1992-2020)
    # Obs: ROC (Comitê Olímpico Russo 2020) já mapeado para RUS; históricos como URS/GDR/FRG permanecem separados para fidelidade.
    country_all = (
        tally_summer.groupby("iso3")
        .agg(
            noc=("country_noc", "first"),
            country_name=("country", "first"),
            gold=("gold", "sum"),
            silver=("silver", "sum"),
            bronze=("bronze", "sum"),
            total=("total", "sum"),
            editions_with_medals=("year", "nunique"),
        )
        .reset_index()
    )

    country_modern = (
        tally_summer[tally_summer["year"] >= 1992]
        .groupby("iso3")
        .agg(
            gold_modern=("gold", "sum"),
            silver_modern=("silver", "sum"),
            bronze_modern=("bronze", "sum"),
            total_modern=("total", "sum"),
        )
        .reset_index()
    )

    # Biometria média e delegação média (1992-2020) por país
    modern_bio = (
        merged[merged["year"] >= 1992]
        .groupby("iso3")
        .agg(
            avg_height=("height_cm", "mean"),
            avg_weight=("weight_kg", "mean"),
            avg_age=("age", "mean"),
            total_athletes_modern=("athlete_id", "nunique"),
            editions_modern=("year", "nunique"),
            athlete_medals_modern=("is_medal", "sum"),
        )
        .reset_index()
    )
    modern_bio["avg_delegation_modern"] = (
        modern_bio["total_athletes_modern"] / modern_bio["editions_modern"].clip(lower=1)
    )

    # Juntar todos os países com presença olímpica OU no mapa TopoJSON
    all_iso3 = sorted(set(country_all["iso3"]).union(set(iso3_to_topo_id.keys())))
    country_base = pd.DataFrame({"iso3": all_iso3})
    country_base = (
        country_base
        .merge(country_all, on="iso3", how="left")
        .merge(country_modern, on="iso3", how="left")
        .merge(modern_bio, on="iso3", how="left")
    )

    for col in ["gold", "silver", "bronze", "total", "editions_with_medals", "gold_modern", "silver_modern", "bronze_modern", "total_modern", "athlete_medals_modern"]:
        country_base[col] = country_base[col].fillna(0).astype(int)

    # Enriquecer com FMI (ano de referência 2020 para alinhamento com Tóquio 2020, mais projeção recente 2024/2026)
    pop_2020, gdp_2020, gdppc_2020, ppp_2020, pop_2024, gdppc_2024 = [], [], [], [], [], []
    names_pt, groups, regions, topo_ids = [], [], [], []

    iso3_to_control = {noc_to_iso3(k): (k, v) for k, v in CONTROL_GROUPS.items()}

    for _, row in country_base.iterrows():
        iso = row["iso3"]
        p20 = get_imf_value(imf_ind["LP"], iso, 2020)
        g20 = get_imf_value(imf_ind["NGDPD"], iso, 2020)
        pc20 = get_imf_value(imf_ind["NGDPDPC"], iso, 2020)
        pp20 = get_imf_value(imf_ind["PPPPC"], iso, 2020)
        p24 = get_imf_value(imf_ind["LP"], iso, 2024)
        pc24 = get_imf_value(imf_ind["NGDPDPC"], iso, 2024)

        pop_2020.append(p20)
        gdp_2020.append(g20)
        gdppc_2020.append(pc20)
        ppp_2020.append(pp20)
        pop_2024.append(p24)
        gdppc_2024.append(pc24)

        tid = iso3_to_topo_id.get(iso)
        topo_ids.append(tid)

        if iso in iso3_to_control:
            _, meta = iso3_to_control[iso]
            names_pt.append(meta["name_pt"])
            groups.append(meta["group"])
            regions.append(meta["region"])
        else:
            imf_lbl = imf_countries.get(iso, {}).get("label")
            fallback_name = row["country_name"] if pd.notna(row["country_name"]) else (imf_lbl or iso)
            names_pt.append(fallback_name)
            groups.append("Resto do Mundo")
            regions.append("Outros")

    country_base["topo_id"] = topo_ids
    country_base["name_display"] = names_pt
    country_base["group"] = groups
    country_base["region"] = regions
    country_base["imf_pop_m_2020"] = pop_2020
    country_base["imf_gdp_b_2020"] = gdp_2020
    country_base["imf_gdp_pc_2020"] = gdppc_2020
    country_base["imf_ppp_pc_2020"] = ppp_2020
    country_base["imf_pop_m_2024"] = pop_2024
    country_base["imf_gdp_pc_2024"] = gdppc_2024

    # Eficiência demográfica e econômica (FMI) — usando era moderna (1992-2020) e total histórico
    country_base["medals_per_10m_pop"] = np.where(
        country_base["imf_pop_m_2020"] > 0.1,
        (country_base["total_modern"] / country_base["imf_pop_m_2020"]) * 10.0,
        np.nan,
    )
    country_base["medals_per_100b_gdp"] = np.where(
        country_base["imf_gdp_b_2020"] > 1.0,
        (country_base["total_modern"] / country_base["imf_gdp_b_2020"]) * 100.0,
        np.nan,
    )
    country_base["total_per_10m_pop"] = np.where(
        country_base["imf_pop_m_2020"] > 0.1,
        (country_base["total"] / country_base["imf_pop_m_2020"]) * 10.0,
        np.nan,
    )

    country_base.to_csv(PROCESSED_DIR / "country_imf_medals.csv", index=False)

    map_countries = []
    for _, r in country_base.iterrows():
        if pd.isna(r["topo_id"]) and r["total"] == 0:
            continue
        map_countries.append({
            "iso3": r["iso3"],
            "noc": r["noc"] if pd.notna(r["noc"]) else r["iso3"],
            "topo_id": r["topo_id"] if pd.notna(r["topo_id"]) else None,
            "name": r["name_display"],
            "group": r["group"],
            "total": int(r["total"]),
            "gold": int(r["gold"]),
            "silver": int(r["silver"]),
            "bronze": int(r["bronze"]),
            "total_modern": int(r["total_modern"]),
            "gold_modern": int(r["gold_modern"]),
            "athlete_medals_modern": int(r["athlete_medals_modern"]),
            "avg_delegation_modern": round(float(r["avg_delegation_modern"]), 1) if pd.notna(r["avg_delegation_modern"]) else 0,
            "avg_height": round(float(r["avg_height"]), 1) if pd.notna(r["avg_height"]) else None,
            "avg_weight": round(float(r["avg_weight"]), 1) if pd.notna(r["avg_weight"]) else None,
            "avg_age": round(float(r["avg_age"]), 1) if pd.notna(r["avg_age"]) else None,
            "imf_pop_m": round(float(r["imf_pop_m_2020"]), 2) if pd.notna(r["imf_pop_m_2020"]) else None,
            "imf_pop_m_2024": round(float(r["imf_pop_m_2024"]), 2) if pd.notna(r["imf_pop_m_2024"]) else None,
            "imf_gdp_b": round(float(r["imf_gdp_b_2020"]), 2) if pd.notna(r["imf_gdp_b_2020"]) else None,
            "imf_gdp_pc": round(float(r["imf_gdp_pc_2020"]), 0) if pd.notna(r["imf_gdp_pc_2020"]) else None,
            "imf_ppp_pc": round(float(r["imf_ppp_pc_2020"]), 0) if pd.notna(r["imf_ppp_pc_2020"]) else None,
            "medals_per_10m_pop": round(float(r["medals_per_10m_pop"]), 2) if pd.notna(r["medals_per_10m_pop"]) else None,
            "medals_per_100b_gdp": round(float(r["medals_per_100b_gdp"]), 2) if pd.notna(r["medals_per_100b_gdp"]) else None,
            "total_per_10m_pop": round(float(r["total_per_10m_pop"]), 2) if pd.notna(r["total_per_10m_pop"]) else None,
        })

    matched_topo = sum(1 for c in map_countries if c["topo_id"] is not None and c["imf_pop_m"] is not None)
    print(f"   - Países mapeados no TopoJSON + FMI: {matched_topo} / {len(topo_geoms)}")

    unmatched_imf = [
        (c["iso3"], c["name"], c["total"])
        for c in map_countries
        if c["topo_id"] is None and c["imf_pop_m"] is not None
    ]
    print(f"   - Países com FMI/medalhas mas sem geometria 110m ({len(unmatched_imf)}): {unmatched_imf}")

    # --- D. Protagonismo por Modalidade (Brasil vs Potências Mundiais) ---
    print("5. Calculando protagonismo do Brasil por modalidade e evolução temporal...")
    # Pódios oficiais por prova (1 por country_noc + edition_id + event + medal)
    medals_only = merged[merged["is_medal"]].copy()
    event_podiums = medals_only.drop_duplicates(subset=["edition_id", "country_noc", "sport", "event", "medal"])

    bra_medal_sports = (
        event_podiums[event_podiums["country_noc"] == "BRA"]
        .groupby("sport")
        .size()
        .sort_values(ascending=False)
        .index.tolist()
    )
    
    
    sports_summary = []
    for sp in bra_medal_sports:
        sp_all = event_podiums[event_podiums["sport"] == sp]
        sp_bra = sp_all[sp_all["country_noc"] == "BRA"]
        sp_bra_athletes = medals_only[(medals_only["sport"] == sp) & (medals_only["country_noc"] == "BRA")]

        # Ranking de países na modalidade (histórico e era moderna 1992-2020)
        country_rank_all = sp_all.groupby("country_noc").size().sort_values(ascending=False)
        bra_rank_all = int(list(country_rank_all.index).index("BRA") + 1) if "BRA" in country_rank_all.index else None

        sp_mod = sp_all[sp_all["year"] >= 1992]
        country_rank_mod = sp_mod.groupby("country_noc").size().sort_values(ascending=False)
        bra_rank_mod = int(list(country_rank_mod.index).index("BRA") + 1) if "BRA" in country_rank_mod.index else None

        top_rivals = [
            {"noc": noc, "podiums": int(cnt)}
            for noc, cnt in country_rank_mod.head(6).items()
        ]

        # Pódios do Brasil por edição nessa modalidade
        by_year = (
            sp_bra.groupby("year")
            .agg(
                total=("medal", "size"),
                gold=("medal", lambda s: int((s == "Gold").sum())),
                silver=("medal", lambda s: int((s == "Silver").sum())),
                bronze=("medal", lambda s: int((s == "Bronze").sum())),
            )
            .reset_index()
        )
        timeline_sp = [
            {"year": int(r["year"]), "total": int(r["total"]), "gold": int(r["gold"]), "silver": int(r["silver"]), "bronze": int(r["bronze"])}
            for _, r in by_year.sort_values("year").iterrows()
        ]

        is_team = bool(sp_bra_athletes["isTeamSport"].mode().iloc[0]) if len(sp_bra_athletes) else False

        sports_summary.append({
            "sport": sp,
            "sport_pt": SPORT_PT.get(sp, sp),
            "is_team": is_team,
            "bra_podiums": int(len(sp_bra)),
            "bra_gold": int((sp_bra["medal"] == "Gold").sum()),
            "bra_silver": int((sp_bra["medal"] == "Silver").sum()),
            "bra_bronze": int((sp_bra["medal"] == "Bronze").sum()),
            "bra_podiums_modern": int(len(sp_bra[sp_bra["year"] >= 1992])),
            "bra_athlete_medals": int(len(sp_bra_athletes)),
            "world_total_podiums_modern": int(len(sp_mod)),
            "bra_share_modern_pct": round((len(sp_bra[sp_bra["year"] >= 1992]) / max(len(sp_mod), 1)) * 100.0, 2),
            "bra_rank_all": bra_rank_all,
            "bra_rank_modern": bra_rank_mod,
            "top_rivals_modern": top_rivals,
            "timeline": timeline_sp,
        })

    sports_summary.sort(key=lambda x: x["bra_podiums"], reverse=True)
    pd.DataFrame([
        {k: v for k, v in item.items() if k not in ("top_rivals_modern", "timeline")}
        for item in sports_summary
    ]).to_csv(PROCESSED_DIR / "sports_dominance_brazil.csv", index=False)

    # Coletivos vs Individuais do Brasil por década
    bra_podiums_all = event_podiums[event_podiums["country_noc"] == "BRA"].copy()
    bra_podiums_all["sport_type"] = np.where(bra_podiums_all["isTeamSport"], "Coletivo", "Individual")
    team_vs_ind = (
        bra_podiums_all.groupby(["decade", "sport_type"])
        .size()
        .unstack(fill_value=0)
        .reset_index()
    )
    team_vs_ind_list = [
        {
            "decade": int(r["decade"]),
            "coletivo": int(r.get("Coletivo", 0)),
            "individual": int(r.get("Individual", 0)),
        }
        for _, r in team_vs_ind.sort_values("decade").iterrows()
    ]

    # --- E. Análise Biométrica (Scatterplot + Evolução por Década + Radar Biométrico) ---
    print("6. Processando análise biométrica (Brasil vs Mundo por modalidade, sexo e década)...")
    bio_valid = merged.dropna(subset=["height_cm", "weight_kg"]).copy()
    bio_valid["origin"] = np.where(bio_valid["country_noc"] == "BRA", "BRA", "WORLD")

    # Dedup por atleta-edição-esporte priorizando a melhor medalha conquistada (Gold > Silver > Bronze > None)
    medal_priority = {"Gold": 3, "Silver": 2, "Bronze": 1}
    bio_valid["medal_rank"] = bio_valid["medal"].map(medal_priority).fillna(0).astype(int)
    bio_dedup = (
        bio_valid.sort_values(["medal_rank", "event"], ascending=[False, True])
        .drop_duplicates(subset=["athlete_id", "edition_id", "sport"])
        .drop(columns=["medal_rank"])
    )

    # Tendência biométrica por década (Brasil vs Mundo — Geral + por modalidade foco)
    decade_trends = []
    for scope_sport in ["ALL"] + bra_medal_sports:
        sub = bio_dedup if scope_sport == "ALL" else bio_dedup[bio_dedup["sport"] == scope_sport]
        grp = (
            sub.groupby(["decade", "origin", "sex"])
            .agg(
                avg_height=("height_cm", "mean"),
                avg_weight=("weight_kg", "mean"),
                avg_bmi=("bmi", "mean"),
                avg_age=("age", "mean"),
                n=("athlete_id", "size"),
                medalists=("is_medal", "sum"),
            )
            .reset_index()
        )
        # Também agregar ambos os sexos ("ALL")
        grp_all_sex = (
            sub.groupby(["decade", "origin"])
            .agg(
                avg_height=("height_cm", "mean"),
                avg_weight=("weight_kg", "mean"),
                avg_bmi=("bmi", "mean"),
                avg_age=("age", "mean"),
                n=("athlete_id", "size"),
                medalists=("is_medal", "sum"),
            )
            .reset_index()
        )
        grp_all_sex["sex"] = "ALL"

        combined = pd.concat([grp, grp_all_sex], ignore_index=True)
        for _, r in combined.iterrows():
            if int(r["decade"]) < 1920 or int(r["n"]) < 2:
                continue
            decade_trends.append({
                "sport": scope_sport,
                "decade": int(r["decade"]),
                "origin": r["origin"],
                "sex": r["sex"],
                "avg_height": round(float(r["avg_height"]), 1),
                "avg_weight": round(float(r["avg_weight"]), 1),
                "avg_bmi": round(float(r["avg_bmi"]), 1),
                "avg_age": round(float(r["avg_age"]), 1) if pd.notna(r["avg_age"]) else None,
                "n": int(r["n"]),
                "medalists": int(r["medalists"]),
            })

    pd.DataFrame(decade_trends).to_csv(PROCESSED_DIR / "biometrics_by_decade_sport.csv", index=False)

    # Perfil biométrico por modalidade (Medalhistas BRA vs Medalhistas Mundo vs Não-Medalhistas BRA)
    sport_bio_profiles = []
    for sp in bra_medal_sports:
        sub = bio_dedup[bio_dedup["sport"] == sp]
        for label, mask in [
            ("BRA_MEDAL", (sub["origin"] == "BRA") & (sub["is_medal"])),
            ("WORLD_MEDAL", (sub["origin"] == "WORLD") & (sub["is_medal"])),
            ("BRA_ALL", (sub["origin"] == "BRA")),
            ("WORLD_ALL", (sub["origin"] == "WORLD")),
        ]:
            s = sub[mask]
            if len(s) == 0:
                continue
            sport_bio_profiles.append({
                "sport": sp,
                "sport_pt": SPORT_PT.get(sp, sp),
                "cohort": label,
                "avg_height": round(float(s["height_cm"].mean()), 1),
                "std_height": round(float(s["height_cm"].std(ddof=0)), 1),
                "avg_weight": round(float(s["weight_kg"].mean()), 1),
                "std_weight": round(float(s["weight_kg"].std(ddof=0)), 1),
                "avg_bmi": round(float(s["bmi"].mean()), 1),
                "avg_age": round(float(s["age"].mean()), 1) if s["age"].notna().any() else None,
                "n": int(len(s)),
            })

    # Pontos individuais otimizados para o Scatterplot interativo (Altura x Peso):
    # - TODOS os medalhistas brasileiros nas modalidades foco (100% preservados!)
    # - Amostra estratificada de atletas brasileiros não-medalhistas nas modalidades foco
    # - Amostra estratificada de medalhistas estrangeiros nas modalidades foco (reprodutível seed=42)
    rng = np.random.default_rng(42)
    focus_bio = bio_dedup[bio_dedup["sport"].isin(bra_medal_sports)].copy()
    bra_medal_pts = focus_bio[(focus_bio["origin"] == "BRA") & (focus_bio["is_medal"])]
    bra_other_pts = focus_bio[(focus_bio["origin"] == "BRA") & (~focus_bio["is_medal"])]
    if len(bra_other_pts) > 900:
        bra_other_pts = bra_other_pts.sample(n=900, random_state=42)

    # Medalhistas mundiais estratificados por modalidade (até 180 por esporte)
    world_medal_samples = []
    for sp in bra_medal_sports:
        wm = focus_bio[(focus_bio["origin"] == "WORLD") & (focus_bio["is_medal"]) & (focus_bio["sport"] == sp)]
        take = min(len(wm), 170)
        if take > 0:
            world_medal_samples.append(wm.sample(n=take, random_state=42))
    world_medal_pts = pd.concat(world_medal_samples, ignore_index=True)

    scatter_df = pd.concat([bra_medal_pts, bra_other_pts, world_medal_pts], ignore_index=True)
    scatter_points = [
        {
            "n": r["athlete"],
            "c": r["country_noc"],
            "o": r["origin"],
            "sp": r["sport"],
            "sx": "M" if r["sex"] == "Male" else "F",
            "y": int(r["year"]),
            "d": int(r["decade"]),
            "h": round(float(r["height_cm"]), 1),
            "w": round(float(r["weight_kg"]), 1),
            "bmi": round(float(r["bmi"]), 1),
            "age": int(round(float(r["age"]))) if pd.notna(r["age"]) else None,
            "m": r["medal"] if r["is_medal"] else "None",
        }
        for _, r in scatter_df.iterrows()
    ]
    print(f"   - Pontos no Scatterplot biométrico: {len(scatter_points):,} (100% dos medalhistas BRA nas modalidades foco)")

    # --- F. KPIs Globais de Destaque ---
    bra_tally = tally_summer[tally_summer["country_noc"] == "BRA"].sort_values(
        ["gold", "silver", "bronze", "year"], ascending=[False, False, False, False]
    )
    best_row = bra_tally.iloc[0]
    best_city = edition_city_map.get(
        games_summer.loc[games_summer["year"] == int(best_row["year"]), "edition_id"].iloc[0],
        "",
    )

    bra_2020_pop = get_imf_value(imf_ind["LP"], "BRA", 2020)
    bra_2024_pop = get_imf_value(imf_ind["LP"], "BRA", 2024)
    bra_2020_gdp = get_imf_value(imf_ind["NGDPD"], "BRA", 2020)
    bra_2020_gdppc = get_imf_value(imf_ind["NGDPDPC"], "BRA", 2020)

    kpis = {
        "dataset_records": int(len(results)),
        "dataset_athletes": int(len(bio)),
        "summer_editions": int(res_summer["edition_id"].nunique()), # Edições efetivamente realizadas (que possuem resultados registrados)
        "year_range": [int(res_summer["year"].min()), int(res_summer["year"].max())],
        "bra_total_podiums": int(bra_tally["total"].sum()),
        "bra_total_gold": int(bra_tally["gold"].sum()),
        "bra_total_silver": int(bra_tally["silver"].sum()),
        "bra_total_bronze": int(bra_tally["bronze"].sum()),
        "bra_total_athlete_medals": int(merged[(merged["country_noc"] == "BRA") & (merged["is_medal"])].shape[0]),
        "bra_best_edition": {
            "year": int(best_row["year"]),
            "city": best_city,
            "total": int(best_row["total"]),
            "gold": int(best_row["gold"]),
            "rank_gold": int(best_row["rank_gold"])
        },
        "bra_imf_pop_2020_m": round(bra_2020_pop, 2) if bra_2020_pop else None,
        "bra_imf_pop_2024_m": round(bra_2024_pop, 2) if bra_2024_pop else None,
        "bra_imf_gdp_2020_b": round(bra_2020_gdp, 1) if bra_2020_gdp else None,
        "bra_imf_gdppc_2020": round(bra_2020_gdppc, 0) if bra_2020_gdppc else None,
        "imf_countries_integrated": matched_topo
    }

    # --- G. Exportar JSON Final Otimizado para o Front-End ---
    dashboard_payload = {
        "meta": {
            "title": "A Evolução Olímpica do Brasil: 120 Anos de História, Biometria e Demografia",
            "authors": ["Felipe Reges de Albuquerque", "Cauã Nobre Fagundes Moura"],
            "sources": [
                "Olympic Historical Dataset From Olympedia.org (1896–2020)",
                "FMI — World Economic Outlook (IMF DataMapper API v1: LP, NGDPD, NGDPDPC, PPPPC)",
            ],
            "sport_pt": SPORT_PT,
            "focus_sports": bra_medal_sports,
            "control_groups": CONTROL_GROUPS,
        },
        "kpis": kpis,
        "world_series": world_series,
        "timeline_countries": timeline_countries,
        "map_countries": map_countries,
        "sports_summary": sports_summary,
        "team_vs_individual": team_vs_ind_list,
        "decade_trends": decade_trends,
        "sport_bio_profiles": sport_bio_profiles,
        "scatter_points": scatter_points,
    }

    out_json = DOCS_DATA_DIR / "dashboard_data.json"
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(dashboard_payload, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nPipeline concluído! JSON gerado em: {out_json} ({out_json.stat().st_size / 1e6:.2f} MB)")
    print(f"CSVs processados salvos em: {PROCESSED_DIR}")


if __name__ == "__main__":
    main()
