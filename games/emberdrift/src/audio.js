// Tiny synthesized sound effects on WebAudio — no audio files, nothing to load.
// The context is created lazily on the first user gesture, as browsers require.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = 0.22;
    master.connect(context.destination);
    return true;
  }

  /** One soft oscillator blip with an exponential decay. */
  function tone(frequency, seconds, type = 'sine', volume = 1, slideTo = null, delay = 0) {
    if (muted || !ensure()) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    collect(combo) {
      const base = 520 + Math.min(combo, 8) * 60;
      tone(base, 0.12, 'sine', 0.9, base * 1.5);
      tone(base * 2, 0.08, 'triangle', 0.35, null, 0.03);
    },
    burn() {
      tone(220, 0.18, 'sawtooth', 0.5, 60);
      tone(880, 0.1, 'square', 0.25, 220, 0.02);
    },
    hurt() {
      tone(300, 0.25, 'sawtooth', 0.6, 90);
    },
    dash() {
      tone(340, 0.14, 'triangle', 0.45, 760);
    },
    wave() {
      tone(392, 0.14, 'triangle', 0.6);
      tone(523, 0.14, 'triangle', 0.6, null, 0.1);
      tone(659, 0.2, 'triangle', 0.6, null, 0.2);
    },
    win() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((note, index) => tone(note, 0.24, 'triangle', 0.65, null, index * 0.13));
    },
    lose() {
      const notes = [392, 330, 262, 196];
      notes.forEach((note, index) => tone(note, 0.26, 'triangle', 0.6, null, index * 0.15));
    },
  };
}
