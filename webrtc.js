/**
 * webrtc.js — 4-Player Star-Topology WebRTC (1 Host + Up to 3 Clients via QR)
 */
const MAX_ROOM_PLAYERS = 4;

let peer = null;
let role = 'offline'; // 'host' | 'client' | 'offline'
let hostPeerId = null;

// Host maintains up to 3 active client DataConnections
const clientConnections = new Map(); // peerId -> DataConnection

// Client maintains 1 DataConnection to Host
let hostConn = null;
let reconnectTimer = null;

function isHostOrLocal() {
    return role === 'host' || role === 'offline';
}

function getMySeatIndex() {
    if (role === 'offline') return gameState.turn;
    return gameState.players.findIndex(p => p.peerId === myPeerId);
}

function bootHostNetwork() {
    destroyNetwork();
    role = 'host';
    hostPeerId = myPeerId;

    // Assign Host to Red (Slot 0)
    gameState = createInitialGameState();
    gameState.players[0] = {
        color: 'red',
        name: myDeviceName,
        peerId: myPeerId,
        type: 'human',
        tokens: [-1, -1, -1, -1]
    };

    updateLobbyStatus('Creating room...', 'yellow');
    renderLobbyUI();

    if (typeof Peer === 'undefined') {
        updateLobbyStatus('PeerJS library missing', 'red');
        return;
    }

    peer = new Peer(myPeerId, {
        debug: 0,
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        }
    });

    peer.on('open', (id) => {
        generateQR(id, 'qrcode-container');
        generateQR(id, 'modal-qrcode-container');
        const codeEl = document.getElementById('room-code-text');
        if (codeEl) codeEl.innerText = `Room ID: ${id}`;
        updateLobbyStatus('Room Ready • Up to 3 friends can scan QR', 'green');
        renderLobbyUI();
    });

    peer.on('connection', (incomingConn) => {
        handleIncomingClient(incomingConn);
    });

    peer.on('disconnected', () => {
        if (peer && !peer.destroyed) {
            updateLobbyStatus('Signaling disconnected • Local peers stay active', 'yellow');
            try { peer.reconnect(); } catch (e) {}
        }
    });

    peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
            myPeerId = 'ludo-' + Math.random().toString(36).substring(2, 9);
            localStorage.setItem('ludo_my_peer_id', myPeerId);
            setTimeout(bootHostNetwork, 500);
        }
    });
}

function handleIncomingClient(conn) {
    const setupClient = () => {
        // Check if this peer already has a seat (reconnecting player)
        const existingSlot = gameState.players.findIndex(p => p.peerId === conn.peer);

        if (existingSlot === -1) {
            // Find next open seat (1: Green, 2: Yellow, 3: Blue)
            const openSlot = gameState.players.findIndex((p, idx) => idx > 0 && p.type === 'off');
            if (openSlot === -1 || clientConnections.size >= MAX_ROOM_PLAYERS - 1) {
                conn.send({ type: 'room-full' });
                setTimeout(() => conn.close(), 300);
                return;
            }
            gameState.players[openSlot] = {
                color: COLORS[openSlot],
                name: 'Player ' + (openSlot + 1),
                peerId: conn.peer,
                type: 'human',
                tokens: [-1, -1, -1, -1]
            };
        }

        clientConnections.set(conn.peer, conn);
        broadcastRoomState();
    };

    if (conn.open) setupClient();
    else conn.on('open', setupClient);

    conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;

        if (data.type === 'join-info') {
            const slot = gameState.players.findIndex(p => p.peerId === conn.peer);
            if (slot !== -1 && data.deviceName) {
                gameState.players[slot].name = String(data.deviceName).slice(0, 18);
                showToast(`${gameState.players[slot].name} joined (${COLOR_LABELS[slot]})`);
                broadcastRoomState();
            }
            return;
        }

        // Client requested a dice roll
        if (data.type === 'req-roll') {
            const seatIdx = gameState.players.findIndex(p => p.peerId === conn.peer);
            if (seatIdx !== -1 && gameState.turn === seatIdx && !gameState.hasRolled) {
                animateDiceAndRoll(seatIdx);
            }
            return;
        }

        // Client requested a token move
        if (data.type === 'req-move') {
            const seatIdx = gameState.players.findIndex(p => p.peerId === conn.peer);
            if (seatIdx !== -1 && gameState.turn === seatIdx && gameState.hasRolled) {
                executeMoveToken(seatIdx, data.tokenIdx);
            }
            return;
        }
    });

    conn.on('close', () => {
        clientConnections.delete(conn.peer);
        const slot = gameState.players.findIndex(p => p.peerId === conn.peer);
        if (slot !== -1) {
            const leftName = gameState.players[slot].name;
            if (!gameState.started) {
                // Free up the seat if in lobby
                gameState.players[slot] = {
                    color: COLORS[slot],
                    name: COLOR_LABELS[slot],
                    peerId: null,
                    type: 'off',
                    tokens: [-1, -1, -1, -1]
                };
            }
            showToast(`${leftName} disconnected`);
            broadcastRoomState();
        }
    });
}

