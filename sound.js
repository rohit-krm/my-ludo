/**
 * sound.js — Ludo King Style Crisp Wood-Board, Dice Rattle & Celebration Synthesizer
 */
let audioCtx = null;
let isMuted = localStorage.getItem('ludo_muted') === 'true';

function ensureAudio() {
    if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
}

function toggleSound() {
    isMuted = !isMuted;
    localStorage.setItem('ludo_muted', String(isMuted));
    updateSoundIcon();
}

function updateSoundIcon() {
    const icon = document.getElementById('menu-sound-icon');
    const label = document.getElementById('menu-sound-label');
    if (icon) {
        icon.className = isMuted ? 'fa-solid fa-volume-xmark text-red-400' : 'fa-solid fa-volume-high text-amber-300';
    }
    if (label) {
        label.innerText = isMuted ? 'Sound: OFF' : 'Sound: ON';
    }
}

function playTone(freq, type, duration, gainVal = 0.14) {
    if (isMuted) return;
    ensureAudio();
    if (!audioCtx) return;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
}

function playSound(event) {
    if (isMuted) return;
    if (event === 'dice') {
        // Multi-tap wooden dice shake sound
        [0, 65, 130, 195, 260, 325].forEach((delay, idx) => {
            setTimeout(() => playTone(260 + (idx % 3) * 95, 'triangle', 0.055, 0.15), delay);
        });
    } else if (event === 'six') {
        playTone(523.25, 'sine', 0.09, 0.17);
        setTimeout(() => playTone(659.25, 'sine', 0.09, 0.17), 70);
        setTimeout(() => playTone(1046.5, 'triangle', 0.24, 0.19), 140);
    } else if (event === 'step') {
        // Crisp wooden tap for every single square moved
        playTone(640, 'sine', 0.055, 0.13);
    } else if (event === 'capture') {
        playTone(280, 'sawtooth', 0.13, 0.18);
        setTimeout(() => playTone(150, 'sawtooth', 0.25, 0.2), 95);
    } else if (event === 'home') {
        playTone(523.25, 'sine', 0.1, 0.16);
        setTimeout(() => playTone(659.25, 'sine', 0.1, 0.16), 80);
        setTimeout(() => playTone(783.99, 'sine', 0.22, 0.18), 160);
    } else if (event === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            setTimeout(() => playTone(f, 'triangle', 0.28, 0.18), idx * 105);
        });
    } else if (event === 'turn') {
        playTone(620, 'sine', 0.08, 0.12);
        setTimeout(() => playTone(840, 'sine', 0.12, 0.12), 75);
    }
}
