/**
 * sound.js — Lightweight Web Audio API Synthesizer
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
    const icon = document.getElementById('sound-icon');
    if (icon) {
        icon.className = isMuted ? 'fa-solid fa-volume-xmark text-red-400' : 'fa-solid fa-volume-high';
    }
}

function playTone(freq, type, duration, gainVal = 0.12) {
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
        playTone(320, 'triangle', 0.08, 0.12);
        setTimeout(() => playTone(480, 'triangle', 0.08, 0.12), 70);
    } else if (event === 'step') {
        playTone(540, 'sine', 0.07, 0.1);
    } else if (event === 'capture') {
        playTone(220, 'sawtooth', 0.15, 0.16);
        setTimeout(() => playTone(140, 'sawtooth', 0.25, 0.18), 110);
    } else if (event === 'home') {
        playTone(523.25, 'sine', 0.12, 0.14);
        setTimeout(() => playTone(659.25, 'sine', 0.12, 0.14), 100);
        setTimeout(() => playTone(783.99, 'sine', 0.25, 0.16), 200);
    } else if (event === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
            setTimeout(() => playTone(f, 'triangle', 0.28, 0.16), idx * 120);
        });
    } else if (event === 'turn') {
        playTone(660, 'sine', 0.11, 0.14);
        setTimeout(() => playTone(880, 'sine', 0.15, 0.14), 90);
    }
}
