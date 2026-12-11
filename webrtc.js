/**
 * webrtc.js — 4-Player Star-Topology WebRTC with Device-ID Seat Locking & Instant Reconnect Resume
 */
const MAX_ROOM_PLAYERS = 4;

let peer = null;
let role = 'offline'; // 'host' | 'client' | 'offline'
let hostPeerId = null;

// Host maps: deviceId -> DataConnection, and peerId -> deviceId
const deviceConnections = new Map(); // deviceId -> DataConnection
const peerToDeviceMap = new Map();   // peerId -> deviceId

// Client maintains 1 DataConnection to Host
let hostConn = null;
let reconnectTimer = null;

function isHostOrLocal() {
    return role === 'host' || role === 'offline';
}

function getMySeatIndex() {
    if (role === 'offline') return gameState.turn;
    // Match primarily by persistent Device ID so reconnects always keep the exact same seat
    let idx = gameState.players.findIndex(p => p.deviceId && p.deviceId === myDeviceId);
    if (idx === -1) {
        idx = gameState.players.findIndex(p => p.peerId && p.peerId === myPeerId);
    }
    return idx;
}

function bootHostNetwork() {
    destroyNetwork();
    role = 'host';
    hostPeerId = myPeerId;

    gameState = createInitialGameState();
    gameState.players[0] = {
        color: 'red',
        name: myDeviceName,
        deviceId: myDeviceId,
        peerId: myPeerId,
        online: true,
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
        hostPeerId = id;
        generateQR(id, 'qrcode-container');
        generateQR(id, 'modal-qrcode-container');
        const codeEl = document.getElementById('room-code-text');
        if (codeEl) codeEl.innerText = `Room ID: ${id}`;
        updateLobbyStatus('Room Ready • Friends can scan QR', 'green');
        renderLobbyUI();
    });

    peer.on('connection', (incomingConn) => {
        handleIncomingClient(incomingConn);
    });

    peer.on('disconnected', () => {
        if (peer && !peer.destroyed) {
            updateLobbyStatus('Signaling offline • Local hotspot active', 'yellow');
            try { peer.reconnect(); } catch (e) {}
        }
    });

    peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
            myPeerId = 'ludo-' + Math.random().toString(36).substring(2, 10);
            localStorage.setItem('ludo_my_peer_id', myPeerId);
            setTimeout(bootHostNetwork, 400);
        }
    });
}

function handleIncomingClient(conn) {
    const onOpen = () => {
        // Ask client immediately for their persistent deviceId & playerName
        try {
            conn.send({ type: 'who-are-you' });
        } catch (e) {}
    };

    if (conn.open) onOpen();
    else conn.on('open', onOpen);

    conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;

        // 1. Client sends identity (deviceId + playerName)
        if (data.type === 'join-info') {
            const clientDeviceId = String(data.deviceId || conn.peer).trim();
            const clientName = String(data.deviceName || 'Player').trim().slice(0, 18);

            // Check if this Device ID already owns a locked seat (Reconnect / Resume!)
            let slot = gameState.players.findIndex(p => p.deviceId === clientDeviceId);

            if (slot !== -1) {
                // Reclaiming existing seat & full game progress
                const oldConn = deviceConnections.get(clientDeviceId);
                if (oldConn && oldConn !== conn) {
                    try { oldConn.close(); } catch (e) {}
                }
                gameState.players[slot].name = clientName;
                gameState.players[slot].peerId = conn.peer;
                gameState.players[slot].online = true;
                gameState.players[slot].type = 'human';

                deviceConnections.set(clientDeviceId, conn);
                peerToDeviceMap.set(conn.peer, clientDeviceId);

                showToast(`${clientName} reconnected (${COLOR_LABELS[slot]})`);
                broadcastRoomState();
                return;
            }

            // New player joining: find an open seat (1: Green, 2: Yellow, 3: Blue)
            // If match hasn't started, prefer 'off' slots first, then 'ai' slots
            slot = gameState.players.findIndex((p, idx) => idx > 0 && !p.deviceId && p.type === 'off');
            if (slot === -1 && !gameState.started) {
                slot = gameState.players.findIndex((p, idx) => idx > 0 && !p.deviceId && p.type === 'ai');
            }

            if (slot === -1) {
                try { conn.send({ type: 'room-full' }); } catch (e) {}
                setTimeout(() => { try { conn.close(); } catch (e) {} }, 300);
                return;
            }

            gameState.players[slot] = {
                color: COLORS[slot],
                name: clientName,
                deviceId: clientDeviceId,
                peerId: conn.peer,
                online: true,
                type: 'human',
                tokens: [-1, -1, -1, -1]
            };

            deviceConnections.set(clientDeviceId, conn);
            peerToDeviceMap.set(conn.peer, clientDeviceId);

            showToast(`${clientName} joined as ${COLOR_LABELS[slot]}!`);
            broadcastRoomState();
            return;
        }

        // Identify sender's seat by Device ID first, then Peer ID
        const senderDeviceId = peerToDeviceMap.get(conn.peer);
        let seatIdx = senderDeviceId
            ? gameState.players.findIndex(p => p.deviceId === senderDeviceId)
            : gameState.players.findIndex(p => p.peerId === conn.peer);

        if (seatIdx === -1) return;

        // 2. Client requested a dice roll
        if (data.type === 'req-roll') {
            if (gameState.turn === seatIdx && !gameState.hasRolled) {
                animateDiceAndRoll(seatIdx);
            }
            return;
        }

        // 3. Client requested a token move
        if (data.type === 'req-move') {
            if (gameState.turn === seatIdx && gameState.hasRolled) {
                executeMoveToken(seatIdx, data.tokenIdx);
            }
            return;
        }
    });

    conn.on('close', () => {
        const devId = peerToDeviceMap.get(conn.peer);
        peerToDeviceMap.delete(conn.peer);

        if (devId && deviceConnections.get(devId) === conn) {
            deviceConnections.delete(devId);
        }

        const slot = devId
            ? gameState.players.findIndex(p => p.deviceId === devId)
            : gameState.players.findIndex(p => p.peerId === conn.peer);

        if (slot !== -1) {
            const leftName = gameState.players[slot].name;
            gameState.players[slot].online = false;

            // Keep deviceId locked even in lobby or mid-game so re-scanning restores their exact seat & tokens!
            showToast(`${leftName} disconnected (Seat locked for reconnect)`);
            broadcastRoomState();
        }
    });
}

