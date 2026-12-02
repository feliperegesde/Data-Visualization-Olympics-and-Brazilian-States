"""
run_pipeline.py
---------------
Executa o pipeline completo de dados:
  1. Download dos dados do Olympedia.org + FMI (WEO API v1) + TopoJSON
  2. Limpeza, tratamento de nulos, cruzamento demográfico/econômico e exportação agregada
"""

import subprocess
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent


def run_step(script_name: str) -> None:
    print(f"\n{'=' * 65}\nExecutando {script_name}...\n{'=' * 65}")
    res = subprocess.run([sys.executable, str(SCRIPTS_DIR / script_name)], check=True)
    if res.returncode != 0:
        sys.exit(res.returncode)


if __name__ == "__main__":
    run_step("01_download_data.py")
    run_step("02_etl_merge_imf.py")
    print("\nPipeline finalizado com sucesso!")
