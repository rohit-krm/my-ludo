# Zap Ludo (4-Player QR WebRTC Multiplayer)

## Folder Structure
- `index.html` — Lobby, QR Scanner/Generator & 15x15 Ludo Board UI
- `styles.css` — Mobile-first board layout, glowing token indicators & animations
- `ludo-engine.js` — Complete 4-player Ludo rules, safe cells, capture logic & AI bot
- `webrtc.js` — Star-topology PeerJS WebRTC (1 Host + up to 3 QR Clients)
- `app.js` — QR scanner/generator, lobby slot controls & board renderer
- `sound.js` — Web Audio API sound effects
- `manifest.json` & `sw.js` — PWA installable offline shell
- `vercel.json` — Manual-only Vercel deployment & security headers

## How to Play (Up to 4 Phones)
1. **Host (Player 1 - Red):** Tap **Create Room (Host)** to generate the Room QR code.
2. **Friends (Players 2, 3, 4 - Green, Yellow, Blue):** Tap **Scan Host QR (Join)** on their phones and scan the Host's QR code.
3. Host can also add **AI Bots** to any empty slot and tap **Start Ludo Match**.
4. Once connected, WebRTC data syncs directly over your local Wi-Fi / Hotspot LAN even if mobile internet drops.
