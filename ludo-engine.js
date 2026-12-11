/**
 * ludo-engine.js — Complete 4-Player Ludo Rules, 15x15 Board Geometry & State Synchronization
 */
const COLORS = ['red', 'green', 'yellow', 'blue'];
const COLOR_LABELS = ['Red', 'Green', 'Yellow', 'Blue'];
const COLOR_HEX = {
    red: '#ef4444',
    green: '#22c55e',
    yellow: '#eab308',
    blue: '#3b82f6'
};

// 52-step outer clockwise track coordinates [row, col] (0-indexed 15x15 grid)
const OUTER_TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7], [0, 8],
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14], [8, 14],
    [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7], [14, 6],
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0], [6, 0]
];

// Start offsets on OUTER_TRACK for Red(0), Green(1), Yellow(2), Blue(3)
const START_OFFSET = [0, 13, 26, 39];

// Safe global track indices (4 start squares + 4 star squares)
const SAFE_GLOBAL_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

// Home stretch coordinates (steps 51..55 -> 5 cells before center 56)
const HOME_STRETCH = [
    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],       // Red
    [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],       // Green
    [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],   // Yellow
    [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]    // Blue
];

// Yard coordinates for 4 tokens per color
const YARD_COORDS = [
    [[2, 2], [2, 3], [3, 2], [3, 3]],       // Red
    [[2, 11], [2, 12], [3, 11], [3, 12]],   // Green
    [[11, 11], [11, 12], [12, 11], [12, 12]], // Yellow
    [[11, 2], [11, 3], [12, 2], [12, 3]]    // Blue
];

// Master Game State
let gameState = createInitialGameState();

function createInitialGameState() {
    return {
        started: false,
        turn: 0,                // 0: Red, 1: Green, 2: Yellow, 3: Blue
        dice: null,             // 1..6 or null
        hasRolled: false,
        consecutiveSixes: 0,
        winners: [],            // Array of player indices in finishing order
        statusMsg: "Red's Turn",
        subMsg: "Tap dice to roll",
        players: [
            { color: 'red', name: 'Red', peerId: null, type: 'human', tokens: [-1, -1, -1, -1] },
            { color: 'green', name: 'Green', peerId: null, type: 'off', tokens: [-1, -1, -1, -1] },
            { color: 'yellow', name: 'Yellow', peerId: null, type: 'off', tokens: [-1, -1, -1, -1] },
            { color: 'blue', name: 'Blue', peerId: null, type: 'off', tokens: [-1, -1, -1, -1] }
        ]
    };
}

function getTokenCoord(playerIdx, tokenIdx, stepPos) {
    if (stepPos === -1) {
        return YARD_COORDS[playerIdx][tokenIdx];
    }
    if (stepPos >= 0 && stepPos <= 50) {
        const globalIdx = (START_OFFSET[playerIdx] + stepPos) % 52;
        return OUTER_TRACK[globalIdx];
    }
    if (stepPos >= 51 && stepPos <= 55) {
        return HOME_STRETCH[playerIdx][stepPos - 51];
    }
    // Finished at center (56)
    const centerOffsets = [
        [7, 6], [6, 7], [7, 8], [8, 7]
    ];
    return centerOffsets[playerIdx];
}

function getGlobalTrackIndex(playerIdx, stepPos) {
    if (stepPos < 0 || stepPos > 50) return -1;
    return (START_OFFSET[playerIdx] + stepPos) % 52;
}

function getMovableTokens(playerIdx, diceVal) {
    const p = gameState.players[playerIdx];
    if (!p || p.type === 'off') return [];
    const movable = [];
    p.tokens.forEach((pos, idx) => {
        if (pos === -1 && diceVal === 6) {
            movable.push(idx);
        } else if (pos >= 0 && pos + diceVal <= 56) {
            movable.push(idx);
        }
    });
    return movable;
}

function getNextActivePlayer(currentTurn) {
    for (let i = 1; i <= 4; i++) {
        const candidate = (currentTurn + i) % 4;
        const p = gameState.players[candidate];
        if (p.type !== 'off' && !gameState.winners.includes(candidate)) {
            return candidate;
        }
    }
    return currentTurn;
}

