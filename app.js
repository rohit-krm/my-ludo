/**
 * app.js — Mandatory Starting Name Gate, Real 3D Pip Dice, Host Menu Controls & Ludo King UI
 */
let html5QrCode = null;
let toastTimer = null;
let lastRenderedDice = null;
let diceSpinInterval = null;

// 1. Persistent Device ID
let myDeviceId = (localStorage.getItem('ludo_device_id') || '').trim();
if (!myDeviceId) {
    myDeviceId = 'dev-' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
    localStorage.setItem('ludo_device_id', myDeviceId);
}

// 2. Saved Player Name (Always prompts on opening so every user sets/confirms their name first)
let myDeviceName = (localStorage.getItem('ludo_device_name') || '').trim();
let hasConfirmedNameOnOpen = false;

// 3. PeerJS Network ID
let myPeerId = (localStorage.getItem('ludo_my_peer_id') || '').trim();
if (!myPeerId || !myPeerId.startsWith('ludo-')) {
    myPeerId = 'ludo-' + Math.random().toString(36).substring(2, 10);
    localStorage.setItem('ludo_my_peer_id', myPeerId);
}

// 3x3 Pip layout map for realistic dice faces 1..6
const DICE_PIP_SLOTS = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
};

const FOOTER_THEMES = {
    red: { bg: 'rgba(127, 29, 29, 0.72)', border: '#f87171', pillBg: '#ef4444', pillText: '#ffffff' },
    green: { bg: 'rgba(20, 83, 45, 0.72)', border: '#4ade80', pillBg: '#22c55e', pillText: '#052e16' },
    yellow: { bg: 'rgba(113, 63, 18, 0.78)', border: '#facc15', pillBg: '#facc15', pillText: '#422006' },
    blue: { bg: 'rgba(30, 58, 138, 0.75)', border: '#60a5fa', pillBg: '#3b82f6', pillText: '#ffffff' }
};

function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.innerText = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2500);
}

/**
 * RENDER REALISTIC 3D PIP DICE FACE + BIG NUMBER BADGE
 */
function renderDiceFace(val) {
    const grid = document.getElementById('dice-visual');
    const bigNum = document.getElementById('dice-big-number');
    if (!grid) return;

    const faceVal = (val >= 1 && val <= 6) ? val : 5;
    const activeSlots = new Set(DICE_PIP_SLOTS[faceVal]);
    grid.innerHTML = '';

    for (let i = 0; i < 9; i++) {
        const cell = document.createElement('div');
        if (activeSlots.has(i)) {
            const pip = document.createElement('span');
            pip.className = `dice-pip ${faceVal === 6 ? 'pip-six' : ''}`;
            cell.appendChild(pip);
        }
        grid.appendChild(cell);
    }

    if (bigNum) {
        if (val >= 1 && val <= 6) {
            bigNum.innerText = String(val);
            bigNum.classList.remove('hidden');
            bigNum.style.backgroundColor = val === 6 ? '#facc15' : '#ffffff';
            bigNum.style.color = '#0f172a';
            if (lastRenderedDice !== val) {
                bigNum.classList.remove('big-num-pop');
                void bigNum.offsetWidth;
                bigNum.classList.add('big-num-pop');
            }
        } else {
            bigNum.classList.add('hidden');
        }
    }
}

function startVisualDiceSpin(durationMs = 380) {
    const btn = document.getElementById('dice-btn');
    if (btn) btn.classList.add('dice-rolling');
    if (diceSpinInterval) clearInterval(diceSpinInterval);

    let tick = 1;
    diceSpinInterval = setInterval(() => {
        tick = (tick % 6) + 1;
        renderDiceFace(tick);
    }, 60);

    setTimeout(() => {
        if (diceSpinInterval) {
            clearInterval(diceSpinInterval);
            diceSpinInterval = null;
        }
        if (btn) btn.classList.remove('dice-rolling');
    }, durationMs);
}

/**
 * STARTING PLAYER NAME SETUP FLOW
 */
