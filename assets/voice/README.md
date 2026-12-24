# Voices (optional)

The radio works without any audio: lines type out with little radio clicks. Drop
in recordings (TTS Studio is perfect for this) and the game plays them instead.

1. Open `script.json`. Every line has a `file` name, a `speaker` and the `text`.
   254 lines, under 10,000 characters in all.
2. Make an MP3 for any line you like, with exactly that file name, and put it in
   this folder. You don't need all of them.
3. Add its name without `.mp3` to `list.json`, for example:
   `["m0_walk", "m0_ski", "cut-intro-0"]`

A line stays on screen until its recording ends. Mono, 64 kbps is plenty.

| Speaker | How they sound |
|---|---|
| Captain Ines Varga | Dry, tired, kind underneath. Never raises her voice. |
| Wren | Fast, cocky, grinning. Talks like she skis. |
| Bram Oduya | Deep, slow, warm. A big man being gentle. |
| Moth | Quick, a bit breathless, always cold. |
| Old Halley | Old, soft, listening to something you can't hear. |
| Tarn | Quiet. As few words as possible. |
| Warden-Marshal Teodor Kase | Calm, formal, sad. He believes he is right. |
| Sela Morrow | Careful and exact, ashamed, getting braver. |
| Narrator (`cut-…`) | Plain and close, like someone telling it years later. |
