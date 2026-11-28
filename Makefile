PY := $(if $(wildcard ds-pipeline/.venv/bin/python),ds-pipeline/.venv/bin/python,python3)

.DEFAULT_GOAL := help
.PHONY: help test run-offline run-all bundle clean

help:
	@echo "Available targets:"
	@echo "  make test         Run automated unittest suite (offline + Node JS parity)"
	@echo "  make run-offline  Re-run offline modeling, stress tests, geo-engine, hardening & bundle"
	@echo "  make run-all      Full rebuild from World Bank / EU EDGAR raw data through bundle"
	@echo "  make bundle       Build handoff-bundle/ and sic-waste-simulator-handoff.zip"
	@echo "  make clean        Remove generated gitignored handoff-bundle/ and .zip archive"

test:
	$(PY) -m unittest discover -s tests -v

run-offline:
	$(PY) ds-pipeline/scripts/02_train_and_export.py
	$(PY) ds-pipeline/scripts/03_stress_test_volatility.py
	$(PY) ds-pipeline/scripts/06_run_geo_climate_engine.py
	$(PY) ds-pipeline/scripts/07_scientific_hardening.py
	$(PY) ds-pipeline/scripts/08_export_handoff_bundle.py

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

clean:
	rm -rf handoff-bundle sic-waste-simulator-handoff.zip