function openNameEditor() {
    const setupScreen = document.getElementById('name-setup-screen');
    const input = document.getElementById('player-name-input');
    if (input) input.value = myDeviceName || '';
    document.getElementById('home-screen').classList.add('hidden');
    document.getElementById('lobby-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.add('hidden');
    setupScreen.classList.remove('hidden');
    setTimeout(() => input?.focus(), 100);
}

function submitPlayerName(event) {
    if (event) event.preventDefault();
    const input = document.getElementById('player-name-input');
    const clean = (input?.value || '').trim().slice(0, 16);
    if (!clean) {
        showToast('Please enter your name');
        return;
    }
    myDeviceName = clean;
    localStorage.setItem('ludo_device_name', myDeviceName);
    hasConfirmedNameOnOpen = true;

    const label = document.getElementById('my-device-label');
    if (label) label.innerText = myDeviceName;

    document.getElementById('name-setup-screen').classList.add('hidden');
    showHomeScreen();
    showToast(`Welcome, ${myDeviceName}!`);
}

/**
 * TOP MENU & HOST COMMAND CONTROLS
 */
function toggleGameMenu(event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('game-dropdown-menu');
    const hostSection = document.getElementById('host-menu-controls');
    if (hostSection) {
        hostSection.classList.toggle('hidden', !isHostOrLocal());
    }
    if (menu) menu.classList.toggle('hidden');
}

document.addEventListener('click', (e) => {
    const menu = document.getElementById('game-dropdown-menu');
    if (menu && !menu.classList.contains('hidden') && !e.target.closest('#game-dropdown-menu')) {
        menu.classList.add('hidden');
    }
});

function openManagePlayersModal() {
    if (!isHostOrLocal()) return;
    renderManagePlayersList();
    document.getElementById('manage-players-modal')?.classList.remove('hidden');
}

function closeManagePlayersModal() {
    document.getElementById('manage-players-modal')?.classList.add('hidden');
}

function renderManagePlayersList() {
    const list = document.getElementById('manage-players-list');
    if (!list) return;
    list.innerHTML = '';

    gameState.players.forEach((p, idx) => {
        if (p.type === 'off') return;
        const isHostSelf = (idx === 0);
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between bg-white/5 border border-white/10 px-3.5 py-2.5 rounded-2xl';
        row.innerHTML = `
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-3.5 h-3.5 rounded-full shrink-0 border border-white" style="background:${COLOR_HEX[p.color]}"></span>
                <div class="min-w-0">
                    <div class="text-xs font-extrabold text-white truncate">${escapeHTML(p.name)}</div>
                    <div class="text-[10px] text-indigo-300">${isHostSelf ? 'Host' : (p.type === 'ai' ? 'AI Bot' : (p.online ? 'Online' : 'Offline / Disconnected'))}</div>
                </div>
            </div>
            ${isHostSelf ? '<span class="text-[10px] font-bold text-amber-300">HOST</span>' : `
                <button type="button" onclick="hostRemovePlayerAnytime(${idx})" class="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow">
                    Remove
                </button>
            `}
        `;
        list.appendChild(row);
    });
}

/**
 * QR CODE GENERATOR & SCANNER
 */
function generateQR(text, containerId) {
    const qrBox = document.getElementById(containerId);
    if (!qrBox) return;
    const payload = (text || myPeerId || '').trim();
    qrBox.innerHTML = '';

    if (typeof window.QRCode !== 'undefined') {
        try {
            const tempDiv = document.createElement('div');
            new window.QRCode(tempDiv, {
                text: payload,
                width: 190,
                height: 190,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: window.QRCode.CorrectLevel.M
            });
            const canvas = tempDiv.querySelector('canvas');
            if (canvas) {
                const cleanImg = document.createElement('img');
                cleanImg.src = canvas.toDataURL('image/png');
                cleanImg.width = 190;
                cleanImg.height = 190;
                cleanImg.alt = "Room QR";
                qrBox.appendChild(cleanImg);
                return;
            }
        } catch (e) {}
    }
}

function openQRModal() {
    if (hostPeerId) generateQR(hostPeerId, 'modal-qrcode-container');
    const dialog = document.getElementById('qr-dialog');
    if (dialog) dialog.style.display = 'flex';
}

function closeQRModal() {
    const dialog = document.getElementById('qr-dialog');
    if (dialog) dialog.style.display = 'none';
}

async function startScanQR() {
    if (!hasConfirmedNameOnOpen || !myDeviceName) {
        openNameEditor();
        return;
    }
    ensureAudio();
    const modal = document.getElementById('scanner-modal');
    const statusEl = document.getElementById('scanner-status');
    modal.style.display = 'flex';
    statusEl.innerText = 'Starting camera...';

    try {
        if (typeof Html5Qrcode === 'undefined') throw new Error("Scanner library loading");
        if (html5QrCode) {
            try { await html5QrCode.stop(); } catch (e) {}
            html5QrCode.clear();
        }

        html5QrCode = new Html5Qrcode("qr-reader", {
            formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
            verbose: false
        });

        const onScanSuccess = (decodedText) => {
            const cleanId = decodedText.trim();
            if (!cleanId.startsWith('ludo-')) return;
            stopScanQR();
            showLobbyScreen();
            bootClientNetwork(cleanId);
        };

        const config = {
            fps: 15,
            qrbox: (w, h) => {
                const size = Math.floor(Math.min(w, h) * 0.72);
                return { width: Math.max(180, size), height: Math.max(180, size) };
            }
        };

        try {
            await html5QrCode.start({ facingMode: "environment" }, config, onScanSuccess, () => {});
            statusEl.innerText = 'Point camera at Host QR code';
        } catch (envErr) {
            const cameras = await Html5Qrcode.getCameras();
            if (!cameras || cameras.length === 0) throw new Error("No camera found");
            const backCam = cameras.find(c => /back|rear|environment/i.test(c.label)) || cameras[cameras.length - 1];
            await html5QrCode.start(backCam.id, config, onScanSuccess, () => {});
            statusEl.innerText = 'Point camera at Host QR code';
        }
    } catch (err) {
        statusEl.innerText = '';
        showToast("Camera permission denied or unavailable");
        stopScanQR();
    }
}

async function stopScanQR() {
    const modal = document.getElementById('scanner-modal');
    if (modal) modal.style.display = 'none';
    if (html5QrCode) {
        try {
            await html5QrCode.stop();
            html5QrCode.clear();
        } catch (e) {}
    }
}

/**
 * NAVIGATION & LOBBY MANAGEMENT
 */
function showHomeScreen() {
    document.getElementById('name-setup-screen').classList.add('hidden');
    document.getElementById('home-screen').classList.remove('hidden');
    document.getElementById('lobby-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.add('hidden');
    document.getElementById('winner-modal').classList.add('hidden');
}

function showLobbyScreen() {
    document.getElementById('name-setup-screen').classList.add('hidden');
    document.getElementById('home-screen').classList.add('hidden');
    document.getElementById('lobby-screen').classList.remove('hidden');
    document.getElementById('game-screen').classList.add('hidden');
    document.getElementById('winner-modal').classList.add('hidden');
}

function showGameScreen() {
    document.getElementById('name-setup-screen').classList.add('hidden');
    document.getElementById('home-screen').classList.add('hidden');
    document.getElementById('lobby-screen').classList.add('hidden');
    document.getElementById('game-screen').classList.remove('hidden');
    buildBoardGridIfNeeded();
}

function startCreateRoom() {
    if (!hasConfirmedNameOnOpen || !myDeviceName) {
        openNameEditor();
        return;
    }
    ensureAudio();
    showLobbyScreen();
    bootHostNetwork();
}

function startOfflinePassAndPlay() {
    if (!hasConfirmedNameOnOpen || !myDeviceName) {
        openNameEditor();
        return;
    }
    ensureAudio();
    destroyNetwork();
    role = 'offline';
    hostPeerId = null;
    gameState = createInitialGameState();
    gameState.players[0].name = myDeviceName;
    gameState.players[0].deviceId = myDeviceId;
    gameState.players[0].online = true;
    gameState.players[0].type = 'human';
    gameState.players[1].name = 'Green';
    gameState.players[1].type = 'human';
    gameState.players[2].name = 'Yellow';
    gameState.players[2].type = 'human';
    gameState.players[3].name = 'Blue';
    gameState.players[3].type = 'human';
    showLobbyScreen();
    renderLobbyUI();
}

function leaveRoom() {
    destroyNetwork();
    role = 'offline';
    gameState = createInitialGameState();
    closeManagePlayersModal();
    showHomeScreen();
}

function updateLobbyStatus(text, color) {
    const textEl = document.getElementById('lobby-status-text');
    const dotEl = document.getElementById('lobby-status-dot');
    if (textEl) textEl.innerText = text;
    if (dotEl) {
        dotEl.className = `w-2 h-2 rounded-full ${color === 'green' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`;
    }
}

function renderLobbyUI() {
    const qrSection = document.getElementById('host-qr-section');
    const startBtn = document.getElementById('start-match-btn');
    const waitHint = document.getElementById('client-wait-hint');
    const slotsList = document.getElementById('lobby-slots-list');
    const badge = document.getElementById('connected-count-badge');

    if (role === 'host') {
        qrSection.classList.remove('hidden');
        startBtn.classList.remove('hidden');
        waitHint.classList.add('hidden');
    } else if (role === 'client') {
        qrSection.classList.add('hidden');
        startBtn.classList.add('hidden');
        waitHint.classList.remove('hidden');
    } else {
        qrSection.classList.add('hidden');
        startBtn.classList.remove('hidden');
        waitHint.classList.add('hidden');
    }

    const activePlayers = gameState.players.filter(p => p.type !== 'off').length;
    if (badge) badge.innerText = activePlayers;

    slotsList.innerHTML = '';
    gameState.players.forEach((p, idx) => {
        const isRemoteClient = (role === 'host' && idx > 0 && p.deviceId !== null);
        const canToggle = (role === 'offline') || (role === 'host' && idx > 0 && !isRemoteClient);

        let statusBadge = '';
        if (p.deviceId === myDeviceId && role !== 'offline') {
            statusBadge = `<span class="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-bold">YOU</span>`;
        } else if (p.deviceId) {
            statusBadge = p.online
                ? `<span class="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded-full font-bold">ONLINE</span>`
                : `<span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold">SEAT LOCKED</span>`;
        } else if (p.type === 'ai') {
            statusBadge = `<span class="text-[10px] bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full font-bold">AI BOT</span>`;
        } else if (p.type === 'off') {
            statusBadge = `<span class="text-[10px] bg-white/10 text-indigo-300 px-2 py-0.5 rounded-full">OPEN</span>`;
        } else {
            statusBadge = `<span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold">LOCAL</span>`;
        }

        const row = document.createElement('div');
        row.className = 'flex items-center justify-between bg-indigo-950/90 border border-white/15 px-3.5 py-2.5 rounded-2xl';
        row.innerHTML = `
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-4 h-4 rounded-full shrink-0 border border-white/60" style="background:${COLOR_HEX[p.color]}"></span>
                <span class="font-bold text-sm text-white truncate">${escapeHTML(p.name)}</span>
                ${statusBadge}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                ${isRemoteClient ? `
                    <button type="button" onclick="hostRemovePlayerAnytime(${idx})" title="Remove Player" class="text-xs px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-300 font-bold">
                        Remove
                    </button>
                ` : ''}
                ${canToggle ? `
                    <button type="button" onclick="cycleSlotMode(${idx})" class="text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-amber-200 font-bold">
                        ${p.type === 'off' ? '+ Add AI' : (p.type === 'ai' ? 'AI → Off' : 'Human → AI')}
                    </button>
                ` : ''}
            </div>
        `;
        slotsList.appendChild(row);
    });
}

function cycleSlotMode(idx) {
    if (!isHostOrLocal()) return;
    const p = gameState.players[idx];
    if (role === 'host') {
        if (p.deviceId) return;
        p.type = (p.type === 'off') ? 'ai' : 'off';
        p.name = p.type === 'ai' ? `${COLOR_LABELS[idx]} Bot` : COLOR_LABELS[idx];
        broadcastRoomState();
    } else {
        const order = ['human', 'ai', 'off'];
        const next = order[(order.indexOf(p.type) + 1) % order.length];
        p.type = next;
        p.name = next === 'ai' ? `${COLOR_LABELS[idx]} Bot` : COLOR_LABELS[idx];
        renderLobbyUI();
    }
}

function hostStartMatch() {
    if (!isHostOrLocal()) return;
    if (countActivePlayers() < 2) {
        showToast('Need at least 2 players (Scan QR or + Add AI)');
        return;
    }

    const firstTurn = gameState.players.findIndex(p => p.type !== 'off');
    gameState.started = true;
    gameState.turn = firstTurn;
    gameState.dice = null;
    gameState.hasRolled = false;
    gameState.consecutiveSixes = 0;
    gameState.winners = [];
    gameState.players.forEach(p => {
        p.rollsSinceSix = 0;
        p.totalSixes = 0;
    });
    gameState.statusMsg = `${gameState.players[firstTurn].name}'s Turn`;
    gameState.subMsg = 'Tap dice to roll';

    showGameScreen();
    broadcastRoomState('dice');
    triggerAIIfNeeded();
}

function resetMatch() {
    if (!isHostOrLocal()) {
        showToast('Only Host can restart the match');
        return;
    }
    document.getElementById('winner-modal').classList.add('hidden');
    gameState.players.forEach(p => {
        p.tokens = [-1, -1, -1, -1];
        p.rollsSinceSix = 0;
        p.totalSixes = 0;
    });
    hostStartMatch();
}

/**
 * 15x15 LUDO BOARD RENDERER
 */
let boardBuilt = false;

function buildBoardGridIfNeeded() {
    if (boardBuilt) return;
    const board = document.getElementById('ludo-board');
    if (!board) return;
    board.innerHTML = '';

    const safeCoords = new Set(
        Array.from(SAFE_GLOBAL_INDICES).map(idx => `${OUTER_TRACK[idx][0]},${OUTER_TRACK[idx][1]}`)
    );

    for (let r = 0; r < 15; r++) {
        for (let c = 0; c < 15; c++) {
            const cell = document.createElement('div');
            cell.id = `cell-${r}-${c}`;
            cell.className = 'ludo-cell';

            if (r < 6 && c < 6) {
                cell.classList.add('cell-red');
                cell.dataset.yardOwner = '0';
                if (r >= 1 && r <= 4 && c >= 1 && c <= 4) {
                    cell.style.backgroundColor = '#ffffff';
                    cell.dataset.yardInner = '0';
                }
            } else if (r < 6 && c > 8) {
                cell.classList.add('cell-green');
                cell.dataset.yardOwner = '1';
                if (r >= 1 && r <= 4 && c >= 10 && c <= 13) {
                    cell.style.backgroundColor = '#ffffff';
                    cell.dataset.yardInner = '1';
                }
            } else if (r > 8 && c > 8) {
                cell.classList.add('cell-yellow');
                cell.dataset.yardOwner = '2';
                if (r >= 10 && r <= 13 && c >= 10 && c <= 13) {
                    cell.style.backgroundColor = '#ffffff';
                    cell.dataset.yardInner = '2';
                }
            } else if (r > 8 && c < 6) {
                cell.classList.add('cell-blue');
                cell.dataset.yardOwner = '3';
                if (r >= 10 && r <= 13 && c >= 1 && c <= 4) {
                    cell.style.backgroundColor = '#ffffff';
                    cell.dataset.yardInner = '3';
                }
            } else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) {
                if (r === 7 && c === 7) cell.classList.add('cell-home-center');
                else if (r === 6 && c === 7) cell.classList.add('cell-green');
                else if (r === 7 && c === 8) cell.classList.add('cell-yellow');
                else if (r === 8 && c === 7) cell.classList.add('cell-blue');
                else if (r === 7 && c === 6) cell.classList.add('cell-red');
                else cell.classList.add('cell-home-center');
            } else {
                if ((r === 6 && c === 1) || (r === 7 && c >= 1 && c <= 5)) cell.classList.add('cell-red');
                else if ((r === 1 && c === 8) || (c === 7 && r >= 1 && r <= 5)) cell.classList.add('cell-green');
                else if ((r === 8 && c === 13) || (r === 7 && c >= 9 && c <= 13)) cell.classList.add('cell-yellow');
                else if ((r === 13 && c === 6) || (c === 7 && r >= 9 && r <= 13)) cell.classList.add('cell-blue');

                if (safeCoords.has(`${r},${c}`)) {
                    cell.classList.add('safe-star');
                }
            }

            board.appendChild(cell);
        }
    }
    boardBuilt = true;
}

function highlightActiveYardOnBoard(activeTurnIdx, isStarted) {
    document.querySelectorAll('[data-yard-owner]').forEach(el => {
        const owner = Number(el.dataset.yardOwner);
        const isActive = isStarted && owner === activeTurnIdx;
        el.classList.toggle('yard-active-turn', isActive);
        if (el.dataset.yardInner !== undefined) {
            el.classList.toggle('yard-inner-active', isActive);
        }
    });
}

function renderGameUI() {
    buildBoardGridIfNeeded();

    const mySeat = getMySeatIndex();
    const isMyTurn = (role === 'offline')
        ? (gameState.started && gameState.players[gameState.turn].type === 'human')
        : (gameState.started && mySeat !== -1 && mySeat === gameState.turn);

    const activeColor = gameState.players[gameState.turn]?.color || 'red';
    const theme = FOOTER_THEMES[activeColor] || FOOTER_THEMES.red;

    highlightActiveYardOnBoard(gameState.turn, gameState.started);

    const modeBadge = document.getElementById('game-mode-badge');
    if (modeBadge) {
        if (role === 'offline') {
            modeBadge.innerText = 'Local / AI Match';
        } else {
            const seatColor = mySeat !== -1 ? COLOR_LABELS[mySeat] : 'Syncing...';
            modeBadge.innerText = `${myDeviceName} (${seatColor})`;
        }
    }

    const qrBtn = document.getElementById('ingame-qr-btn');
    if (qrBtn) qrBtn.style.display = (role === 'host') ? 'flex' : 'none';

    // Update 4 HUD Boxes
    gameState.players.forEach((p, idx) => {
        const hud = document.getElementById(`hud-${idx}`);
        if (!hud) return;
        const isTurn = gameState.started && gameState.turn === idx;
        hud.classList.toggle('active-turn', isTurn);

        const homeCount = p.tokens.filter(t => t === 56).length;
        const rankIdx = gameState.winners.indexOf(idx);
        const connDot = (p.deviceId && role !== 'offline')
            ? `<span class="w-1.5 h-1.5 rounded-full ${p.online ? 'bg-emerald-400' : 'bg-amber-400'} shrink-0"></span>`
            : '';

        let rightTag = '';
        if (rankIdx !== -1) {
            rightTag = `<span class="text-[10px] font-bold text-amber-300 shrink-0">🏆 #${rankIdx + 1}</span>`;
        } else if (p.type === 'off') {
            rightTag = `<span class="text-[10px] text-slate-400 shrink-0">Empty</span>`;
        } else if (isTurn) {
            rightTag = `<span class="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white text-slate-950 animate-pulse shrink-0">TURN</span>`;
        } else {
            rightTag = `<span class="text-[10px] font-semibold text-slate-300 shrink-0">${homeCount}/4</span>`;
        }

        hud.innerHTML = `
            <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-3.5 h-3.5 rounded-full shrink-0 border-2 border-white/80 shadow" style="background:${COLOR_HEX[p.color]}"></span>
                <span class="text-xs font-extrabold text-white truncate">${escapeHTML(p.name)}</span>
                ${connDot}
            </div>
            ${rightTag}
        `;
    });

    // Clear all existing token stacks
    document.querySelectorAll('.token-stack').forEach(el => el.remove());

    // Group tokens by cell coordinate
    const cellGroups = new Map();
    const movableList = (gameState.started && gameState.hasRolled && gameState.dice !== null)
        ? getMovableTokens(gameState.turn, gameState.dice)
        : [];

    gameState.players.forEach((p, pIdx) => {
        if (p.type === 'off') return;
        p.tokens.forEach((pos, tIdx) => {
            const [r, c] = getTokenCoord(pIdx, tIdx, pos);
            const key = `${r}-${c}`;
            if (!cellGroups.has(key)) cellGroups.set(key, []);
            const canClick = isMyTurn && (pIdx === gameState.turn) && movableList.includes(tIdx) && !isAnimatingMove;
            cellGroups.get(key).push({ pIdx, tIdx, color: p.color, canClick });
        });
    });

    cellGroups.forEach((items, key) => {
        const cell = document.getElementById(`cell-${key}`);
        if (!cell) return;
        const stack = document.createElement('div');
        stack.className = `token-stack ${items.length > 1 ? 'multi' : ''}`;

        items.forEach(tok => {
            const dot = document.createElement('div');
            dot.className = `ludo-token token-${tok.color} ${tok.canClick ? 'token-movable' : ''}`;
            if (tok.canClick) {
                dot.onclick = (e) => {
                    e.stopPropagation();
                    onTokenClick(tok.pIdx, tok.tIdx);
                };
            }
            stack.appendChild(dot);
        });
        cell.appendChild(stack);
    });

    // Color-tinted Turn & Dice Footer
    const turnEl = document.getElementById('turn-indicator');
    const subEl = document.getElementById('turn-subtext');
    const diceBtn = document.getElementById('dice-btn');
    const turnPill = document.getElementById('your-turn-pill');
    const footer = document.getElementById('turn-footer');

    if (footer && gameState.started) {
        footer.style.background = theme.bg;
        footer.style.borderTopColor = theme.border;
    } else if (footer) {
        footer.style.background = 'rgba(30, 27, 75, 0.95)';
        footer.style.borderTopColor = 'rgba(251, 191, 36, 0.3)';
    }

    if (turnPill) {
        if (isMyTurn) {
            turnPill.classList.remove('hidden');
            turnPill.style.backgroundColor = theme.pillBg;
            turnPill.style.color = theme.pillText;
        } else {
            turnPill.classList.add('hidden');
        }
    }

    if (turnEl) {
        turnEl.innerText = isMyTurn ? `Your Turn (${COLOR_LABELS[gameState.turn]})` : gameState.statusMsg;
        turnEl.style.color = '#ffffff';
    }
    if (subEl) {
        if (isMyTurn && !gameState.hasRolled) {
            subEl.innerText = 'Tap the dice below to roll!';
        } else {
            subEl.innerText = gameState.subMsg;
        }
    }

    // Update 3D Pip Dice & Big Number Display
    if (!diceSpinInterval) {
        renderDiceFace(gameState.dice);
    }
    if (gameState.dice === 6 && lastRenderedDice !== 6) {
        playSound('six');
    }
    lastRenderedDice = gameState.dice;

    if (diceBtn) {
        const canRollNow = isMyTurn && !gameState.hasRolled && !isAnimatingMove;
        diceBtn.disabled = !canRollNow;
        diceBtn.style.borderColor = canRollNow ? theme.border : '#64748b';
        diceBtn.classList.toggle('dice-active-ready', canRollNow);
    }

    // Winner Modal
    if (!gameState.started && gameState.winners.length > 0) {
        const winModal = document.getElementById('winner-modal');
        const rankList = document.getElementById('winner-rankings');
        const playAgainBtn = document.getElementById('play-again-btn');
        winModal.classList.remove('hidden');
        playAgainBtn.style.display = isHostOrLocal() ? 'block' : 'none';

        rankList.innerHTML = gameState.winners.map((pIdx, rank) => `
            <div class="flex items-center justify-between bg-white/10 px-3.5 py-2.5 rounded-xl">
                <span class="font-extrabold text-white">#${rank + 1} ${escapeHTML(gameState.players[pIdx].name)}</span>
                <span class="w-3.5 h-3.5 rounded-full border border-white" style="background:${COLOR_HEX[gameState.players[pIdx].color]}"></span>
            </div>
        `).join('');
    }
}

/**
 * USER INPUT HANDLERS (DICE & TOKENS)
 */
function onDiceButtonClick() {
    ensureAudio();
    const mySeat = getMySeatIndex();
    if (role === 'client') {
        if (mySeat === -1 || mySeat !== gameState.turn || gameState.hasRolled) return;
        playSound('dice');
        startVisualDiceSpin(360);
        sendActionToHost({ type: 'req-roll' });
        return;
    }

    const activeIdx = (role === 'offline') ? gameState.turn : mySeat;
    if (activeIdx === -1 || activeIdx !== gameState.turn || gameState.hasRolled || isAnimatingMove) return;
    animateDiceAndRoll(activeIdx);
}

function animateDiceAndRoll(playerIdx) {
    playSound('dice');
    startVisualDiceSpin(340);

    setTimeout(() => {
        if (executeRollDice(playerIdx)) {
            syncAndRenderGame(null);
        }
    }, 340);
}

function onTokenClick(playerIdx, tokenIdx) {
    ensureAudio();
    if (role === 'client') {
        sendActionToHost({ type: 'req-move', tokenIdx });
        return;
    }
    executeMoveToken(playerIdx, tokenIdx);
}

function escapeHTML(str) {
    return String(str).replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag]));
}

// PWA Install & Service Worker
let deferredPrompt = null;
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    document.getElementById('install-btn')?.classList.remove('hidden');
});

async function installPWA() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    document.getElementById('install-btn')?.classList.add('hidden');
}

window.addEventListener('DOMContentLoaded', () => {
    updateSoundIcon();
    renderDiceFace(5);
    const label = document.getElementById('my-device-label');
    if (label && myDeviceName) label.innerText = myDeviceName;

    // Always show Name Setup screen first on page load (pre-filled if previously saved)
    openNameEditor();
});
