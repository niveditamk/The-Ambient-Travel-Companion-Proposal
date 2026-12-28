# Quantitative Research Evaluation Report (CPR · CFS · PLG · NRCD)

Results measured directly from executing `POST /api/research/experiments/run` on dataset `ds-eval-v1` (`v1.0.0`, split=`EVALUATION`, 3 canonical disruption scenarios × 2 trials/scenario = 18 total evaluated trials; `experimentId=exp-wxN-NGuAi-`, `seedBase=42`).

## Three-System Quantitative Comparison (Simulated Benchmark Corpus)

| System | Trials | CPR Mean (SD) | CFS % (Feasible) | PLG Mean (Eligible) | Total Recovery Cost (USD) | NRCD vs Reactive Manual | Savings % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `SINGLE_PROMPT_LLM` | 6 | 83.33% (±25.82) | 33.33% (2/6) | 0.00m (0) | \$195.00 | -\$325.00 | 56.21% |
| `STATIC_RULE_BASED` | 6 | 100.00% (±0.00) | 0.00% (0/6) | 0.00m (0) | \$340.00 | -\$180.00 | 36.35% |
| `PROPOSED_ATC` (Google ADK) | 6 | 83.33% (±25.82) | **66.67% (4/6)** | **29.93m (2)** | **\$131.67** | **-\$388.33** | **69.28%** |

## Observed Comparisons
- **PROPOSED_ATC vs SINGLE_PROMPT_LLM**: `+33.34` percentage points gain on Constraint Feasibility Score (`CFS`), `-\$63.33` lower average recovery cost, `+29.93m` proactive inventory confirmation lead time (`0m` on reactive single-prompt LLM).
- **PROPOSED_ATC vs STATIC_RULE_BASED**: `+66.67` percentage points gain on `CFS`, `-\$208.33` lower average recovery cost.
- Separate live LLM verification against local Ollama `gemma2:9b-instruct-q4_0` (`USE_LIVE_LLM_BASELINE=true`, `REQUIRE_LIVE_LLM=true`) confirmed structured Zod-validated itinerary JSON output directly controls `executeSinglePromptBaseline` option selection.
