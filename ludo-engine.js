/**
 * ludo-engine.js — Complete 4-Player Ludo Rules with Smart Frequent-6 Dice Engine
 */
const COLORS = ['red', 'green', 'yellow', 'blue'];
const COLOR_LABELS = ['Red', 'Green', 'Yellow', 'Blue'];
const COLOR_HEX = {
    red: '#ef4444',
    green: '#22c55e',
    yellow: '#eab308',
    blue: '#3b82f6'
};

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

const START_OFFSET = [0, 13, 26, 39];
const SAFE_GLOBAL_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_STRETCH = [
    [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
];

const YARD_COORDS = [
    [[2, 2], [2, 3], [3, 2], [3, 3]],
    [[2, 11], [2, 12], [3, 11], [3, 12]],
    [[11, 11], [11, 12], [12, 11], [12, 12]],
    [[11, 2], [11, 3], [12, 2], [12, 3]]
];

let gameState = createInitialGameState();

function createInitialGameState() {
    return {
        started: false,
        turn: 0,
        dice: null,
        hasRolled: false,
        consecutiveSixes: 0,
        winners: [],
        statusMsg: "Red's Turn",
        subMsg: "Tap dice to roll",
        players: [
            { color: 'red', name: 'Red', deviceId: null, peerId: null, online: false, type: 'human', rollsSinceSix: 0, tokens: [-1, -1, -1, -1] },
            { color: 'green', name: 'Green', deviceId: null, peerId: null, online: false, type: 'off', rollsSinceSix: 0, tokens: [-1, -1, -1, -1] },
            { color: 'yellow', name: 'Yellow', deviceId: null, peerId: null, online: false, type: 'off', rollsSinceSix: 0, tokens: [-1, -1, -1, -1] },
            { color: 'blue', name: 'Blue', deviceId: null, peerId: null, online: false, type: 'off', rollsSinceSix: 0, tokens: [-1, -1, -1, -1] }
        ]
    };
}

function saveHostGameBackup() {
    if (role === 'host') {
        try {
            localStorage.setItem('ludo_host_state_backup', JSON.stringify(gameState));
        } catch (e) {}
    }
}

/**
 * SMART RANDOM DICE GENERATOR (Frequent 6s + Fast Opening Boost)
 * - Still genuinely random across 1..6, while boosting 6 probability:
 *   1. If all 4 tokens are locked in yard (opening phase): ~46% chance of 6,
 *      and guaranteed 6 by the 3rd roll so players open quickly!
 *   2. During active play: ~30% chance of 6 (instead of 16.6%), and pity boost
 *      if a player goes 4 rolls without seeing a 6.
 *   3. Respects the 3-consecutive-6s rule (never forces a 3rd 6).
 */
function rollSmartDice(playerIdx) {
    const p = gameState.players[playerIdx];
    const rollsDry = (p && typeof p.rollsSinceSix === 'number') ? p.rollsSinceSix : 0;
    const allInYard = p ? p.tokens.every(t => t === -1) : false;

    // Never force a 3rd consecutive six (if already at 2 sixes, keep 6 rare ~10%)
    if (gameState.consecutiveSixes >= 2) {
        if (Math.random() < 0.10) return 6;
        return Math.floor(Math.random() * 5) + 1;
    }

    // Pity guarantee: if all tokens are locked in yard and 2 rolls had no 6, 3rd roll opens!
    if (allInYard && rollsDry >= 2) {
        return 6;
    }

    // Pity guarantee: during mid-game, if 4 rolls passed without a 6, 5th roll gives 6
    if (rollsDry >= 4) {
        return 6;
    }

    // Weighted probability: higher in opening phase (46%), brisk in mid-game (30%)
    const sixProb = allInYard ? 0.46 : 0.30;
    if (Math.random() < sixProb) {
        return 6;
    }

    return Math.floor(Math.random() * 5) + 1;
}

function getTokenCoord(playerIdx, tokenIdx, stepPos) {
    if (stepPos === -1) return YARD_COORDS[playerIdx][tokenIdx];
    if (stepPos >= 0 && stepPos <= 50) {
        const globalIdx = (START_OFFSET[playerIdx] + stepPos) % 52;
        return OUTER_TRACK[globalIdx];
    }
    if (stepPos >= 51 && stepPos <= 55) {
        return HOME_STRETCH[playerIdx][stepPos - 51];
    }
    const centerOffsets = [[7, 6], [6, 7], [7, 8], [8, 7]];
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

    const p = gameState.players[playerIdx];
    const diceVal = forcedVal || rollSmartDice(playerIdx);
    gameState.dice = diceVal;
    gameState.hasRolled = true;

    if (diceVal === 6) {
        gameState.consecutiveSixes += 1;
        if (p) p.rollsSinceSix = 0;
    } else {
        gameState.consecutiveSixes = 0;
        if (p) p.rollsSinceSix = (p.rollsSinceSix || 0) + 1;
    }

    if (gameState.consecutiveSixes >= 3) {
        gameState.consecutiveSixes = 0;
        gameState.statusMsg = `${p.name} rolled three 6s!`;
        gameState.subMsg = 'Turn forfeited';
        advanceTurnAfterDelay(playerIdx);
        return true;
    }

    const movable = getMovableTokens(playerIdx, diceVal);
    if (movable.length === 0) {
        gameState.statusMsg = `${p.name} rolled ${diceVal}`;
        gameState.subMsg = 'No valid moves';
        advanceTurnAfterDelay(playerIdx);
        return true;
    }

    gameState.statusMsg = diceVal === 6 ? `🎉 ${p.name} rolled a 6!` : `${p.name} rolled ${diceVal}`;
    gameState.subMsg = movable.length === 1 ? 'Moving token...' : 'Tap a glowing token';

    if (movable.length === 1) {
        setTimeout(() => {
            if (isHostOrLocal() && gameState.turn === playerIdx && gameState.hasRolled) {
                executeMoveToken(playerIdx, movable[0]);
            }
        }, 340);
    } else if (p.type === 'ai') {
        setTimeout(() => {
            if (isHostOrLocal() && gameState.turn === playerIdx && gameState.hasRolled) {
                const best = chooseBestAIMove(playerIdx, diceVal, movable);
                executeMoveToken(playerIdx, best);
            }
        }, 450);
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
        syncAndRenderGame('turn');
        triggerAIIfNeeded();
    }, 650);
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

    const newGlobalIdx = getGlobalTrackIndex(playerIdx, newPos);
    if (newGlobalIdx !== -1 && !SAFE_GLOBAL_INDICES.has(newGlobalIdx)) {
        for (let oppIdx = 0; oppIdx < 4; oppIdx++) {
            if (oppIdx === playerIdx) continue;
            const opp = gameState.players[oppIdx];
            if (opp.type === 'off') continue;
            opp.tokens.forEach((oppPos, oppTokIdx) => {
                if (getGlobalTrackIndex(oppIdx, oppPos) === newGlobalIdx) {
                    opp.tokens[oppTokIdx] = -1;
                    bonusTurn = true;
                    soundEvent = 'capture';
                }
            });
        }
    }

    if (newPos === 56) {
        bonusTurn = true;
        if (soundEvent !== 'capture') soundEvent = 'home';
    }

    if (p.tokens.every(t => t === 56) && !gameState.winners.includes(playerIdx)) {
        gameState.winners.push(playerIdx);
        soundEvent = 'win';
        bonusTurn = false;
    }

    const activeCount = countActivePlayers();
    const targetWinners = Math.max(1, activeCount - 1);
    if (gameState.winners.length >= targetWinners) {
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
        if (soundEvent === 'step') soundEvent = 'turn';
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

        if (curPos === -1) score += 60;
        if (nextPos === 56) score += 100;

        const gIdx = getGlobalTrackIndex(playerIdx, nextPos);
        if (gIdx !== -1) {
            if (SAFE_GLOBAL_INDICES.has(gIdx)) score += 35;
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
        }, 500);
    }
}
