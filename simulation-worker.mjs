import { parentPort } from 'node:worker_threads';
import { TickSimulator } from './simulation-core.mjs';

const simulator = new TickSimulator();
let revision = 0;
let nextTickAt = 0;
let lastTpsAt = performance.now();
let lastTpsTick = 0;
let tps = 0;
let busy = false;
let lastPublishAt = 0;
let timer = null;
let immediateQueued = false;
let tickMs = 0;
let frameMs = 0;
let frames = 0;
let performanceSample = null;

function publish(force = false) {
  if (!revision || (!force && (simulator.paused || !simulator.active))) return;
  const now = performance.now();
  if (!force && now - lastPublishAt < 33) return;
  lastPublishAt = now;
  const state = simulator.state();
  parentPort.postMessage({ type:'state', revision, tps, performanceSample, ...state });
  frameMs += performance.now() - now;
  frames++;
}

function schedule(delay = 0) {
  if (timer) { clearTimeout(timer); timer = null; }
  if (delay <= 0) {
    if (immediateQueued) return;
    immediateQueued = true;
    setImmediate(() => { immediateQueued = false; loop(); });
  } else {
    timer = setTimeout(() => { timer = null; loop(); }, delay);
  }
}

function loop() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (busy) return;
  busy = true;
  const started = performance.now();
  if (simulator.active && !simulator.paused) {
    const period = simulator.tickPeriod;
    const unlimited = simulator.unlimitedTicks;
    if (!nextTickAt) nextTickAt = started + period;
    let batch = 0;
    while (batch < 10000 && (unlimited || performance.now() >= nextTickAt)) {
      simulator.tickOnce();
      if (!unlimited) nextTickAt += period;
      batch++;
      if (performance.now() - started >= 8) break;
    }
  } else {
    nextTickAt = 0;
  }

  const now = performance.now();
  tickMs += now - started;
  if (now - lastTpsAt >= 500) {
    const ticks = simulator.tick - lastTpsTick;
    const sampleMs = now - lastTpsAt;
    tps = simulator.paused || !simulator.active ? 0 : ticks * 1000 / sampleMs;
    if (tps > 0) {
      performanceSample = {
        sampleMs, ticks, tps, tickMs, frames, frameMs,
        feedbackMs:simulator.feedbackMs,
        feedbackPassesSkipped:simulator.feedbackPassesSkipped,
        feedbackStableSkips:simulator.feedbackStableSkips,
        feedbackPasses:simulator.feedbackPasses,
        feedbackRestarts:simulator.feedbackRestarts,
        feedbackTableHits:simulator.feedbackTableHits,
        transitionTableHits:simulator.transitionTableHits,
        hottestFeedback:simulator.hottestFeedback,
        displayCacheHits:simulator.displayCacheHits,
      };
    }
    resetPerformanceSample(now);
  }
  publish();
  busy = false;
  if (simulator.active && !simulator.paused) {
    schedule(simulator.unlimitedTicks ? 0 : Math.max(0, nextTickAt - performance.now()));
  }
  else schedule(100);
}

function resetPerformanceSample(now) {
  lastTpsAt = now;
  lastTpsTick = simulator.tick;
  tickMs = frameMs = frames = 0;
  simulator.feedbackMs = simulator.displayCacheHits = 0;
  simulator.feedbackPassesSkipped = simulator.feedbackStableSkips = 0;
  simulator.feedbackPasses = simulator.feedbackRestarts = 0;
  simulator.feedbackTableHits = 0;
  simulator.transitionTableHits = 0;
  simulator.hottestFeedback = null;
}

parentPort.on('message', message => {
  if (message.type === 'configure') {
    simulator.configure(message.config);
    revision = message.revision || revision + 1;
    parentPort.postMessage({type:'layout', revision, layout:simulator.layout});
    nextTickAt = simulator.active && !simulator.paused ? performance.now() + simulator.tickPeriod : 0;
    performanceSample = null;
    resetPerformanceSample(performance.now());
    if (simulator.paused || !simulator.active) tps = 0;
    publish(true);
    schedule(0);
  } else if (message.type === 'control') {
    const paused = !!message.paused;
    const active = !!message.active;
    if (paused === simulator.paused && active === simulator.active) return;
    simulator.paused = paused;
    simulator.active = active;
    nextTickAt = simulator.active && !simulator.paused ? performance.now() + simulator.tickPeriod : 0;
    resetPerformanceSample(performance.now());
    if (simulator.paused || !simulator.active) tps = 0;
    publish(true);
    schedule(0);
  } else if (message.type === 'step' && simulator.paused && simulator.active) {
    simulator.tickOnce();
    publish(true);
  }
});

schedule(0);
