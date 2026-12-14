(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLFixedStepLoop = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const DEFAULTS = {
    // Every player simulates at the same fixed rate. The physics is calibrated
    // for this step, so the match pace no longer depends on the monitor.
    stepMs: 1000 / 60,
    // After a long stall the loop does not try to replay every missed step:
    // that would freeze the page and then fast-forward the match.
    maxSteps: 4,
    // A single frame never accounts for more than this much elapsed time.
    maxFrameMs: 250
  };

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
    createFixedStepLoop: createFixedStepLoop
  };
});