function bootClientNetwork(targetHostId) {
    destroyNetwork();
    role = 'client';
    hostPeerId = targetHostId;

    updateLobbyStatus('Connecting to Host...', 'yellow');
    renderLobbyUI();

    peer = new Peer(myPeerId, {
        debug: 0,
        config: {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        }
    });

    peer.on('open', () => {
        connectToHost();
        if (reconnectTimer) clearInterval(reconnectTimer);
        reconnectTimer = setInterval(() => {
            if (role === 'client' && (!hostConn || !hostConn.open)) {
                connectToHost();
            }
        }, 3000);
    });

    peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
            myPeerId = 'ludo-' + Math.random().toString(36).substring(2, 9);
            localStorage.setItem('ludo_my_peer_id', myPeerId);
            setTimeout(() => bootClientNetwork(targetHostId), 500);
        } else if (err.type === 'peer-unavailable') {
            updateLobbyStatus('Host offline or unreachable', 'yellow');
        }
    });
}

function connectToHost() {
    if (!peer || peer.destroyed || !peer.open || !hostPeerId) return;
    if (hostConn && hostConn.open) return;

    const conn = peer.connect(hostPeerId, { reliable: true });
    hostConn = conn;

    conn.on('open', () => {
        updateLobbyStatus('Connected to Host!', 'green');
        conn.send({ type: 'join-info', deviceName: myDeviceName, peerId: myPeerId });
    });

    conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;

        if (data.type === 'room-full') {
            showToast('Room is full (4/4 players)');
            leaveRoom();
            return;
        }

        if (data.type === 'sync-state') {
            const wasStarted = gameState.started;
            gameState = data.state;

            if (data.soundEvent) {
                playSound(data.soundEvent);
            }

            if (gameState.started || gameState.winners.length > 0) {
                if (!wasStarted) showGameScreen();
                renderGameUI();
            } else {
                showLobbyScreen();
                renderLobbyUI();
            }
        }
    });

    conn.on('close', () => {
        updateLobbyStatus('Disconnected from Host • Reconnecting...', 'yellow');
        const dot = document.getElementById('game-conn-dot');
        if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0';
    });
}

function broadcastRoomState(soundEvent = null) {
    if (role === 'host') {
        const payload = {
            type: 'sync-state',
            state: gameState,
            soundEvent: soundEvent
        };
        clientConnections.forEach((conn) => {
            if (conn && conn.open) {
                try { conn.send(payload); } catch (e) {}
            }
        });
    }

    if (soundEvent) playSound(soundEvent);

    if (gameState.started || gameState.winners.length > 0) {
        renderGameUI();
    } else {
        renderLobbyUI();
    }
}

function syncAndRenderGame(soundEvent = null) {
    broadcastRoomState(soundEvent);
}

function sendActionToHost(payload) {
    if (role === 'client' && hostConn && hostConn.open) {
        hostConn.send(payload);
    }
}

function destroyNetwork() {
    if (reconnectTimer) {
        clearInterval(reconnectTimer);
        reconnectTimer = null;
    }
    clientConnections.forEach(c => { try { c.close(); } catch (e) {} });
    clientConnections.clear();
    if (hostConn) {
        try { hostConn.close(); } catch (e) {}
        hostConn = null;
    }
    if (peer) {
        try { peer.destroy(); } catch (e) {}
        peer = null;
    }
}
