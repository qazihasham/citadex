# Golden set

The grounding eval's committed papers (`docs/GROUNDING.md` › Eval). Each paper has a `<name>.claims.json`: true claims, each with an exact quote and its page, plus questions with the claims that answer them. Drafted by Claude on 2026-11-09; every quote was checked by script against its page text. `REVIEW.md` is the spot-check sheet. On 2026-11-09 the owner delegated the hand check to Claude, who read 22 of the 60 claims against their full quotes (every third claim per paper, plus the ones touching the issues below) and found each fully supported.

## Papers and credit (all CC BY)

- `sensors-24-05045.pdf`: Ferrara, E. "Large Language Models for Wearable Sensor-Based Human Activity Recognition, Health Monitoring, and Behavioral Modeling: A Survey of Early Trends, Datasets, and Challenges." *Sensors* 24 (2024) 5045. CC BY 4.0.
- `bioengineering-13-00120.pdf`: Yu and Masum. "HybridSense-LLM: A Structured Multimodal Framework for Large-Language-Model–Based Wellness Prediction from Wearable Sensors with Contextual Self-Reports." *Bioengineering* 13 (2026) 120. CC BY.
- `fbioe-13-1659002.pdf`: Almadhor et al. "A cross-domain framework for emotion and stress detection using WESAD, SCIENTISST-MOVE, and DREAMER datasets." *Frontiers in Bioengineering and Biotechnology* 13 (2025) 1659002. CC BY.

## Known issues in the papers

- The bioengineering paper contradicts itself: 16 vs 12 PMData participants (p5, p15); readiness scores (p11 vs Table 9, p15); the best prompting strategy for stress (p1 vs p11). Claims avoid the contested numbers; c02 and c13 each follow their own quote and are not paired in one question.
- The Frontiers paper says "16 classes" for a 4-class report and mixes % with fractions for WESAD training accuracy; claims avoid both.

## Text extraction note

pdfium marks every line-break hyphen with U+FFFE, whether or not the hyphen belongs to the word ("pre￾processing", "1D￾CNN"). Citation matching must tolerate whitespace and line-break hyphens the same way the claim check does.
