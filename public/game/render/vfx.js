(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLVfx = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function createVfxRenderer(runtime) {
    const {
      constants, math, G, ctx, camera, viewport,
      vfxSprites: VFX_SPRITES, visualRng
    } = runtime;
    const { FIELD, PLAYER_R, BALL_R, MAX_PARTICLES } = constants;
    const { dist, clamp } = math;

    function spawnParticles(x, y, color, count){ if(G.particles.length > MAX_PARTICLES) return; for(let i = 0; i < count; i++){ const ang = visualRng() * Math.PI * 2; const sp = 1 + visualRng() * 4; G.particles.push({x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.5 + visualRng() * 0.5, maxLife: 1.0, color, size: 2 + visualRng() * 3}); } }
    function updateParticles(dt){ 
      let pi = G.particles.length;
      while(pi--){ const p = G.particles[pi]; p.x += p.vx; p.y += p.vy; if(p.gravity){ p.vy += p.gravity; p.vx *= 0.98; } else { p.vx *= 0.92; p.vy *= 0.92; } p.life -= dt; if(p.life <= 0){ G.particles[pi] = G.particles[G.particles.length - 1]; G.particles.pop(); } } 
      let ti = G.trails.length;
      while(ti--){ G.trails[ti].life -= dt; if(G.trails[ti].life <= 0){ G.trails[ti] = G.trails[G.trails.length - 1]; G.trails.pop(); } } 
      let ii = G.illusions.length;
      while(ii--){ const ill = G.illusions[ii]; ill.x += ill.vx; ill.y += ill.vy; ill.life -= dt; if(ill.life <= 0){ G.illusions[ii] = G.illusions[G.illusions.length - 1]; G.illusions.pop(); } } 
      let yi = G.yukimiyaGhosts.length;
      while(yi--){ const g = G.yukimiyaGhosts[yi]; g.x += g.vx; g.y += g.vy; g.vx *= 0.96; g.vy *= 0.96; g.life -= dt; if(g.life <= 0){ G.yukimiyaGhosts[yi] = G.yukimiyaGhosts[G.yukimiyaGhosts.length - 1]; G.yukimiyaGhosts.pop(); } } 
      if(G.nagiSkull){
        G.nagiSkull.life -= dt;
        if(G.ball){ G.nagiSkull.x = G.ball.x; G.nagiSkull.y = G.ball.y; G.nagiSkull.z = G.ball.z; }
        if(G.nagiSkull.life <= 0) G.nagiSkull = null;
        else if(G.ball && G.ball.state === 'shot' && G.trails.length < 80 && visualRng() < 0.55){
          G.trails.push({x:G.ball.x + (visualRng()-0.5)*8, y:G.ball.y + (visualRng()-0.5)*8, z:G.ball.z, life:0.6, maxLife:0.6, color:'#00e5ff'});
        }
      }
    }
    function drawParticles(){ 
      // Trails - batch by color
      ctx.globalAlpha = 1;
      for(const t of G.trails){ const a = t.life / t.maxLife; ctx.fillStyle = t.color + Math.floor(a * 100).toString(16).padStart(2,'0'); ctx.beginPath(); ctx.arc(t.x - camera.x, t.y - camera.y - (t.z || 0), BALL_R * a, 0, Math.PI * 2); ctx.fill(); } 
      // Particles - batch
      for(const p of G.particles){ const a = p.life / p.maxLife; ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x - camera.x, p.y - camera.y, p.size * a, 0, Math.PI * 2); ctx.fill(); } 
      ctx.globalAlpha = 1;
      // Skip illusions if off screen
      for(const ill of G.illusions){ const sx = ill.x - camera.x, sy = ill.y - camera.y; if(sx < -50 || sx > viewport.w/viewport.scale + 50 || sy < -50 || sy > viewport.h/viewport.scale + 50) continue; ctx.globalAlpha = ill.life * 0.5; ctx.fillStyle = '#4fc3f7'; ctx.beginPath(); ctx.arc(sx, sy, BALL_R, 0, Math.PI * 2); ctx.fill(); } 
      ctx.globalAlpha = 1;
      // YUKIMIYA GHOSTS (La Boba afterimages)
      for(const g of G.yukimiyaGhosts){
        const a = g.life / g.maxLife;
        const gx = g.x - camera.x, gy = g.y - camera.y;
        const r = PLAYER_R * g.size;
        // Ghost circle
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = g.color;
        ctx.shadowColor = g.color;
        ctx.shadowBlur = 20;
        ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2); ctx.fill();
        // Inner bright core
        ctx.globalAlpha = a * 0.8;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(gx, gy, r * 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        // "FAKE" text
        if(a > 0.5){
          ctx.globalAlpha = (a - 0.5) * 2;
          ctx.fillStyle = g.color;
          ctx.font = 'bold 10px Orbitron';
          ctx.textAlign = 'center';
          ctx.fillText('BOBA', gx, gy - r - 8);
        }
      }
      ctx.globalAlpha = 1;
      }
    
    function updateHioriSnowfields(dt){
      if(!G.hioriSnowfields || !G.hioriSnowfields.length) return;
      let i = G.hioriSnowfields.length;
      while(i--){
        const f = G.hioriSnowfields[i];
        f.life -= dt;
        if(f.life <= 0){ G.hioriSnowfields[i] = G.hioriSnowfields[G.hioriSnowfields.length - 1]; G.hioriSnowfields.pop(); continue; }
        for(let j = 0; j < G.players.length; j++){
          const p = G.players[j];
          if(p.team === f.team) continue;
          if(f.hit.has(p)) continue;
          if(p.isControlImmune()) continue;
          if(dist(p, f) < f.radius + PLAYER_R * p.size){
            f.hit.add(p);
            p.freezeTimer = Math.max(p.freezeTimer, 1.5);
            p.slowTimer = Math.max(p.slowTimer, 3.0);
            spawnParticles(p.x, p.y, '#00e5ff', 12);
            spawnParticles(p.x, p.y, '#d8ffff', 8);
          }
        }
        if(visualRng() < 0.5 && G.particles.length < MAX_PARTICLES){
          const ang = visualRng() * Math.PI * 2;
          const r = f.radius * (0.25 + visualRng() * 0.7);
          spawnParticles(f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r, visualRng() < 0.5 ? '#00e5ff' : '#bffcff', 1);
        }
      }
    }
    
    function drawHioriSnowfields(){
      if(!G.hioriSnowfields || !G.hioriSnowfields.length) return;
      const now = performance.now();
      for(let i = 0; i < G.hioriSnowfields.length; i++){
        const f = G.hioriSnowfields[i];
        const sx = f.x - camera.x, sy = f.y - camera.y;
        const R = f.radius;
        if(sx < -R - 60 || sx > viewport.w/viewport.scale + R + 60 || sy < -R - 60 || sy > viewport.h/viewport.scale + R + 60) continue;
    
        const age = f.maxLife - f.life;
        const form = clamp(age / 0.18, 0, 1);
        // Start already visible (55% size / 70% alpha) and grow to full size instantly.
        const formEase = 0.55 + 0.45 * (1 - Math.pow(1 - form, 3));
        const melt = clamp((age - (f.maxLife - 0.55)) / 0.55, 0, 1);
        const meltEase = melt * melt;
        const alpha = clamp(0.7 + form * 0.3, 0, 1) * (1 - melt * 0.96);
        if(alpha <= 0.01) continue;
    
        const breathe = 1 + Math.sin(now * 0.006 + i * 1.7) * 0.018;
        const scale = formEase * breathe * (1 - meltEase * 0.26);
        const glowAlpha = alpha * (0.82 + Math.sin(now * 0.01 + i) * 0.08);
    
        ctx.save();
        ctx.translate(sx, sy);
    
        // Intense ground frost glow: the area should read instantly on the field.
        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R * 1.08);
        glow.addColorStop(0, `rgba(0,229,255,${0.34 * glowAlpha})`);
        glow.addColorStop(0.32, `rgba(0,205,255,${0.24 * glowAlpha})`);
        glow.addColorStop(0.66, `rgba(80,238,255,${0.13 * glowAlpha})`);
        glow.addColorStop(1, 'rgba(0,140,220,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(0, 0, R * 1.08, 0, Math.PI * 2); ctx.fill();
    
        // Frost puddle spreading across the grass.
        ctx.globalAlpha = alpha * 0.75;
        ctx.strokeStyle = `rgba(0,229,255,${0.55 * alpha})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, R * (0.62 + formEase * 0.33), 0, Math.PI * 2); ctx.stroke();
    
        // Ring expanding while the snowflake forms from the ground.
        if(form < 1){
          const ringR = R * (0.25 + formEase * 0.78);
          ctx.globalAlpha = (1 - form) * 0.8;
          ctx.strokeStyle = `rgba(200,255,255,${0.9 * alpha})`;
          ctx.lineWidth = 5 * (1 - form) + 1;
          ctx.beginPath(); ctx.arc(0, 0, ringR, 0, Math.PI * 2); ctx.stroke();
        }
    
        // Ground cracks spreading outward from the center.
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = 'rgba(120,246,255,0.75)';
        ctx.lineWidth = 1.4;
        for(let k = 0; k < 12; k++){
          const ang = k * Math.PI / 6 + (k % 2 ? 0.16 : -0.1);
          const outer = R * (0.46 + (k % 4) * 0.11) * formEase;
          const midAng = ang + 0.14 * Math.sin(k * 2.1);
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * R * 0.12 * formEase, Math.sin(ang) * R * 0.12 * formEase);
          ctx.lineTo(Math.cos(midAng) * outer * 0.62, Math.sin(midAng) * outer * 0.62);
          ctx.lineTo(Math.cos(ang + 0.06) * outer, Math.sin(ang + 0.06) * outer);
          ctx.stroke();
        }
    
        // Pre-rendered SVG snowflake: one image draw instead of hundreds of
        // shadowed paths. This keeps two overlapping fields cheap to render.
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
        ctx.shadowBlur = 0;
        const flakeSize = R * 2.0 * scale;
        if(VFX_SPRITES.hioriSnowflake.ready){
          ctx.drawImage(VFX_SPRITES.hioriSnowflake.canvas, -flakeSize/2, -flakeSize/2, flakeSize, flakeSize);
        } else {
          // Fallback while the SVG finishes loading.
          ctx.strokeStyle = '#8ecae6';
          ctx.lineWidth = 7;
          ctx.shadowColor = '#00e5ff';
          ctx.shadowBlur = 12;
          for(let k = 0; k < 6; k++){
            const ang = k * Math.PI / 3 - Math.PI / 2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(ang) * R * 0.82, Math.sin(ang) * R * 0.82);
            ctx.stroke();
          }
          ctx.shadowBlur = 0;
        }
    
        // Melt phase: a quick fading puddle ring (cheap).
        if(melt > 0){
          ctx.globalAlpha = (1 - melt) * 0.5;
          ctx.strokeStyle = 'rgba(0,229,255,0.65)';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, 0, R * (0.62 + melt * 0.3), 0, Math.PI * 2); ctx.stroke();
        }
    
        ctx.restore();
      }
    }
    
    function updateKuronaBlackHoles(dt){
      if(!G.kuronaBlackHoles || !G.kuronaBlackHoles.length) return;
      let i = G.kuronaBlackHoles.length;
      while(i--){
        const f = G.kuronaBlackHoles[i];
        f.life -= dt;
        f.spin = (f.spin || 0) + dt * 1.6;
        if(f.life <= 0){ G.kuronaBlackHoles[i] = G.kuronaBlackHoles[G.kuronaBlackHoles.length - 1]; G.kuronaBlackHoles.pop(); continue; }
        for(let j = 0; j < G.players.length; j++){
          const p = G.players[j];
          if(p.team === f.team) continue;
          if(f.hit.has(p)) continue;
          if(p.isControlImmune()) continue;
          if(dist(p, f) < f.radius + PLAYER_R * p.size){
            f.hit.add(p);
            p.kuronaSlowTimer = Math.max(p.kuronaSlowTimer || 0, 3.0);
            spawnParticles(p.x, p.y, '#b026ff', 10);
            spawnParticles(p.x, p.y, '#00e5ff', 7);
          }
        }
        if(visualRng() < 0.55 && G.particles.length < MAX_PARTICLES){
          const ang = visualRng() * Math.PI * 2;
          const r = f.radius * (0.18 + visualRng() * 0.82);
          spawnParticles(f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r, visualRng() < 0.5 ? '#b026ff' : '#00e5ff', 1);
        }
      }
    }
    
    function drawKuronaBlackHoles(){
      if(!G.kuronaBlackHoles || !G.kuronaBlackHoles.length) return;
      const now = performance.now();
      for(let i = 0; i < G.kuronaBlackHoles.length; i++){
        const f = G.kuronaBlackHoles[i];
        const sx = f.x - camera.x, sy = f.y - camera.y;
        const R = f.radius;
        if(sx < -R * 1.5 || sx > viewport.w / viewport.scale + R * 1.5 || sy < -R * 1.5 || sy > viewport.h / viewport.scale + R * 1.5) continue;
        const age = f.maxLife - f.life;
        const fadeIn = clamp(age / 0.22, 0, 1);
        const fadeOut = clamp(f.life / 0.45, 0, 1);
        const alpha = Math.min(fadeIn, fadeOut);
        if(alpha <= 0.01) continue;
        const pulse = 1 + Math.sin(now * 0.007 + i * 1.7) * 0.035;
        const rotation = (f.spin || 0) + now * 0.00028;
        const size = R * 2.25 * pulse;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.globalAlpha = alpha;
    
        // Purple/cyan gravity glow under the vortex.
        ctx.globalCompositeOperation = 'lighter';
        const glow = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R * 1.38);
        glow.addColorStop(0, 'rgba(176,38,255,0.0)');
        glow.addColorStop(0.32, 'rgba(91,43,255,0.22)');
        glow.addColorStop(0.62, 'rgba(0,229,255,0.12)');
        glow.addColorStop(1, 'rgba(0,229,255,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(0, 0, R * 1.38, 0, Math.PI * 2); ctx.fill();
    
        // Main SVG vortex.
        ctx.globalCompositeOperation = 'source-over';
        if(VFX_SPRITES.kuronaBlackHole.ready){
          ctx.save();
          ctx.rotate(rotation);
          ctx.drawImage(VFX_SPRITES.kuronaBlackHole.canvas, -size / 2, -size / 2, size, size);
          ctx.restore();
          // A smaller counter-rotating layer adds depth without another asset.
          ctx.save();
          ctx.globalAlpha = alpha * 0.38;
          ctx.rotate(-rotation * 0.72);
          ctx.drawImage(VFX_SPRITES.kuronaBlackHole.canvas, -size * 0.34, -size * 0.34, size * 0.68, size * 0.68);
          ctx.restore();
        } else {
          ctx.strokeStyle = `rgba(176,38,255,${0.8 * alpha})`;
          ctx.lineWidth = 8;
          ctx.beginPath(); ctx.arc(0, 0, R * 0.55, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#000';
          ctx.beginPath(); ctx.arc(0, 0, R * 0.25, 0, Math.PI * 2); ctx.fill();
        }
    
        // Keep the event horizon pitch black even over bright particles.
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
        const core = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
        core.addColorStop(0, 'rgba(0,0,0,1)');
        core.addColorStop(0.68, 'rgba(0,0,0,0.96)');
        core.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(0, 0, R * 0.34, 0, Math.PI * 2); ctx.fill();
    
        // Slow-pulse containment ring.
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = 'rgba(0,229,255,0.38)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, R * (0.88 + Math.sin(now * 0.004 + i) * 0.03), 0, Math.PI * 2); ctx.stroke();
    
        ctx.restore();
      }
    }
    
    function updateKarasuCrow(dt){
      const f = G.karasuCrow;
      if(!f) return;
      f.life -= dt;
      if(f.life <= 0){ G.karasuCrow = null; return; }
      if(f.player){ f.x = f.player.x; f.y = f.player.y; }
      if(visualRng() < 0.55 && G.particles.length < MAX_PARTICLES){
        const ang = visualRng() * Math.PI * 2;
        const r = 55 + visualRng() * 145;
        spawnParticles(f.x + Math.cos(ang) * r, f.y + Math.sin(ang) * r * 0.6, visualRng() < 0.5 ? '#b14aed' : '#ff4fd8', 1);
      }
    }
    
    function drawKarasuCrow(){
      const f = G.karasuCrow;
      if(!f) return;
      const sx = f.x - camera.x;
      const sy = f.y - camera.y;
      const viewW = viewport.w / viewport.scale;
      const viewH = viewport.h / viewport.scale;
      if(sx < -280 || sx > viewW + 280 || sy < -280 || sy > viewH + 280) return;
      const age = f.maxLife - f.life;
      const fadeIn = clamp(age / 0.14, 0, 1);
      const fadeOut = clamp(f.life / 0.42, 0, 1);
      const alpha = Math.min(fadeIn, fadeOut);
      if(alpha <= 0.01) return;
      const now = performance.now();
      const grow = 0.82 + clamp(age / 0.32, 0, 1) * 0.18;
      const pulse = 1 + Math.sin(now * 0.009) * 0.028;
      const scale = grow * pulse;
      const w = 360 * scale;
      const h = 225 * scale;
      const dir = f.team === 'red' ? -1 : 1;
      const bob = Math.sin(now * 0.006) * 4;
    
      ctx.save();
      ctx.translate(sx, sy - 20 + bob);
      ctx.scale(dir, 1);
      ctx.rotate(Math.sin(now * 0.003) * 0.016);
      ctx.globalAlpha = alpha;
    
      // Violet gravity aura behind the spectral crow.
      ctx.globalCompositeOperation = 'lighter';
      const aura = ctx.createRadialGradient(w * 0.04, -h * 0.02, 18, w * 0.04, -h * 0.02, 185 * scale);
      aura.addColorStop(0, 'rgba(91,43,255,0.28)');
      aura.addColorStop(0.5, 'rgba(176,38,255,0.13)');
      aura.addColorStop(1, 'rgba(176,38,255,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(w * 0.04, -h * 0.02, 185 * scale, 0, Math.PI * 2); ctx.fill();
    
      // Main SVG crow.
      ctx.globalCompositeOperation = 'source-over';
      if(VFX_SPRITES.karasuCrow.ready){
        ctx.drawImage(VFX_SPRITES.karasuCrow.canvas, -w * 0.55, -h * 0.52, w, h);
      } else {
        // Fallback silhouette so the ability still reads if the SVG is not ready.
        ctx.fillStyle = 'rgba(20,0,40,0.9)';
        ctx.beginPath(); ctx.ellipse(w * 0.04, 0, w * 0.3, h * 0.25, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(w * 0.04, 0); ctx.lineTo(-w * 0.48, -h * 0.28); ctx.lineTo(-w * 0.35, h * 0.08); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(w * 0.04, 0); ctx.lineTo(w * 0.48, -h * 0.3); ctx.lineTo(w * 0.35, h * 0.06); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e9d8ff';
        ctx.beginPath(); ctx.ellipse(w * 0.11, -h * 0.14, w * 0.045, h * 0.024, -0.25, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(w * 0.22, -h * 0.17, w * 0.045, h * 0.024, 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,79,216,0.8)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(w * 0.02, h * 0.2); ctx.lineTo(-w * 0.05, h * 0.42); ctx.moveTo(w * 0.12, h * 0.2); ctx.lineTo(w * 0.12, h * 0.42); ctx.stroke();
      }
    
      // Magenta energy ring at the crow's claws.
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.6;
      ctx.strokeStyle = 'rgba(255,79,216,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(w * 0.04, h * 0.43, w * 0.24, h * 0.055, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,229,255,0.4)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(w * 0.04, h * 0.43, w * 0.19, h * 0.042, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    
    function isBarouLionActive(p){
      return !!p && p.activeTimer > 0 && p.charKey === 'barou';
    }
    
    function updateBarouLionAura(dt){
      if(!G.players || !G.players.length) return;
      for(const p of G.players){
        if(!isBarouLionActive(p)) continue;
        if(visualRng() < 0.6 && G.particles.length < MAX_PARTICLES){
          const ang = visualRng() * Math.PI * 2;
          const r = 24 + visualRng() * 50;
          spawnParticles(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r * 0.7, visualRng() < 0.55 ? '#ff2a2a' : '#ffb347', 1);
        }
        if(visualRng() < 0.2 && G.particles.length < MAX_PARTICLES){
          spawnParticles(p.x + (visualRng() - 0.5) * 70, p.y - 30 - visualRng() * 40, '#ff6b4a', 1);
        }
      }
    }
    
    function drawBarouLionAura(){
      if(!G.players || !G.players.length) return;
      const viewW = viewport.w / viewport.scale;
      const viewH = viewport.h / viewport.scale;
      const now = performance.now();
      for(const p of G.players){
        if(!isBarouLionActive(p)) continue;
        const sx = p.x - camera.x;
        const sy = p.y - camera.y;
        if(sx < -280 || sx > viewW + 280 || sy < -280 || sy > viewH + 280) continue;
        const pulse = 1 + Math.sin(now * 0.008 + p.x * 0.01) * 0.035;
        const awakenScale = p.isAwakened ? 1.18 : 1.0;
        const w = 300 * awakenScale * pulse;
        const h = w * (520 / 640);
        const bob = Math.sin(now * 0.005 + p.y * 0.01) * 4;
        const back = 10;
        const side = p.team === 'red' ? 1 : -1;
        const bx = sx - Math.cos(p.facingAngle) * back + side * 22;
        const by = sy - Math.sin(p.facingAngle) * back - 28 + bob;
    
        ctx.save();
        ctx.translate(bx, by);
    
        // Red lion aura behind the player.
        ctx.globalCompositeOperation = 'lighter';
        const aura = ctx.createRadialGradient(0, -h * 0.12, 10, 0, -h * 0.12, w * 0.62);
        aura.addColorStop(0, 'rgba(255,42,42,0.24)');
        aura.addColorStop(0.5, 'rgba(200,0,0,0.13)');
        aura.addColorStop(1, 'rgba(120,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(0, -h * 0.12, w * 0.62, 0, Math.PI * 2); ctx.fill();
    
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = p.isAwakened ? 0.92 : 0.78;
        if(VFX_SPRITES.barouLion.ready){
          ctx.drawImage(VFX_SPRITES.barouLion.canvas, -w / 2, -h * 0.68, w, h);
        } else {
          ctx.fillStyle = 'rgba(120,0,0,0.75)';
          ctx.beginPath(); ctx.ellipse(0, -h * 0.12, w * 0.28, h * 0.24, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,42,42,0.9)';
          ctx.beginPath(); ctx.arc(-w * 0.1, -h * 0.2, w * 0.035, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(w * 0.1, -h * 0.2, w * 0.035, 0, Math.PI * 2); ctx.fill();
        }
    
        // Ground ring keeps the aura anchored around Barou's charge.
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = p.isAwakened ? 0.7 : 0.5;
        ctx.strokeStyle = 'rgba(255,42,42,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(0, h * 0.34, w * 0.34, h * 0.07, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,180,80,0.4)';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(0, h * 0.34, w * 0.28, h * 0.055, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    
    function drawNagiSkull(){
      const fx = G.nagiSkull;
      if(!fx || fx.life <= 0) return;
      const t = 1 - fx.life / fx.maxLife;
      const fadeIn = clamp(t * 10, 0, 1);
      const fadeOut = clamp((fx.life / fx.maxLife) * 2.2, 0, 1);
      const alpha = Math.min(fadeIn, fadeOut);
      if(alpha <= 0) return;
      const sx = fx.x - camera.x;
      const sy = fx.y - camera.y - (fx.z || 0) - 36;
      const scale = 0.9 + t * 0.55;
      const R = 24 * scale;
    
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = alpha;
    
      // Cyan aura
      ctx.globalCompositeOperation = 'lighter';
      const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 2.3);
      aura.addColorStop(0, 'rgba(0,229,255,0.6)');
      aura.addColorStop(0.45, 'rgba(0,180,255,0.25)');
      aura.addColorStop(1, 'rgba(0,120,255,0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, 0, R * 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    
      // Skull head
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 30;
      ctx.fillStyle = 'rgba(190,252,255,0.9)';
      ctx.strokeStyle = '#bffcff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-R * 0.72, -R * 0.5);
      ctx.bezierCurveTo(-R * 1.02, -R * 1.15, -R * 0.5, -R * 1.35, 0, -R * 1.35);
      ctx.bezierCurveTo(R * 0.5, -R * 1.35, R * 1.02, -R * 1.15, R * 0.72, -R * 0.5);
      ctx.quadraticCurveTo(R * 0.74, -R * 0.02, R * 0.44, R * 0.08);
      ctx.lineTo(R * 0.34, R * 0.56);
      ctx.quadraticCurveTo(R * 0.28, R * 0.86, 0, R * 0.88);
      ctx.quadraticCurveTo(-R * 0.28, R * 0.86, -R * 0.34, R * 0.56);
      ctx.lineTo(-R * 0.44, R * 0.08);
      ctx.quadraticCurveTo(-R * 0.74, -R * 0.02, -R * 0.72, -R * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    
      // Eye sockets, nose and teeth
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(1,12,22,0.96)';
      ctx.beginPath(); ctx.ellipse(-R * 0.36, -R * 0.42, R * 0.24, R * 0.29, -0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(R * 0.36, -R * 0.42, R * 0.24, R * 0.29, 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -R * 0.16); ctx.lineTo(-R * 0.11, R * 0.13); ctx.lineTo(R * 0.11, R * 0.13); ctx.closePath(); ctx.fill();
      ctx.fillRect(-R * 0.05, R * 0.43, R * 0.1, R * 0.36);
      ctx.fillRect(-R * 0.3, R * 0.45, R * 0.08, R * 0.26);
      ctx.fillRect(R * 0.22, R * 0.45, R * 0.08, R * 0.26);
    
      // Cyan eye glints
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 20;
      ctx.fillStyle = 'rgba(0,229,255,0.95)';
      ctx.beginPath(); ctx.arc(-R * 0.36, -R * 0.42, R * 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(R * 0.36, -R * 0.42, R * 0.06, 0, Math.PI * 2); ctx.fill();
    
      // Rotating rune ring
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(0,229,255,${0.55 * (0.4 + 0.6 * alpha)})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 7]);
      ctx.lineDashOffset = -t * 40;
      ctx.beginPath(); ctx.arc(0, 0, R * 1.7, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    return {
      spawnParticles,
      updateParticles,
      drawParticles,
      updateHioriSnowfields,
      drawHioriSnowfields,
      updateKuronaBlackHoles,
      drawKuronaBlackHoles,
      updateKarasuCrow,
      drawKarasuCrow,
      isBarouLionActive,
      updateBarouLionAura,
      drawBarouLionAura,
      drawNagiSkull
    };
  }

  return { createVfxRenderer };
});
