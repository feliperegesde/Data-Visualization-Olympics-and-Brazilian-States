"""
01_download_data.py
-------------------
Baixa os dados brutos oficiais para o projeto:
  1. Olympic Historical Dataset From Olympedia.org (via repositório oficial de Joseph Cheng)
  2. Dados demográficos e econômicos do FMI (IMF World Economic Outlook - DataMapper API v1):
     - LP: População (milhões)
     - NGDPD: PIB Nominal (US$ bilhões)
     - NGDPDPC: PIB per capita nominal (US$)
     - PPPPC: PIB per capita em Paridade de Poder de Compra (Int$)
  3. Malha cartográfica mundial TopoJSON (world-atlas 110m) para o Mapa Coroplético.
"""

from pathlib import Path
import json
import requests

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_OLYMPEDIA = BASE_DIR / "data" / "raw" / "olympedia"
RAW_IMF = BASE_DIR / "data" / "raw" / "imf"
DOCS_DATA = BASE_DIR / "docs" / "data"

OLYMPEDIA_BASE = "https://raw.githubusercontent.com/josephwccheng/olympedia_web_scraping/main/data"
OLYMPEDIA_FILES = {
    "Olympic_Athlete_Bio.csv": f"{OLYMPEDIA_BASE}/cleaned_data/Olympic_Athlete_Bio.csv",
    "Olympic_Athlete_Event_Results.csv": f"{OLYMPEDIA_BASE}/cleaned_data/Olympic_Athlete_Event_Results.csv",
    "Olympic_Games_Medal_Tally.csv": f"{OLYMPEDIA_BASE}/Olympic_Games_Medal_Tally.csv",
    "Olympics_Country.csv": f"{OLYMPEDIA_BASE}/Olympics_Country.csv",
    "Olympics_Games.csv": f"{OLYMPEDIA_BASE}/cleaned_data/Olympics_Games.csv",
}

IMF_BASE = "https://www.imf.org/external/datamapper/api/v1"
IMF_ENDPOINTS = {
    "imf_countries.json": f"{IMF_BASE}/countries",
    "imf_LP.json": f"{IMF_BASE}/LP",           # População (milhões)
    "imf_NGDPD.json": f"{IMF_BASE}/NGDPD",     # PIB Nominal (US$ bilhões)
    "imf_NGDPDPC.json": f"{IMF_BASE}/NGDPDPC", # PIB per capita nominal (US$)
    "imf_PPPPC.json": f"{IMF_BASE}/PPPPC",     # PIB per capita PPC (Int$)
}

WORLD_TOPOJSON_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"


def download_file(url: str, dest: Path, chunk_size: int = 1024 * 256) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1000:
        print(f"  [OK - já existe] {dest.name} ({dest.stat().st_size / 1e6:.2f} MB)")
        return
    print(f"  [Baixando] {dest.name} ...")
    resp = requests.get(url, stream=True, timeout=120)
    resp.raise_for_status()
    total = 0
    with open(dest, "wb") as f:
        for chunk in resp.iter_content(chunk_size=chunk_size):
            if chunk:
                f.write(chunk)
                total += len(chunk)
    print(f"  [Salvo] {dest.name} ({total / 1e6:.2f} MB)")


def main() -> None:
    print("=== 1. Baixando dataset histórico olímpico (Olympedia.org) ===")
    for filename, url in OLYMPEDIA_FILES.items():
        download_file(url, RAW_OLYMPEDIA / filename)

    print("\n=== 2. Baixando dados demográficos e econômicos do FMI (WEO API v1) ===")
    for filename, url in IMF_ENDPOINTS.items():
        dest = RAW_IMF / filename
        download_file(url, dest)
        # Valida JSON
        with open(dest, "r", encoding="utf-8") as f:
            parsed = json.load(f)
        keys = list(parsed.keys())
        print(f"    -> JSON validado ({filename}): chaves = {keys}")

    print("\n=== 3. Baixando malha mundial TopoJSON (world-atlas) ===")
    download_file(WORLD_TOPOJSON_URL, DOCS_DATA / "countries-110m.json")

    print("\nDownload concluído com sucesso!")


if __name__ == "__main__":
    main()
