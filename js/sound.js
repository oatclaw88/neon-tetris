/* ===== Neon Tetris — synthesized sound (Web Audio API, no external files) ===== */
(() => {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicNodes = null;
  let musicPlaying = false;

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }

  // resume on first user gesture (autoplay policy)
  function unlock() {
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // generic tone
  function tone({freq=440, type='sine', dur=0.12, vol=0.3, slideTo=null, delay=0, attack=0.005}={}) {
    if (muted) return;
    ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // noise burst (for percussive / hard drop thud)
  function noise({dur=0.1, vol=0.3, lp=1200, delay=0}={}) {
    if (muted) return;
    ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const frames = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i=0;i<frames;i++) data[i] = (Math.random()*2-1) * (1 - i/frames);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value=lp;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
  }

  const SFX = {
    move:   () => tone({freq:240, type:'square', dur:0.05, vol:0.12}),
    rotate: () => tone({freq:520, type:'triangle', dur:0.07, vol:0.16, slideTo:660}),
    soft:   () => tone({freq:180, type:'sine', dur:0.04, vol:0.08}),
    drop:   () => { noise({dur:0.12, vol:0.25, lp:900}); tone({freq:120, type:'sine', dur:0.12, vol:0.25, slideTo:60}); },
    hold:   () => tone({freq:660, type:'triangle', dur:0.08, vol:0.16}),
    lock:   () => tone({freq:300, type:'square', dur:0.06, vol:0.14, slideTo:200}),
    clear1: () => arpeggio([523,659,784], 0.07, 'triangle', 0.2),
    clear2: () => arpeggio([523,659,784,1047], 0.07, 'triangle', 0.22),
    clear3: () => arpeggio([523,659,784,1047,1319], 0.06, 'triangle', 0.24),
    tetris: () => { arpeggio([392,523,659,784,1047,1319], 0.06, 'sawtooth', 0.22); noise({dur:0.4, vol:0.15, lp:3000}); },
    levelup:() => arpeggio([523,659,784,1047], 0.09, 'square', 0.2),
    over:   () => { arpeggio([523,415,330,247], 0.18, 'sawtooth', 0.25); },
    start:  () => arpeggio([392,523,659,784], 0.08, 'triangle', 0.22),
  };

  function arpeggio(freqs, step, type, vol) {
    freqs.forEach((f,i)=> tone({freq:f, type, dur:step*1.6, vol, delay:i*step}));
  }

  // ---- simple generative background music (lo-fi arpeggio loop) ----
  // A minor pentatonic vibe, light & not annoying.
  const SCALE = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33];
  let musicTimer = null;
  let stepIdx = 0;

  function startMusic() {
    ensure();
    if (!ctx || musicPlaying || muted) return;
    musicPlaying = true;
    stepIdx = 0;
    const bpm = 96;
    const stepMs = (60 / bpm / 2) * 1000; // eighth notes
    musicTimer = setInterval(() => {
      if (!musicPlaying || muted || !ctx) return;
      const t = ctx.currentTime;
      // bass note every 4 steps
      if (stepIdx % 4 === 0) {
        const bass = 110; // A2
        tone({freq:bass, type:'sine', dur:0.5, vol:0.08});
      }
      // arpeggio note
      const note = SCALE[(stepIdx*3) % SCALE.length];
      tone({freq:note, type:'triangle', dur:0.22, vol:0.05});
      // occasional higher sparkle
      if (stepIdx % 8 === 4) {
        tone({freq:note*2, type:'sine', dur:0.18, vol:0.04});
      }
      stepIdx++;
    }, stepMs);
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  function setMuted(m) {
    muted = m;
    if (m) stopMusic();
  }
  function isMuted(){ return muted; }

  // expose
  window.SFX = SFX;
  window.Sound = { unlock, startMusic, stopMusic, setMuted, isMuted };
})();
