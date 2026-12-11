# Zap Ludo v2 (4-Player QR WebRTC Multiplayer)

## Key Updates in v2
- **First-Time Name Setup & Local Cache:** Prompts every player to enter and save their name in `localStorage` on first visit (editable anytime from the home screen badge), showing each player's real name across all 4 devices upon scanning.
- **Reliable Turn Activation Across Devices:** Fixed race conditions where the client's `join-info` packet arrived before the Host's `conn.on('data')` listener attached. Added a `who-are-you` handshake and `YOUR TURN` pulse badge + vibration on the active player's screen.
- **Persistent Device ID Seat Locking:** Every device generates a permanent `ludo_device_id`. If a player disconnects mid-game, their seat and token progress stay locked on the Host. Re-scanning the Host's QR code immediately restores their exact color, tokens, and turn state.
