const tempoInput = document.getElementById("tempo");
const tempoValue = document.getElementById("tempoValue");
const sequencerEl = document.getElementById("sequencer");
const statusEl = document.getElementById("status");

const tracks = [
  { id: "kick", label: "Kick", type: "sine", freq: 58, decay: 0.24 },
  { id: "snare", label: "Snare", type: "triangle", freq: 192, decay: 0.12 },
  { id: "hat", label: "Hat", type: "square", freq: 420, decay: 0.04 },
  { id: "bass", label: "Bass", type: "sawtooth", freq: 95, decay: 0.3 }
];

const STEPS = 16;
const STORAGE_KEY = "pulse-sequencer-v1";

const state = {
  pattern: tracks.map(() => Array(STEPS).fill(false)),
  step: 0,
  timer: null,
  playing: false,
  audio: null
};

function ensureAudio() {
  if (!state.audio) {
    state.audio = new AudioContext();
  }
}

function savePattern() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.pattern));
}

function loadPattern() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) {
    return;
  }
  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed) && parsed.length === tracks.length) {
      state.pattern = parsed.map((row) => row.slice(0, STEPS).map(Boolean));
    }
  } catch {
    // Ignore malformed localStorage data.
  }
}

function stepMs() {
  const bpm = Number(tempoInput.value);
  return (60 / bpm / 4) * 1000;
}

function setTempoLabel() {
  tempoValue.textContent = `${tempoInput.value} BPM`;
}

function paintGrid() {
  const buttons = [...sequencerEl.querySelectorAll(".step")];
  for (const btn of buttons) {
    const trackIndex = Number(btn.dataset.track);
    const stepIndex = Number(btn.dataset.step);
    btn.dataset.active = state.pattern[trackIndex][stepIndex] ? "true" : "false";
    btn.classList.toggle("current", state.playing && state.step === stepIndex);
  }
}

function clickStep(event) {
  const btn = event.target.closest(".step");
  if (!btn) {
    return;
  }
  const trackIndex = Number(btn.dataset.track);
  const stepIndex = Number(btn.dataset.step);
  state.pattern[trackIndex][stepIndex] = !state.pattern[trackIndex][stepIndex];
  savePattern();
  paintGrid();
}

function renderGrid() {
  sequencerEl.textContent = "";

  tracks.forEach((track, trackIndex) => {
    const row = document.createElement("div");
    row.className = "row";

    const label = document.createElement("div");
    label.className = `track-label ${track.id}`;
    label.textContent = track.label;
    row.appendChild(label);

    for (let stepIndex = 0; stepIndex < STEPS; stepIndex += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step";
      btn.dataset.track = trackIndex.toString();
      btn.dataset.step = stepIndex.toString();
      row.appendChild(btn);
    }

    sequencerEl.appendChild(row);
  });

  sequencerEl.addEventListener("click", clickStep);
  paintGrid();
}

function playVoice(track, when) {
  if (!state.audio) {
    return;
  }

  const osc = state.audio.createOscillator();
  const gain = state.audio.createGain();
  const filter = state.audio.createBiquadFilter();

  osc.type = track.type;
  osc.frequency.setValueAtTime(track.freq, when);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(track.freq * 10, when);

  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(0.45, when + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + track.decay);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(state.audio.destination);

  osc.start(when);
  osc.stop(when + Math.max(track.decay + 0.06, 0.08));
}

function tick() {
  const now = state.audio.currentTime;

  tracks.forEach((track, index) => {
    if (state.pattern[index][state.step]) {
      playVoice(track, now + 0.005);
    }
  });

  paintGrid();
  state.step = (state.step + 1) % STEPS;
}

function stopPlayback() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  state.playing = false;
  state.step = 0;
  statusEl.textContent = "Stopped";
  paintGrid();
}

function startPlayback() {
  ensureAudio();
  if (state.audio.state === "suspended") {
    state.audio.resume();
  }

  if (state.timer) {
    clearInterval(state.timer);
  }

  state.playing = true;
  statusEl.textContent = "Playing";
  tick();
  state.timer = setInterval(tick, stepMs());
}

function randomizePattern() {
  state.pattern = tracks.map((track) => {
    const density = track.id === "hat" ? 0.55 : 0.26;
    return Array.from({ length: STEPS }, () => Math.random() < density);
  });
  savePattern();
  paintGrid();
}

function clearPattern() {
  state.pattern = tracks.map(() => Array(STEPS).fill(false));
  savePattern();
  paintGrid();
}

document.getElementById("start").addEventListener("click", startPlayback);
document.getElementById("stop").addEventListener("click", stopPlayback);
document.getElementById("random").addEventListener("click", randomizePattern);
document.getElementById("clear").addEventListener("click", clearPattern);

tempoInput.addEventListener("input", () => {
  setTempoLabel();
  if (state.playing) {
    startPlayback();
  }
});

loadPattern();
setTempoLabel();
renderGrid();
