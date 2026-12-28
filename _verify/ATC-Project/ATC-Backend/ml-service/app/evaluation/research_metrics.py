"""Independent Python verification & statistical aggregation for the four ATC research metrics:
CPR (Commitment Preservation Rate), CFS (Constraint Feasibility Score),
PLG (Proactive Lead-Time Gain), and NRCD (Net Recovery Cost Delta).
"""
from __future__ import annotations

import math
from typing import Any


def compute_cpr(unaffected_retained: int, total_unaffected: int) -> float:
    if unaffected_retained < 0 or total_unaffected < 0:
        raise ValueError("CPR counts cannot be negative")
    if unaffected_retained > total_unaffected:
        raise ValueError(
            f"unaffected_retained ({unaffected_retained}) cannot exceed total_unaffected ({total_unaffected})"
        )
    if total_unaffected == 0:
        return 100.0
    return min(100.0, max(0.0, round((unaffected_retained / total_unaffected) * 100.0, 2)))


def compute_cfs(feasible_without_correction: int, total_evaluated: int) -> float:
    if feasible_without_correction < 0 or total_evaluated < 0:
        raise ValueError("CFS counts cannot be negative")
    if feasible_without_correction > total_evaluated:
        raise ValueError(
            f"feasible_without_correction ({feasible_without_correction}) cannot exceed total_evaluated ({total_evaluated})"
        )
    if total_evaluated == 0:
        return 0.0
    return min(100.0, max(0.0, round((feasible_without_correction / total_evaluated) * 100.0, 2)))


def compute_plg_minutes(
    official_disruption_ms: int,
    inventory_confirmed_ms: int | None,
    early_warning_ms: int | None,
    hold_state: str,
    provider_ref: str | None,
    inventory_searched_ms: int | None = None,
    ai_detected_ms: int | None = None,
    availability_verified_ms: int | None = None,
    inventory_hold_ms: int | None = None,
) -> dict[str, Any]:
    if not early_warning_ms or early_warning_ms >= official_disruption_ms:
        return {"eligible": False, "plg_minutes": None, "reason": "No valid early warning before official disruption"}
    if hold_state != "CONFIRMED" or not inventory_confirmed_ms or not (provider_ref and provider_ref.strip()):
        return {"eligible": False, "plg_minutes": None, "reason": f"Hold state {hold_state} is not a confirmed booking"}
    if ai_detected_ms is not None and ai_detected_ms < early_warning_ms:
        return {"eligible": False, "plg_minutes": None, "reason": "Invalid timeline: AI detection precedes early warning"}
    if inventory_searched_ms is not None:
        floor = ai_detected_ms if ai_detected_ms is not None else early_warning_ms
        if inventory_searched_ms < floor:
            return {"eligible": False, "plg_minutes": None, "reason": "Invalid timeline: search precedes detection"}
        if availability_verified_ms is not None and availability_verified_ms < inventory_searched_ms:
            return {"eligible": False, "plg_minutes": None, "reason": "Invalid timeline: verification precedes search"}
        hold_floor = availability_verified_ms if availability_verified_ms is not None else inventory_searched_ms
        if inventory_hold_ms is not None and inventory_hold_ms < hold_floor:
            return {"eligible": False, "plg_minutes": None, "reason": "Invalid timeline: hold precedes search/verification"}
    confirm_floor = inventory_hold_ms or availability_verified_ms or inventory_searched_ms or early_warning_ms
    if inventory_confirmed_ms < confirm_floor or inventory_confirmed_ms < early_warning_ms:
        return {"eligible": False, "plg_minutes": None, "reason": "Invalid timeline: confirmation precedes required steps"}
    if inventory_confirmed_ms >= official_disruption_ms:
        return {"eligible": False, "plg_minutes": None, "reason": "Confirmation occurred at or after official disruption"}
    return {
        "eligible": True,
        "plg_minutes": round((official_disruption_ms - inventory_confirmed_ms) / 60000.0, 2),
        "reason": None,
    }


def compute_nrcd(atc_cost_usd: float, reactive_manual_cost_usd: float) -> dict[str, float | None]:
    if atc_cost_usd < 0 or reactive_manual_cost_usd < 0:
        raise ValueError("NRCD costs cannot be negative")
    delta = round(atc_cost_usd - reactive_manual_cost_usd, 2)
    if reactive_manual_cost_usd <= 0:
        return {"net_recovery_cost_delta_usd": delta, "cost_savings_pct": None}
    savings_pct = round(((reactive_manual_cost_usd - atc_cost_usd) / reactive_manual_cost_usd) * 100.0, 2)
    return {"net_recovery_cost_delta_usd": delta, "cost_savings_pct": savings_pct}


def summarize_distribution(values: list[float]) -> dict[str, float | int]:
    if not values:
        return {"count": 0, "mean": 0.0, "std_dev": 0.0, "ci95_half_width": 0.0, "min": 0.0, "max": 0.0}
    n = len(values)
    mean = sum(values) / n
    variance = sum((v - mean) ** 2 for v in values) / (n - 1) if n > 1 else 0.0
    std_dev = math.sqrt(variance)
    ci95 = 1.96 * (std_dev / math.sqrt(n)) if n > 1 else 0.0
    return {
        "count": n,
        "mean": round(mean, 2),
        "std_dev": round(std_dev, 2),
        "ci95_half_width": round(ci95, 2),
        "min": round(min(values), 2),
        "max": round(max(values), 2),
    }