function countActivePlayers() {
    return gameState.players.filter(p => p.type !== 'off').length;
}

/**
 * HOST AUTHORITATIVE ACTIONS
 */
function executeRollDice(playerIdx, forcedVal = null) {
    if (!gameState.started) return false;
    if (gameState.turn !== playerIdx || gameState.hasRolled) return false;

    const diceVal = forcedVal || (Math.floor(Math.random() * 6) + 1);
    gameState.dice = diceVal;
    gameState.hasRolled = true;

    if (diceVal === 6) {
        gameState.consecutiveSixes += 1;
    } else {
        gameState.consecutiveSixes = 0;
    }

    // Three consecutive 6s -> forfeit turn
    if (gameState.consecutiveSixes >= 3) {
        gameState.consecutiveSixes = 0;
        gameState.statusMsg = `${gameState.players[playerIdx].name} rolled three 6s!`;
        gameState.subMsg = 'Turn forfeited';
        advanceTurnAfterDelay(playerIdx);
        return true;
    }

    const movable = getMovableTokens(playerIdx, diceVal);
    if (movable.length === 0) {
        gameState.statusMsg = `${gameState.players[playerIdx].name} rolled ${diceVal}`;
        gameState.subMsg = 'No valid moves';
        advanceTurnAfterDelay(playerIdx);
        return true;
    }

    gameState.statusMsg = `${gameState.players[playerIdx].name} rolled ${diceVal}`;
    gameState.subMsg = movable.length === 1 ? 'Moving token...' : 'Select a glowing token';

    // Auto-move if only 1 legal option or if AI
    if (movable.length === 1) {
        setTimeout(() => {
            if (isHostOrLocal() && gameState.turn === playerIdx && gameState.hasRolled) {
                executeMoveToken(playerIdx, movable[0]);
            }
        }, 420);
    } else if (gameState.players[playerIdx].type === 'ai') {
        setTimeout(() => {
            if (isHostOrLocal() && gameState.turn === playerIdx && gameState.hasRolled) {
                const best = chooseBestAIMove(playerIdx, diceVal, movable);
                executeMoveToken(playerIdx, best);
            }
        }, 550);
    }

    return true;
}

function advanceTurnAfterDelay(fromPlayerIdx) {
    setTimeout(() => {
        if (!isHostOrLocal()) return;
        if (gameState.turn !== fromPlayerIdx) return;
        const next = getNextActivePlayer(fromPlayerIdx);
        gameState.turn = next;
        gameState.dice = null;
        gameState.hasRolled = false;
        gameState.consecutiveSixes = 0;
        gameState.statusMsg = `${gameState.players[next].name}'s Turn`;
        gameState.subMsg = gameState.players[next].type === 'ai' ? 'AI thinking...' : 'Tap dice to roll';
        syncAndRenderGame('step');
        triggerAIIfNeeded();
    }, 850);
}