function bootClientNetwork(targetHostId) {
    destroyNetwork();
    role = 'client';
    hostPeerId = targetHostId;
    localStorage.setItem('ludo_last_host_id', targetHostId);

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
        }, 2500);
    });

    peer.on('error', (err) => {
        if (err.type === 'unavailable-id') {
            myPeerId = 'ludo-' + Math.random().toString(36).substring(2, 10);
            localStorage.setItem('ludo_my_peer_id', myPeerId);
            setTimeout(() => bootClientNetwork(targetHostId), 400);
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

    const sendIdentity = () => {
        updateLobbyStatus('Connected to Host!', 'green');
        const dot = document.getElementById('game-conn-dot');
        if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0';
        try {
            conn.send({
                type: 'join-info',
                deviceId: myDeviceId,
                deviceName: myDeviceName,
                peerId: myPeerId
            });
        } catch (e) {}
    };

    conn.on('open', sendIdentity);

    conn.on('data', (data) => {
        if (!data || typeof data !== 'object') return;

        if (data.type === 'who-are-you') {
            sendIdentity();
            return;
        }

        if (data.type === 'room-full') {
            showToast('Room is full (4/4 players)');
            leaveRoom();
            return;
        }

        if (data.type === 'sync-state') {
            const prevTurn = gameState.turn;
            const prevStarted = gameState.started;
            gameState = data.state;

            const dot = document.getElementById('game-conn-dot');
            if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0';

            if (data.soundEvent) {
                playSound(data.soundEvent);
            }

            if (gameState.started || gameState.winners.length > 0) {
                if (!prevStarted) showGameScreen();
                renderGameUI();

                // Notify client clearly if it just became their turn
                const mySeat = getMySeatIndex();
                if (gameState.started && mySeat !== -1 && gameState.turn === mySeat && !gameState.hasRolled && prevTurn !== mySeat) {
                    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
                }
            } else {
                showLobbyScreen();
                renderLobbyUI();
            }
        }
    });

    conn.on('close', () => {
        updateLobbyStatus('Disconnected • Reconnecting or Re-scan QR...', 'yellow');
        const dot = document.getElementById('game-conn-dot');
        if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0';
    });
}

function broadcastRoomState(soundEvent = null) {
    saveHostGameBackup();

    if (role === 'host') {
        const payload = {
            type: 'sync-state',
            state: gameState,
            soundEvent: soundEvent
        };
        deviceConnections.forEach((conn) => {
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
        try {
            hostConn.send(payload);
        } catch (e) {
            showToast('Connection unstable, retrying...');
        }
    } else if (role === 'client') {
        showToast('Reconnecting to Host...');
        connectToHost();
    }
}

function destroyNetwork() {
    if (reconnectTimer) {
        clearInterval(reconnectTimer);
        reconnectTimer = null;
    }
    deviceConnections.forEach(c => { try { c.close(); } catch (e) {} });
    deviceConnections.clear();
    peerToDeviceMap.clear();
    if (hostConn) {
        try { hostConn.close(); } catch (e) {}
        hostConn = null;
    }
    if (peer) {
        try { peer.destroy(); } catch (e) {}
        peer = null;
    }
}
