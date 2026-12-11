# Zap Ludo Royal v5 (4-Player QR WebRTC Multiplayer)

## Key Upgrades in v5
- **Ludo King Royal Theme & 3D Pip Dice (`styles.css`, `app.js`):** Replaced tiny text dice emojis with a 3D glossy pip dice that tumbles visually on every roll and displays a bold numeric badge (`1`–`6`) right next to the dice.
- **Step-by-Step One-by-One Pawn Movement (`ludo-engine.js`):** Pawns hop square-by-square (`155ms` per cell) with crisp wooden tap audio (`sound.js`) synced live across all connected phones.
- **Mandatory Starting Name Gate (`index.html`, `app.js`):** Every player sees the **Apna Naam Likhein** screen first upon opening the app (pre-filled if saved earlier in `localStorage`).
- **Host Command Controls (`index.html`, `ludo-engine.js`, `app.js`):** Top-right hamburger menu includes Sound toggle, **Skip Stuck Player's Turn**, **Manage / Remove Players** (anytime mid-game so an AFK/offline player never blocks the match), and **Exit Game**, while the **QR** button remains easily accessible in the header.
