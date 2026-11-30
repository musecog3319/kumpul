// All sound is synthesised with WebAudio: no audio files, nothing fetched. The context is
// created lazily on the first user gesture (browsers refuse it earlier), every call is safe
// before that, and M mutes the master gain. A tiny step-sequenced pad loop plays underneath.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;
  let sirenOsc = null;
  let sirenGain = null;
  let sirenLfo = null;
  let musicTimer = 0;
  let musicStep = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol = 0.25, freq = 1200, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  // A slow minor-key pad progression (Am - F - C - G as root notes), one chord every 2 s.
  const CHORDS = [
    [110.0, 220.0, 261.63, 329.63],
    [87.31, 174.61, 220.0, 261.63],
    [98.0, 196.0, 246.94, 293.66],
    [130.81, 196.0, 261.63, 329.63],
  ];

  function playChord(step) {
    const chord = CHORDS[step % CHORDS.length];
    for (const freq of chord) tone(freq, 2.1, 'triangle', 0.045);
    tone(chord[0] / 2, 1.9, 'sine', 0.07);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Called every frame: drives the music loop. */
    update(dt) {
      if (!ctx || muted) return;
      musicTimer -= dt;
      if (musicTimer <= 0) {
        musicTimer = 2;
        playChord(musicStep);
        musicStep += 1;
      }
    },
    engine(on, speedRatio) {
      if (!ensure()) return;
      if (on && !engineOsc) {
        engineOsc = ctx.createOscillator();
        engineGain = ctx.createGain();
        engineOsc.type = 'sawtooth';
        engineOsc.frequency.value = 55;
        engineGain.gain.value = 0.05;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        engineOsc.connect(filter).connect(engineGain).connect(master);
        engineOsc.start();
      } else if (!on && engineOsc) {
        engineOsc.stop();
        engineOsc.disconnect();
        engineOsc = null;
        engineGain = null;
      }
      if (engineOsc) {
        engineOsc.frequency.value = 50 + Math.abs(speedRatio) * 130;
        engineGain.gain.value = 0.035 + Math.abs(speedRatio) * 0.05;
      }
    },
    siren(on) {
      if (!ensure()) return;
      if (on && !sirenOsc) {
        sirenOsc = ctx.createOscillator();
        sirenGain = ctx.createGain();
        sirenLfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        sirenOsc.type = 'triangle';
        sirenOsc.frequency.value = 800;
        sirenLfo.frequency.value = 0.7;
        lfoGain.gain.value = 160;
        sirenLfo.connect(lfoGain).connect(sirenOsc.frequency);
        sirenGain.gain.value = 0.028;
        sirenOsc.connect(sirenGain).connect(master);
        sirenOsc.start();
        sirenLfo.start();
      } else if (!on && sirenOsc) {
        sirenOsc.stop();
        sirenLfo.stop();
        sirenOsc.disconnect();
        sirenOsc = null;
        sirenGain = null;
        sirenLfo = null;
      }
    },
    horn() {
      tone(340, 0.16, 'square', 0.08);
      tone(425, 0.16, 'square', 0.06);
    },
    punch() {
      noise(0.09, 0.3, 500);
      tone(120, 0.09, 'sine', 0.25, 50);
    },
    shot() {
      noise(0.14, 0.4, 2600);
      tone(190, 0.1, 'square', 0.18, 60);
    },
    dryFire() {
      tone(900, 0.04, 'square', 0.08);
    },
    crash(strength = 1) {
      noise(0.22, 0.22 * strength + 0.08, 800);
      tone(80, 0.2, 'sine', 0.2 * strength, 35);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.16);
      tone(990, 0.14, 'sine', 0.16, null, 0.07);
    },
    cash() {
      tone(880, 0.07, 'triangle', 0.15);
      tone(1174, 0.12, 'triangle', 0.15, null, 0.06);
    },
    complete() {
      tone(523, 0.14, 'triangle', 0.18);
      tone(659, 0.14, 'triangle', 0.18, null, 0.12);
      tone(784, 0.26, 'triangle', 0.2, null, 0.24);
    },
    fail() {
      tone(330, 0.2, 'triangle', 0.16, 220);
      tone(220, 0.34, 'triangle', 0.16, 147, 0.16);
    },
    door() {
      tone(180, 0.08, 'square', 0.1, 120);
      noise(0.06, 0.1, 900);
    },
    step() {
      noise(0.03, 0.03, 500);
    },
  };
}
