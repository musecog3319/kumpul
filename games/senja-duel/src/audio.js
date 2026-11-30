// Tiny synthesised sound effects: no audio files, just an oscillator
// and a noise buffer shaped per effect. Created lazily on the first
// user gesture so the browser never blocks it, and every call is
// guarded — a silent machine must never break the game.

let context = null;
let noiseBuffer = null;

export function unlockAudio() {
  try {
    if (!context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      context = new AudioCtor();
      const length = context.sampleRate * 0.25;
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    if (context.state === 'suspended') context.resume();
  } catch {
    context = null;
  }
}

function tone(frequency, seconds, type, volume, slideTo) {
  if (!context) return;
  try {
    const osc = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + seconds);
  } catch { /* sound is decoration only */ }
}

function noise(seconds, volume, filterFrequency) {
  if (!context || !noiseBuffer) return;
  try {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(now);
    source.stop(now + seconds);
  } catch { /* sound is decoration only */ }
}

export const sfx = {
  swing() { noise(0.09, 0.10, 2400); },
  hit() { noise(0.08, 0.22, 900); tone(150, 0.09, 'square', 0.12, 60); },
  heavyHit() { noise(0.16, 0.30, 600); tone(95, 0.18, 'square', 0.18, 40); },
  block() { tone(880, 0.06, 'triangle', 0.14, 620); noise(0.04, 0.08, 3200); },
  jump() { tone(300, 0.10, 'sine', 0.06, 520); },
  ko() { tone(220, 0.5, 'sawtooth', 0.16, 36); noise(0.4, 0.2, 400); },
  bell() { tone(1180, 0.35, 'sine', 0.12, 1170); },
};
