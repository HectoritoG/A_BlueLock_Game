(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLFixedStepLoop = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const DEFAULTS = {
    // The simulation advances in fixed steps. The page picks the step from the
    // measured display refresh rate so the per-frame physics keeps its original
    // pace; 60 Hz is the safe fallback.
    stepMs: 1000 / 60,
    // After a long stall the loop does not try to replay every missed step:
    // that would freeze the page and then fast-forward the match.
    maxSteps: 4,
    // A single frame never accounts for more than this much elapsed time.
    maxFrameMs: 250
  };

  // Common display refresh rates. A measured rate is snapped to one of these
  // when it is close, so small timestamp jitter does not create odd steps.
  const COMMON_REFRESH_RATES = [60, 75, 90, 100, 120, 144, 165, 240];

  // Turns a measured refresh rate into the simulation rate. The result is
  // clamped so an occluded or throttled tab cannot make the match run at an
  // absurd rate.
  function resolveSimHz(measuredHz, options) {
    const opts = options || {};
    const minHz = Number(opts.minHz) > 0 ? Number(opts.minHz) : 60;
    const maxHz = Number(opts.maxHz) > 0 ? Number(opts.maxHz) : 165;
    let hz = Number(measuredHz);
    if (!Number.isFinite(hz) || hz <= 0) hz = minHz;

    let best = hz;
    let bestDiff = Infinity;
    for (let i = 0; i < COMMON_REFRESH_RATES.length; i++) {
      const rate = COMMON_REFRESH_RATES[i];
      const diff = Math.abs(rate - hz);
      if (diff < bestDiff) { bestDiff = diff; best = rate; }
    }
    // Only snap when the measurement is close to a known rate. An unusual
    // display rate is kept as measured.
    if (bestDiff <= hz * 0.08) hz = best;

    return Math.max(minHz, Math.min(maxHz, Math.round(hz)));
  }

  // Accumulates real elapsed time and converts it into a whole number of fixed
  // simulation steps. Keeping this logic in a pure module makes the frame rate
  // behaviour testable without a browser.
  function createFixedStepLoop(options) {
    const opts = options || {};
    const stepMs = Number(opts.stepMs) > 0 ? Number(opts.stepMs) : DEFAULTS.stepMs;
    const maxSteps = Math.max(1, Math.floor(Number(opts.maxSteps) || DEFAULTS.maxSteps));
    const maxFrameMs = Math.max(stepMs, Number(opts.maxFrameMs) || DEFAULTS.maxFrameMs);

    let accumulator = 0;
    let droppedSteps = 0;

    function reset() {
      accumulator = 0;
    }

    function advance(elapsedMs) {
      let elapsed = Number(elapsedMs);
      if (!Number.isFinite(elapsed) || elapsed < 0) elapsed = 0;
      if (elapsed > maxFrameMs) elapsed = maxFrameMs;

      accumulator += elapsed;
      let steps = Math.floor(accumulator / stepMs);

      if (steps > maxSteps) {
        // The machine could not keep up (or the tab was frozen). Drop the
        // backlog instead of simulating it in a burst.
        droppedSteps += steps - maxSteps;
        steps = maxSteps;
        accumulator = 0;
      } else {
        accumulator -= steps * stepMs;
        // Floating point can leave a tiny negative remainder.
        if (accumulator < 0) accumulator = 0;
      }

      return steps;
    }

    function getAccumulator() {
      return accumulator;
    }

    function getDroppedSteps() {
      return droppedSteps;
    }

    return {
      advance: advance,
      reset: reset,
      getAccumulator: getAccumulator,
      getDroppedSteps: getDroppedSteps,
      stepMs: stepMs,
      maxSteps: maxSteps,
      maxFrameMs: maxFrameMs
    };
  }

  return {
    DEFAULTS: DEFAULTS,
    COMMON_REFRESH_RATES: COMMON_REFRESH_RATES,
    resolveSimHz: resolveSimHz,
    createFixedStepLoop: createFixedStepLoop
  };
});
