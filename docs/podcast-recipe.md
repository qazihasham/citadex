# Podcast recipe (Deep Dive Audio)

The settings the owner approved on 2026-11-11 ("perfect … a great balance"), with the gaps between Hosts made slightly shorter afterwards. Git tag `podcast-recipe-2026-11-11` freezes the code that holds this recipe. To bring it back later, compare or restore the files below from that tag.

## Where it lives

| Step | File | What it does |
| --- | --- | --- |
| Claim ledger | `app/src/main/deep-dive-job.ts` › stage `ledger` | LLM lists up to 12 short claims per batch of passages, each with a passage id and an exact quote. Temperature 0. |
| Script | `app/src/main/deep-dive-job.ts` › stage `script` | LLM writes the conversation section by section from the claims. Temperature 0.7, JSON schema output. |
| Checking | `app/src/main/deep-dive-job.ts` › stage `grounding` | Every factual Unit is checked against its quotes (`docs/GROUNDING.md`). |
| Delivery | `app/src/main/deep-dive-delivery.ts` | Adds spoken fillers and picks the pauses between Hosts. |
| Voices | `app/src/main/higgs.ts`, `app/resources/voices/catalogue.json` | Higgs Audio v3 4B Q8_0 on audio.cpp voices each Host from a reference clip. |

## Script prompt, in short

- Hosts take short turns of 1–3 sentences, alternating, with the other Host reacting or asking before the next fact. At least one turn per 45 target words; no Host takes two turns in a row.
- Hosts call each other by Voice name and never say their own name. Each Host gets its Role's instructions.
- Factual Units say only what their claims say. Connective Units are short reactions or questions (at most ~15 words, e.g. "Wait, how does that work?") that add no information.
- An optional focus ("The listener wants the episode to focus on …") steers both the claims and the script.
- "Welcome to Citadex." and "Thanks for listening." are added after checking.
- Length: 125 spoken words a minute, planned for 85% of the script surviving the checks.

## Delivery

| Setting | Value |
| --- | --- |
| Openers | "So,", "Well,", "Hmm,", "Um,", "Uh,", "Right, so", "Let's see, so", "I mean,", "You know," |
| Opener rate | about 1 turn in 6; never the first or last turn, never two turns in a row, no repeat within 6 turns |
| Mid-turn "uh," / "um," | about 1 turn in 10 (turns with 2+ Units) |
| Gap between Hosts | 0.15–0.35 s (was 0.20–0.45 in the approved episode) |
| Gap after a question | 0.30–0.50 s (was 0.35–0.60) |
| Longer pause | about 1 gap in 8, 0.60–0.85 s (was 0.70–1.00); never two in a row |
| Never | laughter or sound words ("haha", "hehe"): an earlier test sounded forced |

Fillers go into the spoken audio only. The transcript, the citations and the verification report keep the clean text. Choices are seeded from the job id, so a resumed job sounds the same.

## Voices and Line-up

Default Line-up: Ryan (Host 1), Lauren (Host 2), Siren (Host 3), Jarnathan (Host 4). The approved episode used Ryan and Lauren, 5 minutes.
