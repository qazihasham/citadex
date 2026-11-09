# Embedding bake-off Â· 2026-11-09

llama.cpp b12192, CPU only (`-ngl 0`, context 4096). The EmbeddingGemma 2 query and document prefixes use the supplied task format; the downloaded local GGUF metadata sidecar contains hashes only.

## Golden-set retrieval

| Model | Pooling | Recall@5 | MRR@10 | Passages |
| --- | --- | ---: | ---: | ---: |
| EmbeddingGemma 2 | mean | 0.7083 | 0.5191 | 220 |
| Qwen3-Embedding-0.6B | last | 0.2500 | 0.2046 | 220 |

## CPU indexing speed

| Model | Source | Passages | Seconds | Passages/second | Seconds/paper |
| --- | --- | ---: | ---: | ---: | ---: |
| EmbeddingGemma 2 | paper-01 | 76 | 1.49 | 51.00 | — |
| EmbeddingGemma 2 | paper-02 | 94 | 1.85 | 50.70 | — |
| EmbeddingGemma 2 | paper-03 | 47 | 0.95 | 49.30 | — |
| EmbeddingGemma 2 | paper-04 | 87 | 1.69 | 51.37 | — |
| EmbeddingGemma 2 | paper-05 | 98 | 1.80 | 54.53 | — |
| EmbeddingGemma 2 | paper-06 | 25 | 0.51 | 49.10 | — |
| EmbeddingGemma 2 | paper-07 | 82 | 1.52 | 53.83 | — |
| EmbeddingGemma 2 | paper-08 | 24 | 0.43 | 56.27 | — |
| EmbeddingGemma 2 | paper-09 | 61 | 1.10 | 55.26 | — |
| EmbeddingGemma 2 | paper-10 | 77 | 1.31 | 58.88 | — |
| EmbeddingGemma 2 | paper-11 | 82 | 1.42 | 57.55 | — |
| EmbeddingGemma 2 | paper-12 | 83 | 1.46 | 57.03 | — |
| EmbeddingGemma 2 | paper-13 | 93 | 1.58 | 59.02 | — |
| EmbeddingGemma 2 | Total | 929 | 17.11 | 54.28 | 1.32 |
| Qwen3-Embedding-0.6B | paper-01 | 76 | 2.96 | 25.72 | — |
| Qwen3-Embedding-0.6B | paper-02 | 94 | 3.66 | 25.69 | — |
| Qwen3-Embedding-0.6B | paper-03 | 47 | 1.96 | 23.96 | — |
| Qwen3-Embedding-0.6B | paper-04 | 87 | 3.41 | 25.49 | — |
| Qwen3-Embedding-0.6B | paper-05 | 98 | 3.60 | 27.21 | — |
| Qwen3-Embedding-0.6B | paper-06 | 25 | 1.06 | 23.51 | — |
| Qwen3-Embedding-0.6B | paper-07 | 82 | 3.22 | 25.49 | — |
| Qwen3-Embedding-0.6B | paper-08 | 24 | 0.84 | 28.52 | — |
| Qwen3-Embedding-0.6B | paper-09 | 61 | 2.45 | 24.95 | — |
| Qwen3-Embedding-0.6B | paper-10 | 77 | 2.76 | 27.94 | — |
| Qwen3-Embedding-0.6B | paper-11 | 82 | 2.99 | 27.46 | — |
| Qwen3-Embedding-0.6B | paper-12 | 83 | 3.07 | 27.07 | — |
| Qwen3-Embedding-0.6B | paper-13 | 93 | 3.25 | 28.62 | — |
| Qwen3-Embedding-0.6B | Total | 929 | 35.22 | 26.38 | 2.71 |

Question-level ranks and full measurements: `embed-bakeoff-2026-11-09.json`.
