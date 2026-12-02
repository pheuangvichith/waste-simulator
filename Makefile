PY := $(if $(wildcard ds-pipeline/.venv/bin/python),ds-pipeline/.venv/bin/python,python3)

.DEFAULT_GOAL := help
.PHONY: help test run-offline run-v2 run-all bundle drive-zip clean

help:
	@echo "Available targets:"
	@echo "  make test         Run automated unittest suite (offline + Node JS parity)"
	@echo "  make run-offline  Re-run v1.7 offline modeling, stress tests, geo-engine, hardening & bundle"
	@echo "  make run-v2       Run v2.2.0 primary closed-loop dynamic model & export strict JSON report"
	@echo "  make run-all      Full rebuild from World Bank / EU EDGAR raw data through bundle"
	@echo "  make bundle       Build handoff-bundle/ and sic-waste-simulator-handoff.zip"
	@echo "  make drive-zip    Build clean waste-simulator-drive.zip (~55MB, excludes .venv/.git) for Google Drive"
	@echo "  make clean        Remove generated gitignored handoff-bundle/ and .zip archives"

test:
	$(PY) -m unittest discover -s tests -v

run-offline:
	$(PY) ds-pipeline/scripts/02_train_and_export.py
	$(PY) ds-pipeline/scripts/03_stress_test_volatility.py
	$(PY) ds-pipeline/scripts/06_run_geo_climate_engine.py
	$(PY) ds-pipeline/scripts/07_scientific_hardening.py
	$(PY) ds-pipeline/scripts/08_export_handoff_bundle.py

run-v2:
	PYTHONPATH=ds-pipeline $(PY) -m waste_model --all-scenarios --validate-126 --compare-climate-126 --compare-spinup-126 --triangulate-lao --sensitivity --global-10-cities --export-json ds-pipeline/data/processed/waste_model_v2_report.json

run-all:
	$(PY) ds-pipeline/scripts/00_fetch_raw_data.py
	$(PY) ds-pipeline/scripts/01_data_gate_audit.py
	$(PY) ds-pipeline/scripts/01_prepare_data.py
	$(PY) ds-pipeline/scripts/02_train_and_export.py
	$(PY) ds-pipeline/scripts/03_stress_test_volatility.py
	$(PY) ds-pipeline/scripts/05_entropy_and_stochastic_math.py
	$(PY) ds-pipeline/scripts/06_run_geo_climate_engine.py
	$(PY) ds-pipeline/scripts/07_scientific_hardening.py
	$(PY) ds-pipeline/scripts/08_export_handoff_bundle.py

bundle:
	$(PY) ds-pipeline/scripts/08_export_handoff_bundle.py

drive-zip:
	@rm -f waste-simulator-drive.zip
	@$(PY) -c 'import os, zipfile; from pathlib import Path; root=Path("."); excl={".git",".venv","node_modules","__pycache__","handoff-bundle",".ipynb_checkpoints","dist",".vite"}; zf=zipfile.ZipFile("waste-simulator-drive.zip","w",zipfile.ZIP_DEFLATED,compresslevel=6); [zf.write(p, Path("waste-simulator")/p) for p in sorted(root.rglob("*")) if p.is_file() and not (set(p.parts)&excl) and not p.name.endswith((".zip",".pyc",".pyo",".part",".DS_Store")) or (p.is_file() and p.parts[:4]==("ds-pipeline","data","raw","edgar_jrc") and p.suffix==".zip")]; zf.close(); print("[OK] Built waste-simulator-drive.zip:", Path("waste-simulator-drive.zip").stat().st_size, "bytes")'

clean:
	rm -rf handoff-bundle sic-waste-simulator-handoff.zip waste-simulator-drive.zip
