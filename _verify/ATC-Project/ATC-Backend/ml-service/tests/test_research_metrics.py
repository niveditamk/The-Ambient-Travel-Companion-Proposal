"""Pytest verification of CPR, CFS, PLG, NRCD formulas and 3-system statistical summary."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from app.evaluation.research_metrics import (  # noqa: E402
    compute_cfs,
    compute_cpr,
    compute_nrcd,
    compute_plg_minutes,
)
from main import app  # noqa: E402

client = TestClient(app)


def test_individual_metric_formulas_and_edge_cases() -> None:
    assert compute_cpr(3, 4) == 75.0
    assert compute_cpr(0, 0) == 100.0
    assert compute_cfs(4, 5) == 80.0
    assert compute_cfs(0, 0) == 0.0

    ineligible = compute_plg_minutes(
        official_disruption_ms=1000000,
        inventory_confirmed_ms=900000,
        early_warning_ms=None,
        hold_state="CONFIRMED",
        provider_ref="REF-1",
    )
    assert ineligible["eligible"] is False
    assert ineligible["plg_minutes"] is None

    eligible = compute_plg_minutes(
        official_disruption_ms=3600000,
        inventory_confirmed_ms=1800000,
        early_warning_ms=1200000,
        hold_state="CONFIRMED",
        provider_ref="DUFFEL-CONF-1",
    )
    assert eligible["eligible"] is True
    assert eligible["plg_minutes"] == 30.0

    nrcd = compute_nrcd(340.0, 690.0)
    assert nrcd["net_recovery_cost_delta_usd"] == -350.0
    assert nrcd["cost_savings_pct"] == 50.72

    zero_base = compute_nrcd(120.0, 0.0)
    assert zero_base["cost_savings_pct"] is None


def test_research_evaluate_metrics_endpoint() -> None:
    res = client.post(
        "/research/evaluate-metrics",
        json={
            "trials": [
                {
                    "system_name": "SINGLE_PROMPT_LLM",
                    "unaffected_retained": 1,
                    "total_unaffected": 3,
                    "cfs_feasible": False,
                    "human_correction_required": True,
                    "official_disruption_ms": 3600000,
                    "hold_state": "SEARCHED",
                    "total_recovery_cost_usd": 520.0,
                    "reactive_manual_cost_usd": 690.0,
                },
                {
                    "system_name": "STATIC_RULE_BASED",
                    "unaffected_retained": 2,
                    "total_unaffected": 3,
                    "cfs_feasible": False,
                    "human_correction_required": True,
                    "official_disruption_ms": 3600000,
                    "hold_state": "SEARCHED",
                    "total_recovery_cost_usd": 490.0,
                    "reactive_manual_cost_usd": 690.0,
                },
                {
                    "system_name": "PROPOSED_ATC",
                    "unaffected_retained": 3,
                    "total_unaffected": 3,
                    "cfs_feasible": True,
                    "human_correction_required": False,
                    "official_disruption_ms": 3600000,
                    "inventory_confirmed_ms": 1800000,
                    "early_warning_ms": 1200000,
                    "hold_state": "CONFIRMED",
                    "provider_ref": "SBX-CONF-01",
                    "total_recovery_cost_usd": 340.0,
                    "reactive_manual_cost_usd": 690.0,
                },
            ]
        },
    )
    assert res.status_code == 200
    systems = res.json()["systems"]
    assert systems["PROPOSED_ATC"]["cpr"]["mean"] == 100.0
    assert systems["PROPOSED_ATC"]["cfs_percent"] == 100.0
    assert systems["PROPOSED_ATC"]["plg"]["mean"] == 30.0
    assert systems["PROPOSED_ATC"]["nrcd_delta_usd"]["mean"] == -350.0
    assert systems["SINGLE_PROMPT_LLM"]["plg"]["eligible_count"] == 0