function executeMoveToken(playerIdx, tokenIdx) {
    if (!gameState.started) return false;
    if (gameState.turn !== playerIdx || !gameState.hasRolled || gameState.dice === null) return false;

    const movable = getMovableTokens(playerIdx, gameState.dice);
    if (!movable.includes(tokenIdx)) return false;

    const p = gameState.players[playerIdx];
    const diceVal = gameState.dice;
    const oldPos = p.tokens[tokenIdx];
    const newPos = (oldPos === -1) ? 0 : (oldPos + diceVal);
    p.tokens[tokenIdx] = newPos;

    let soundEvent = 'step';
    let bonusTurn = (diceVal === 6);

    // Check capture on outer track (0..50) if not a safe square
    const newGlobalIdx = getGlobalTrackIndex(playerIdx, newPos);
    if (newGlobalIdx !== -1 && !SAFE_GLOBAL_INDICES.has(newGlobalIdx)) {
        for (let oppIdx = 0; oppIdx < 4; oppIdx++) {
            if (oppIdx === playerIdx) continue;
            const opp = gameState.players[oppIdx];
            if (opp.type === 'off') continue;
            opp.tokens.forEach((oppPos, oppTokIdx) => {
                if (getGlobalTrackIndex(oppIdx, oppPos) === newGlobalIdx) {
                    opp.tokens[oppTokIdx] = -1; // Send opponent back to yard
                    bonusTurn = true;
                    soundEvent = 'capture';
                }
            });
        }
    }

    // Check if token reached home (56)
    if (newPos === 56) {
        bonusTurn = true;
        if (soundEvent !== 'capture') soundEvent = 'home';
    }

    // Check if player finished all 4 tokens
    if (p.tokens.every(t => t === 56) && !gameState.winners.includes(playerIdx)) {
        gameState.winners.push(playerIdx);
        soundEvent = 'win';
        bonusTurn = false;
    }

    // Check if match is over
    const activeCount = countActivePlayers();
    const targetWinners = Math.max(1, activeCount - 1);
    if (gameState.winners.length >= targetWinners) {
        // Add remaining active player as last rank
        gameState.players.forEach((pl, idx) => {
            if (pl.type !== 'off' && !gameState.winners.includes(idx)) {
                gameState.winners.push(idx);
            }
        });
        gameState.started = false;
        gameState.dice = null;
        gameState.hasRolled = false;
        gameState.statusMsg = 'Match Over!';
        gameState.subMsg = `${gameState.players[gameState.winners[0]].name} won 1st place!`;
        syncAndRenderGame('win');
        return true;
    }

    // Next turn or bonus turn
    if (bonusTurn && !gameState.winners.includes(playerIdx)) {
        gameState.dice = null;
        gameState.hasRolled = false;
        gameState.statusMsg = `${p.name} gets a Bonus Roll!`;
        gameState.subMsg = 'Tap dice again';
    } else {
        const next = getNextActivePlayer(playerIdx);
        gameState.turn = next;
        gameState.dice = null;
        gameState.hasRolled = false;
        gameState.consecutiveSixes = 0;
        gameState.statusMsg = `${gameState.players[next].name}'s Turn`;
        gameState.subMsg = gameState.players[next].type === 'ai' ? 'AI thinking...' : 'Tap dice to roll';
    }

    syncAndRenderGame(soundEvent);
    triggerAIIfNeeded();
    return true;
}

function chooseBestAIMove(playerIdx, diceVal, movable) {
    let bestToken = movable[0];
    let bestScore = -999;

    for (const tokIdx of movable) {
        const curPos = gameState.players[playerIdx].tokens[tokIdx];
        const nextPos = curPos === -1 ? 0 : curPos + diceVal;
        let score = nextPos;

        if (curPos === -1) score += 60; // Bring out of yard
        if (nextPos === 56) score += 100; // Reach home

        const gIdx = getGlobalTrackIndex(playerIdx, nextPos);
        if (gIdx !== -1) {
            if (SAFE_GLOBAL_INDICES.has(gIdx)) score += 35;
            // Check capture opportunity
            for (let opp = 0; opp < 4; opp++) {
                if (opp === playerIdx) continue;
                gameState.players[opp].tokens.forEach(oppPos => {
                    if (getGlobalTrackIndex(opp, oppPos) === gIdx && !SAFE_GLOBAL_INDICES.has(gIdx)) {
                        score += 120;
                    }
                });
            }
        }
        if (score > bestScore) {
            bestScore = score;
            bestToken = tokIdx;
        }
    }
    return bestToken;
}

function triggerAIIfNeeded() {
    if (!isHostOrLocal() || !gameState.started) return;
    const curPlayer = gameState.players[gameState.turn];
    if (curPlayer && curPlayer.type === 'ai' && !gameState.hasRolled) {
        setTimeout(() => {
            if (isHostOrLocal() && gameState.started && gameState.turn === COLORS.indexOf(curPlayer.color) && !gameState.hasRolled) {
                animateDiceAndRoll(COLORS.indexOf(curPlayer.color));
            }
        }, 650);
    }
}
