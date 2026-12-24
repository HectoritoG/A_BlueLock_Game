(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLInput = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  // Browser input adapter for keyboard and touch controls. Game actions are
  // injected so this module does not need to know about the HUD or audio.
  function createInput(runtime) {
    const opts = runtime || {};
    const G = opts.G;
    const keys = opts.keys;
    const getActivePlayer = opts.getActivePlayer;
    const dist = opts.dist;
    const HEROES = opts.HEROES;
    const RIVALS = opts.RIVALS || {};
    const actions = opts.actions || {};
    const win = opts.window || (typeof window !== 'undefined' ? window : null);
    const doc = opts.document || (typeof document !== 'undefined' ? document : null);
    const canvas = opts.canvas || (doc ? doc.getElementById('gameCanvas') : null);
    const isMobile = opts.isMobile != null ? !!opts.isMobile : !!(G && G.isMobile);
    const isRemote = typeof opts.isRemote === 'function' ? opts.isRemote : () => !!opts.isRemote;

    function isBlocked() {
      return !G || !G.gameRunning || G.paused;
    }

    function sendRemote(action) {
      if (!isRemote()) return false;
      if (actions.remote) actions.remote(action);
      return true;
    }

    function handleKeyDown(e) {
      if (!G || !keys || !e) return;
      keys[e.code] = true;
      if (e.code === 'Escape' && G.gameRunning) {
        if (e.preventDefault) e.preventDefault();
        if (sendRemote('pause')) return;
        if (actions.togglePause) actions.togglePause();
        return;
      }
      if (e.code === 'F3') {
        // Debug overlay for the team AI: shows the shape and the ball tracking.
        if (e.preventDefault) e.preventDefault();
        if (!isRemote() && actions.toggleDebugAI) actions.toggleDebugAI();
        return;
      }
      if (isBlocked()) return;
      const p = getActivePlayer();
      if (!p) return;
      if (p.kiyoraSpinTimer > 0) return;
      if (e.code === 'KeyQ') {
        if (e.preventDefault) e.preventDefault();
        if (sendRemote('switch')) return;
        p.cancelShotCharge();
        if (actions.switchHero) actions.switchHero();
      }
      if (e.code === 'Space') {
        if (e.preventDefault) e.preventDefault();
        if (sendRemote('pass')) return;
        p.cancelShotCharge();
        if (p.hasBall && p.nagiCharge <= 0) {
          const target = p.findBestPassTarget();
          if (target) p.doPass(target);
        } else if (p.nagiCharge <= 0) {
          const mates = G.players.filter(m => m.team === p.team && m.hasBall);
          if (mates.length > 0) {
            const mate = mates[0];
            const d = dist(mate, p);
            if (d > 40 && d < 550) mate.doPass(p);
          }
        }
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (e.preventDefault) e.preventDefault();
        if (!e.repeat && sendRemote('shootStart')) return;
        if (!e.repeat && p.hasBall && p.nagiCharge <= 0) p.startShotCharge();
      }
      if (e.code === 'KeyE') {
        if (e.preventDefault) e.preventDefault();
        if (sendRemote('ability')) return;
        p.cancelShotCharge();
        if (p.nagiCharge <= 0) p.useAbility();
      }
      if (e.code === 'KeyF') {
        if (e.preventDefault) e.preventDefault();
        if (sendRemote('tackle')) return;
        p.cancelShotCharge();
        if (!p.hasBall) p.tackle();
      }
      if (e.code === 'KeyR') {
        if (e.preventDefault) e.preventDefault();
        if (sendRemote('awaken')) return;
        if (p.awakening >= 100 && !p.isAwakened && actions.grantAwakening) {
          actions.grantAwakening(p);
        }
      }
    }

    function handleKeyUp(e) {
      if (!G || !keys || !e) return;
      keys[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (isRemote()) {
          sendRemote(G.gameRunning && !G.paused ? 'shootRelease' : 'shootCancel');
          return;
        }
        const p = getActivePlayer();
        if (p && p.shotCharging) {
          if (G.gameRunning && !G.paused) p.releaseShotCharge();
          else p.cancelShotCharge();
        }
      }
    }

    function createListenerRegistry() {
      const cleanups = [];
      function on(target, type, handler, options) {
        if (!target || !target.addEventListener) return;
        target.addEventListener(type, handler, options);
        cleanups.push(() => target.removeEventListener(type, handler, options));
      }
      function addCleanup(fn) {
        if (typeof fn === 'function') cleanups.push(fn);
      }
      function cleanup() {
        while (cleanups.length) {
          const fn = cleanups.pop();
          try { fn(); } catch (e) {}
        }
      }
      return { on, addCleanup, cleanup };
    }

    function setupKeyboard(registry) {
      registry.on(win, 'keydown', handleKeyDown);
      registry.on(win, 'keyup', handleKeyUp);
    }

    function setupMobile(registry) {
      if (!isMobile || !doc || !canvas) return;

      registry.on(canvas, 'touchstart', e => e.preventDefault(), { passive: false });
      registry.on(canvas, 'touchmove', e => e.preventDefault(), { passive: false });

      const jArea = doc.getElementById('joystickArea');
      const jBase = doc.getElementById('joystickBase');
      const jKnob = doc.getElementById('joystickKnob');
      let jTouchId = null;
      const jMaxDist = 43;
      const jDeadzone = 0.2;

      function updateJoystick(touch) {
        if (!jBase || !jKnob) return;
        const rect = jBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = touch.clientX - cx;
        let dy = touch.clientY - cy;
        const distance = Math.hypot(dx, dy);
        if (distance > jMaxDist) {
          dx = dx / distance * jMaxDist;
          dy = dy / distance * jMaxDist;
        }
        jKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        if (distance > jMaxDist * jDeadzone) {
          keys['_mX'] = dx / jMaxDist;
          keys['_mY'] = dy / jMaxDist;
          keys['_mW'] = dy < -8;
          keys['_mS'] = dy > 8;
          keys['_mA'] = dx < -8;
          keys['_mD'] = dx > 8;
        } else {
          keys['_mX'] = 0;
          keys['_mY'] = 0;
          keys['_mW'] = false;
          keys['_mS'] = false;
          keys['_mA'] = false;
          keys['_mD'] = false;
        }
      }

      function resetJoystickForEvent(e) {
        for (const t of e.changedTouches) {
          if (t.identifier === jTouchId) {
            jTouchId = null;
            if (jKnob) jKnob.style.transform = 'translate(-50%,-50%)';
            keys['_mX'] = 0;
            keys['_mY'] = 0;
            keys['_mW'] = false;
            keys['_mS'] = false;
            keys['_mA'] = false;
            keys['_mD'] = false;
            break;
          }
        }
      }

      registry.on(jArea, 'touchstart', e => {
        e.preventDefault();
        const t = e.changedTouches[0];
        jTouchId = t.identifier;
        updateJoystick(t);
      }, { passive: false });

      registry.on(doc, 'touchmove', e => {
        for (const t of e.changedTouches) {
          if (t.identifier === jTouchId) {
            e.preventDefault();
            updateJoystick(t);
            break;
          }
        }
      }, { passive: false });

      registry.on(doc, 'touchend', resetJoystickForEvent);
      registry.on(doc, 'touchcancel', resetJoystickForEvent);

      function mobilePass() {
        if (isBlocked()) return;
        if (sendRemote('pass')) return;
        const p = getActivePlayer();
        if (!p || p.kiyoraSpinTimer > 0) return;
        p.cancelShotCharge();
        if (p.hasBall && p.nagiCharge <= 0) {
          const target = p.findBestPassTarget();
          if (target) p.doPass(target);
        } else if (p.nagiCharge <= 0) {
          const mates = G.players.filter(m => m.team === p.team && m.hasBall);
          if (mates.length > 0) {
            const mate = mates[0];
            const d = dist(mate, p);
            if (d > 40 && d < 550) mate.doPass(p);
          }
        }
      }

      function mobilePrimaryStart() {
        if (isBlocked()) return;
        const p = getActivePlayer();
        if (!p || p.kiyoraSpinTimer > 0) return;
        if (p.hasBall) {
          if (sendRemote('shootStart')) return;
          if (p.nagiCharge <= 0) p.startShotCharge();
        } else {
          if (sendRemote('tackle')) return;
          p.cancelShotCharge();
          p.tackle();
        }
      }

      function mobileShootRelease() {
        if (isBlocked()) {
          if (sendRemote('shootCancel')) return;
          const p = getActivePlayer();
          if (p) p.cancelShotCharge();
          return;
        }
        const p = getActivePlayer();
        if (isRemote()) {
          if (p && p.hasBall) sendRemote('shootRelease');
          return;
        }
        if (!p) return;
        if (p.shotCharging) p.releaseShotCharge();
      }

      function mobileAbility() {
        if (isBlocked()) return;
        const p = getActivePlayer();
        if (!p || p.kiyoraSpinTimer > 0) return;
        const shouldAutoAwaken = p.awakening >= 100 && !p.isAwakened;
        if (isRemote()) {
          if (shouldAutoAwaken) sendRemote('awaken');
          sendRemote('ability');
          return;
        }
        p.cancelShotCharge();
        if (p.nagiCharge > 0) return;
        // Automatically trigger Awakening first if charged so the active
        // ability fires in its empowered Awakened version.
        if (shouldAutoAwaken && actions.grantAwakening) {
          actions.grantAwakening(p);
        }
        p.useAbility();
      }

      function mobileTackle() {
        if (isBlocked()) return;
        if (sendRemote('tackle')) return;
        const p = getActivePlayer();
        if (!p || p.kiyoraSpinTimer > 0) return;
        p.cancelShotCharge();
        if (!p.hasBall) p.tackle();
      }

      function mobileAwaken() {
        if (isBlocked()) return;
        if (sendRemote('awaken')) return;
        const p = getActivePlayer();
        if (!p) return;
        if (p.awakening >= 100 && !p.isAwakened && actions.grantAwakening) {
          actions.grantAwakening(p);
        }
      }

      function addBtnHandler(id, fn) {
        const el = doc.getElementById(id);
        if (!el) return;
        registry.on(el, 'touchstart', e => {
          e.preventDefault();
          if (el.classList) el.classList.add('pressed');
          fn();
        }, { passive: false });
        const release = () => { if (el.classList) el.classList.remove('pressed'); };
        registry.on(el, 'touchend', release);
        registry.on(el, 'touchcancel', release);
      }

      addBtnHandler('btnPass', mobilePass);
      addBtnHandler('btnAbility', mobileAbility);
      addBtnHandler('btnTackle', mobileTackle);
      addBtnHandler('btnAwaken', mobileAwaken);
      addBtnHandler('btnSwitch', () => {
        if (sendRemote('switch')) return;
        if (actions.switchHero) actions.switchHero();
      });

      const shootBtn = doc.getElementById('btnShoot');
      if (shootBtn) {
        registry.on(shootBtn, 'touchstart', e => {
          e.preventDefault();
          if (shootBtn.classList) shootBtn.classList.add('pressed');
          mobilePrimaryStart();
        }, { passive: false });
        registry.on(shootBtn, 'touchend', e => {
          e.preventDefault();
          if (shootBtn.classList) shootBtn.classList.remove('pressed');
          mobileShootRelease();
        }, { passive: false });
        registry.on(shootBtn, 'touchcancel', e => {
          e.preventDefault();
          if (shootBtn.classList) shootBtn.classList.remove('pressed');
          if (sendRemote('shootCancel')) return;
          const p = getActivePlayer();
          if (p) p.cancelShotCharge();
        }, { passive: false });
      }

      const pauseBtn = doc.getElementById('btnMobilePause');
      if (pauseBtn) {
        registry.on(pauseBtn, 'touchstart', e => {
          e.preventDefault();
          if (!G.gameRunning) return;
          if (sendRemote('pause')) return;
          if (actions.togglePause) actions.togglePause();
        }, { passive: false });
      }

      function setBtnVisual(el, iconText, labelText, pct) {
        if (!el) return;
        if (el.style && typeof el.style.setProperty === 'function' && pct != null) {
          el.style.setProperty('--cd-pct', pct.toFixed(0) + '%');
        }
        if (typeof el.querySelector === 'function') {
          const iconEl = el.querySelector('.m-btn-icon');
          const labelEl = el.querySelector('.m-btn-label');
          if (iconEl && iconEl.textContent !== iconText) iconEl.textContent = iconText;
          if (labelEl && labelEl.textContent !== labelText) labelEl.textContent = labelText;
        }
      }

      function toggleCls(el, cls, active) {
        if (!el || !el.classList || typeof el.classList.toggle !== 'function') return;
        el.classList.toggle(cls, !!active);
      }

      const interval = setInterval(() => {
        if (!G.gameRunning) return;
        const p = getActivePlayer();
        if (!p) return;
        const h = p.heroKey ? HEROES[p.heroKey] : (p.rivalKey ? RIVALS[p.rivalKey] : null);
        if (!h) return;

        // 1. Primary context button: Disparo (with ball) / Tackle (without ball)
        const primary = doc.getElementById('btnShoot');
        if (primary) {
          if (p.hasBall) {
            toggleCls(primary, 'mode-tackle', false);
            toggleCls(primary, 'cooling', false);
            toggleCls(primary, 'ready', true);
            setBtnVisual(primary, '⚽', 'DISPARO', 100);
          } else {
            const maxTackleCd = 3.1;
            const tackleReady = !(p.tackleCd > 0);
            const tPct = tackleReady ? 100 : Math.max(0, Math.min(100, (1 - p.tackleCd / maxTackleCd) * 100));
            toggleCls(primary, 'mode-tackle', true);
            toggleCls(primary, 'cooling', !tackleReady);
            toggleCls(primary, 'ready', tackleReady);
            setBtnVisual(primary, '🛡️', tackleReady ? 'TACKLE' : Math.ceil(p.tackleCd) + 's', tPct);
          }
        }

        // 2. Smart Ability + Auto-Awakening button
        const ability = doc.getElementById('btnAbility');
        if (ability) {
          const maxCd = p.activeMaxCd || h.activeCooldown || 8;
          const abilityReady = !(p.activeCd > 0);
          const cdPct = abilityReady ? 100 : Math.max(0, Math.min(100, (1 - p.activeCd / maxCd) * 100));
          const awakenReady = p.awakening >= 100 && !p.isAwakened;
          toggleCls(ability, 'awaken-ready', awakenReady);
          toggleCls(ability, 'awakened', !!p.isAwakened);
          toggleCls(ability, 'ready', abilityReady && !awakenReady);
          toggleCls(ability, 'cooling', !abilityReady && !awakenReady);
          if (awakenReady) {
            setBtnVisual(ability, '🔮', 'ULTI+E', 100);
          } else if (!abilityReady) {
            setBtnVisual(ability, '⚡', Math.ceil(p.activeCd) + 's', cdPct);
          } else if (p.isAwakened) {
            setBtnVisual(ability, '⚡', 'PODER+', 100);
          } else {
            setBtnVisual(ability, '⚡', 'LISTA', 100);
          }
        }

        // 3. Pass / Call-for-pass context button
        const passBtn = doc.getElementById('btnPass');
        if (passBtn) {
          if (p.hasBall) {
            toggleCls(passBtn, 'ready', true);
            toggleCls(passBtn, 'cooling', false);
            setBtnVisual(passBtn, '🦶', 'PASE', 100);
          } else {
            const mateHasBall = (G.players || []).some(m => m.team === p.team && m.hasBall && dist(m, p) > 40 && dist(m, p) < 550);
            toggleCls(passBtn, 'ready', mateHasBall);
            toggleCls(passBtn, 'cooling', !mateHasBall);
            setBtnVisual(passBtn, '✋', 'PEDIR', mateHasBall ? 100 : 35);
          }
        }
      }, 100);
      registry.addCleanup(() => clearInterval(interval));
    }

    function setup() {
      const registry = createListenerRegistry();
      setupKeyboard(registry);
      setupMobile(registry);
      return registry.cleanup;
    }

    return {
      setup,
      handleKeyDown,
      handleKeyUp,
      isMobile
    };
  }

  return { createInput };
});
