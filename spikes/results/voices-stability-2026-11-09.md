# VibeVoice stability sweep · 2026-11-09

Listen to the first minute of each render.

| File | Hosts | Voices | Variant | Settings | RTF | Peak VRAM | Cracking / blending (none, some, a lot) |
| --- | ---: | --- | --- | --- | ---: | ---: | --- |
| C:\Citadex\spike-work\voices\stability\2host-2min-base.wav | 2 | Theo, Maya | base | steps=20, guidance=1.3, greedy, seed=7 | 0.2965835307835821 | 9277 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-steps40.wav | 2 | Theo, Maya | steps40 | steps=40, guidance=1.3, greedy, seed=7 | 0.3843943609449761 | 9452 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-cfg2.wav | 2 | Theo, Maya | cfg2 | steps=20, guidance=2.0, greedy, seed=7 | 0.2995535872020075 | 9320 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-sample.wav | 2 | Theo, Maya | sample | steps=20, guidance=1.3, sample, temperature=0.9, top_p=0.95, seed=7 | 0.28813581734317334 | 9558 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-trim10.wav | 2 | Theo, Maya | trim10 | steps=20, guidance=1.3, greedy, seed=7, reference clips=10 s | 0.29146554233621774 | 7572 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-base.wav | 4 | Theo, Maya, Ethan, Isla | base | steps=20, guidance=1.3, greedy, seed=7 | 0.28874508360389617 | 11624 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-steps40.wav | 4 | Theo, Maya, Ethan, Isla | steps40 | steps=40, guidance=1.3, greedy, seed=7 | 0.373569102762431 | 8435 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-cfg2.wav | 4 | Theo, Maya, Ethan, Isla | cfg2 | steps=20, guidance=2.0, greedy, seed=7 | 0.29527348312710944 | 11607 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-sample.wav | 4 | Theo, Maya, Ethan, Isla | sample | steps=20, guidance=1.3, sample, temperature=0.9, top_p=0.95, seed=7 | 0.30037775303867403 | 8745 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-trim10.wav | 4 | Theo, Maya, Ethan, Isla | trim10 | steps=20, guidance=1.3, greedy, seed=7, reference clips=10 s | 0.2872861590909094 | 6570 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo.wav | 2 | Theo, Maya | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 0.6173458646853147 | 8584 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-sample.wav | 2 | Theo, Maya | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.39087183461538466 | 8560 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-combo.wav | 4 | Theo, Maya, Ethan, Isla | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 0.38829735514285707 | 8010 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-combo-sample.wav | 4 | Theo, Maya, Ethan, Isla | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.39177463003355695 | 6405 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-prov.wav | 2 | Maya, Theo | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 0.39228950999999995 | 5360 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-sample-prov.wav | 2 | Maya, Theo | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.3916734882133995 | 8559 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-q6.wav | 2 | Theo, Maya | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 1.43325876984127 | 11515 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-sample-q6.wav | 2 | Theo, Maya | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.9430139900793649 | 11466 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-combo-q6.wav | 4 | Theo, Maya, Ethan, Isla | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 0.9620905418632075 | 11618 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-combo-sample-q6.wav | 4 | Theo, Maya, Ethan, Isla | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.9503252781398106 | 11580 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-q5.wav | 2 | Theo, Maya | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 1.3224169682591627 | 11533 MiB |  |
| C:\Citadex\spike-work\voices\stability\2host-2min-combo-sample-q5.wav | 2 | Theo, Maya | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.9345430804749338 | 11547 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-combo-q5.wav | 4 | Theo, Maya, Ethan, Isla | combo | steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s | 0.9229846473529413 | 11599 MiB |  |
| C:\Citadex\spike-work\voices\stability\4host-2min-combo-sample-q5.wav | 4 | Theo, Maya, Ethan, Isla | combo-sample | steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s | 0.9225438173758866 | 11599 MiB |  |
