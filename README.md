# Zap Ludo v4 (4-Player QR WebRTC Multiplayer)

## Updates in v4
- **Guaranteed Opening Name Screen (`index.html`, `app.js`):** Starts directly on the Name Setup screen (pre-filled if previously saved in `localStorage`) so every player confirms or sets their name before joining or hosting.
- **Full-Color Active Chance Highlight (`styles.css`, `app.js`):**
  - The active player's HUD card illuminates in their team color (Red, Green, Yellow, or Blue) with a pulsing **CHANCE** badge.
  - Their corner yard on the 15×15 board glows, and the bottom dice dock dynamically shifts to match the active player's color with a **YOUR CHANCE** indicator on their own phone.
- **Fair & Frequent-6 Algorithm (`ludo-engine.js`):**
  - **Zero Stuck Players:** When all 4 tokens are in the yard, `6` probability starts at **45%**, jumps to **72%** on the 2nd roll, and is **100% guaranteed on the 3rd roll** if the first two missed.
  - **Catch-Up & Mid-Game Boost:** Players behind on total `6`s receive a **44%** boost, and no player ever goes more than 3 rolls without seeing a `6`.
