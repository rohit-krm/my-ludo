# Zap Ludo v3 (4-Player QR WebRTC Multiplayer)

## Key Updates in v3
- **Smart Frequent-6 Dice Engine (`ludo-engine.js`):**
  - **Fast Opening Boost:** When all 4 tokens are inside the yard, probability of rolling a `6` is boosted to **~46%**, and if 2 consecutive rolls miss, the **3rd roll guarantees a `6`** so players open quickly.
  - **Active Play Frequency:** During normal gameplay, `6` probability is **~30%** (with a pity guarantee after 4 dry rolls), while still respecting the 3-consecutive-6s forfeit rule.
- **Snappier UI & Animations (`styles.css`, `app.js`, `sound.js`):** Faster dice shake (240ms), snappy turn handoffs, token pop-in animations, and celebratory sound + pulse when rolling a `6`.
