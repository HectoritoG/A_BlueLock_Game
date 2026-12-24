(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLFieldRenderer = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function createFieldRenderer(runtime) {
    const { constants, math, G, ctx, camera, viewport, document: doc } = runtime;
    const {
      FIELD, AREA, SMALL_AREA, PENALTY_SPOT, PENALTY_ARC_R,
      CENTER_CIRCLE_R, CORNER_ARC_R, GOAL_W, GOAL_DEPTH
    } = constants;
    const { clamp } = math;

    let cachedMinimap = null;
    let cachedMinimapCtx = null;

    function getMinimapContext() {
      if (cachedMinimap && cachedMinimapCtx) {
        return { mm: cachedMinimap, mctx: cachedMinimapCtx };
      }
      if (!doc || typeof doc.getElementById !== 'function') return null;
      const mm = doc.getElementById('minimap');
      if (!mm || typeof mm.getContext !== 'function') return null;
      cachedMinimap = mm;
      cachedMinimapCtx = mm.getContext('2d');
      return { mm: cachedMinimap, mctx: cachedMinimapCtx };
    }

    function drawGoal(x, y, side) {
      const gk = GOAL_W / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      if (side === 'left') {
        ctx.fillRect(x - GOAL_DEPTH, y - gk, GOAL_DEPTH, GOAL_W);
      } else {
        ctx.fillRect(x, y - gk, GOAL_DEPTH, GOAL_W);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      if (side === 'left') {
        for (let i = 0; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(x - GOAL_DEPTH, y - gk + (GOAL_W / 8) * i);
          ctx.lineTo(x, y - gk + (GOAL_W / 8) * i);
          ctx.stroke();
        }
        for (let i = 0; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x - GOAL_DEPTH + (GOAL_DEPTH / 4) * i, y - gk);
          ctx.lineTo(x - GOAL_DEPTH + (GOAL_DEPTH / 4) * i, y + gk);
          ctx.stroke();
        }
      } else {
        for (let i = 0; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(x, y - gk + (GOAL_W / 8) * i);
          ctx.lineTo(x + GOAL_DEPTH, y - gk + (GOAL_W / 8) * i);
          ctx.stroke();
        }
        for (let i = 0; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x + (GOAL_DEPTH / 4) * i, y - gk);
          ctx.lineTo(x + (GOAL_DEPTH / 4) * i, y + gk);
          ctx.stroke();
        }
      }
      const postColor = side === 'left' ? '#00d9ff' : '#ff2e63';
      ctx.fillStyle = postColor;
      ctx.shadowColor = postColor;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(x, y - gk, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y + gk, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    function drawField() {
      const camX = camera.x;
      const camY = camera.y;
      const W = viewport.w;
      const H = viewport.h;
      const GAME_SCALE = viewport.scale;

      ctx.fillStyle = '#0a1e12';
      ctx.fillRect(0, 0, W / GAME_SCALE, H / GAME_SCALE);
      const fx = FIELD.x - camX;
      const fy = FIELD.y - camY;
      const cx = fx + FIELD.w / 2;
      const cy = fy + FIELD.h / 2;

      // Grass stripes. Only the stripes inside the camera view are painted.
      const stripeW = FIELD.w / 24;
      const viewW = W / GAME_SCALE;
      const firstStripe = Math.max(0, Math.floor((camX - FIELD.x) / stripeW) - 1);
      const lastStripe = Math.min(23, Math.ceil((camX - FIELD.x + viewW) / stripeW) + 1);
      if (G.lowFx) {
        ctx.fillStyle = '#0d3a1e';
        ctx.fillRect(fx, fy, FIELD.w, FIELD.h);
      } else {
        for (let i = firstStripe; i <= lastStripe; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#0d3a1e' : '#0f4524';
          ctx.fillRect(fx + i * stripeW, fy, stripeW, FIELD.h);
        }
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(fx, fy, FIELD.w, FIELD.h);
      ctx.beginPath();
      ctx.moveTo(cx, fy);
      ctx.lineTo(cx, fy + FIELD.h);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, CENTER_CIRCLE_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();

      const arcLimit = Math.acos(clamp((AREA.w - PENALTY_SPOT) / PENALTY_ARC_R, -1, 1));
      for (let side = 0; side < 2; side++) {
        const left = side === 0;
        const goalX = left ? fx : fx + FIELD.w;
        const dir = left ? 1 : -1;
        ctx.strokeRect(left ? fx : fx + FIELD.w - AREA.w, cy - AREA.h / 2, AREA.w, AREA.h);
        ctx.strokeRect(left ? fx : fx + FIELD.w - SMALL_AREA.w, cy - SMALL_AREA.h / 2, SMALL_AREA.w, SMALL_AREA.h);
        const spotX = goalX + dir * PENALTY_SPOT;
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(spotX, cy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        if (left) ctx.arc(spotX, cy, PENALTY_ARC_R, -arcLimit, arcLimit);
        else ctx.arc(spotX, cy, PENALTY_ARC_R, Math.PI - arcLimit, Math.PI + arcLimit);
        ctx.stroke();
      }

      ctx.beginPath(); ctx.arc(fx, fy, CORNER_ARC_R, 0, Math.PI / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(fx + FIELD.w, fy, CORNER_ARC_R, Math.PI / 2, Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(fx + FIELD.w, fy + FIELD.h, CORNER_ARC_R, Math.PI, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(fx, fy + FIELD.h, CORNER_ARC_R, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

      drawGoal(fx, cy, 'left');
      drawGoal(fx + FIELD.w, cy, 'right');

      ctx.strokeStyle = 'rgba(0,217,255,0.15)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy + FIELD.h); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,46,99,0.15)';
      ctx.beginPath(); ctx.moveTo(fx + FIELD.w, fy); ctx.lineTo(fx + FIELD.w, fy + FIELD.h); ctx.stroke();
    }

    function drawMinimap() {
      const target = getMinimapContext();
      if (!target) return;
      const { mm, mctx } = target;
      const camX = camera.x;
      const W = viewport.w;

      mctx.clearRect(0, 0, mm.width, mm.height);
      mctx.fillStyle = 'rgba(10,30,20,0.8)';
      mctx.fillRect(0, 0, mm.width, mm.height);
      mctx.strokeStyle = 'rgba(255,255,255,0.3)';
      mctx.lineWidth = 1;
      mctx.strokeRect(2, 2, mm.width - 4, mm.height - 4);
      mctx.beginPath();
      mctx.moveTo(mm.width / 2, 2);
      mctx.lineTo(mm.width / 2, mm.height - 2);
      mctx.stroke();

      mctx.fillStyle = '#00d9ff';
      mctx.fillRect(0, mm.height / 2 - 6, 3, 12);
      mctx.fillStyle = '#ff2e63';
      mctx.fillRect(mm.width - 3, mm.height / 2 - 6, 3, 12);

      for (const p of G.players) {
        if (p.invisibleTimer > 0) continue;
        const mx = (p.x / FIELD.w) * (mm.width - 4) + 2;
        const my = (p.y / FIELD.h) * (mm.height - 4) + 2;
        mctx.fillStyle = p.team === 'blue' ? '#00d9ff' : '#ff2e63';
        mctx.beginPath();
        mctx.arc(mx, my, p.hasBall ? 3 : 2, 0, Math.PI * 2);
        mctx.fill();
      }
      if (G.ball) {
        const bx = (G.ball.x / FIELD.w) * (mm.width - 4) + 2;
        const by = (G.ball.y / FIELD.h) * (mm.height - 4) + 2;
        mctx.fillStyle = '#ffff00';
        mctx.beginPath();
        mctx.arc(bx, by, 2, 0, Math.PI * 2);
        mctx.fill();
      }
      const camStart = (camX / FIELD.w) * (mm.width - 4) + 2;
      const camEnd = ((camX + W) / FIELD.w) * (mm.width - 4) + 2;
      mctx.strokeStyle = 'rgba(255,255,255,0.4)';
      mctx.lineWidth = 1;
      mctx.strokeRect(camStart, 2, camEnd - camStart, mm.height - 4);
    }

    return { drawField, drawGoal, drawMinimap };
  }

  return { createFieldRenderer };
});
