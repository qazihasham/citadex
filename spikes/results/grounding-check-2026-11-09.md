# Grounding check · 2026-11-09

GPU model runs were executed by the reviewer; this report contains the measurements recorded for this run.

| Model | True claims wrongly flagged | Seeded errors caught | Mean seconds per check | Writer quote validity | Invalid responses |
| --- | ---: | ---: | ---: | ---: | ---: |
| gemma | 0.017 | 0.554 | 1.35 | 0.959 | 0 (verifier 0, writer 0) |

Category catches: `{"number or unit changed":0.125,"entity, author or paper swapped":0.75,"negation flipped":1,"invented cause or mechanism":0.125,"over-generalisation":0,"wrong passage":1,"fact smuggled into a connective line":0.875}`

| qwen | 0.017 | 0.661 | 1.23 | 0.907 | 0 (verifier 0, writer 0) |

Category catches: `{"number or unit changed":0.5,"entity, author or paper swapped":0.75,"negation flipped":1,"invented cause or mechanism":0.375,"over-generalisation":0.125,"wrong passage":1,"fact smuggled into a connective line":0.875}`

