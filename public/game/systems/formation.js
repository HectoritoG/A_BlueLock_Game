(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLFormation = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function createFormationSystem(runtime) {
    const { constants, math, G, storage } = runtime;
    const {
      MATCHES, FIELD, BLUE_ROLES,
      FORMATION_STORAGE_PREFIX, FORMATION_DEFAULT_SLOTS
    } = constants;
    const { clamp } = math;
    const memory = {};

    function getFormationFieldHeroes(matchId, heroKey) {
      const match = MATCHES[matchId] || MATCHES.japan;
      return match.blueHeroes.filter(h => h !== heroKey).concat([heroKey]);
    }

    function orderLineupKeys(match, keys) {
      if (!match || !Array.isArray(match.blueSquad) || !Array.isArray(keys)) return [];
      const wanted = new Set(keys);
      return match.blueSquad.filter(k => wanted.has(k));
    }

    function normalizeStoryLineup(match, keys) {
      if (!match || !match.lineupSelect || !Array.isArray(match.blueSquad)) return null;
      const size = match.lineupSelect.size || 8;
      const squad = match.blueSquad;
      const unique = [];
      if (Array.isArray(keys)) {
        for (const key of keys) {
          if (squad.includes(key) && !unique.includes(key)) unique.push(key);
        }
      }
      const fallback = (match.blueHeroes || []).filter(k => squad.includes(k));
      const source = unique.length === size ? unique : (fallback.length === size ? fallback : squad.slice(0, size));
      return orderLineupKeys(match, source);
    }

    function getStoryBlueLineup(match) {
      if (!match || !match.lineupSelect) return null;
      return normalizeStoryLineup(match, G.storyLineup) || normalizeStoryLineup(match, match.blueHeroes);
    }

    function getStoryBlueSlots(match, lineup) {
      if (!match) return [];
      const selected = lineup || getStoryBlueLineup(match) || match.blueHeroes || [];
      const wanted = new Set(selected);
      const pool = match.blueSlotPool || match.blueSlots || [];
      return pool.filter(slot => wanted.has(slot.key));
    }

    function getActiveRedRoster(match) {
      if (!match) return [];
      if (G.storyMode && G.storyHalf === 'second' && Array.isArray(match.redRivalsSecondHalf)) {
        return match.redRivalsSecondHalf;
      }
      return match.redRivals || [];
    }

    function getActiveRedSlots(match) {
      if (!match) return null;
      if (G.storyMode && G.storyHalf === 'second' && Array.isArray(match.redSlotsSecondHalf)) {
        return match.redSlotsSecondHalf;
      }
      return match.redSlots || null;
    }

    function getBlueFormation(heroKeys) {
      const counts = { FWD: 0, MID: 0, DEF: 0 };
      return heroKeys.map(hk => {
        const role = BLUE_ROLES[hk] || 'DEF';
        const idx = counts[role]++;
        const slots = FORMATION_DEFAULT_SLOTS[role];
        const slot = slots[idx % slots.length];
        return {
          heroKey: hk,
          role,
          x: FIELD.x + slot.x * (FIELD.w / 2),
          y: FIELD.y + slot.y * FIELD.h
        };
      });
    }

    function getFormationStorageKey(matchId, heroKey) {
      return FORMATION_STORAGE_PREFIX + matchId + ':' + heroKey;
    }

    function formationPosToAbsolute(pos) {
      return {
        x: FIELD.x + clamp(pos.x, 0, 1) * (FIELD.w / 2),
        y: FIELD.y + clamp(pos.y, 0, 1) * FIELD.h
      };
    }

    function absoluteToFormationPos(pos) {
      return {
        x: clamp((pos.x - FIELD.x) / (FIELD.w / 2), 0, 1),
        y: clamp((pos.y - FIELD.y) / FIELD.h, 0, 1)
      };
    }

    function loadFormationPositions(matchId, heroKey) {
      const key = getFormationStorageKey(matchId, heroKey);
      try {
        if (storage && typeof storage.getItem === 'function') {
          const raw = storage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.positions && typeof parsed.positions === 'object') {
              return parsed.positions;
            }
          }
        }
      } catch {}
      if (memory[key] && memory[key].positions) return memory[key].positions;
      return null;
    }

    function saveFormationPositions(matchId, heroKey, positions) {
      const key = getFormationStorageKey(matchId, heroKey);
      memory[key] = { positions };
      try {
        if (storage && typeof storage.setItem === 'function') {
          storage.setItem(key, JSON.stringify({ version: 1, positions }));
        }
      } catch {}
    }

    function clearFormationPositions(matchId, heroKey) {
      const key = getFormationStorageKey(matchId, heroKey);
      delete memory[key];
      try {
        if (storage && typeof storage.removeItem === 'function') {
          storage.removeItem(key);
        }
      } catch {}
    }

    function getFormationWithGK(matchId, heroKey) {
      const match = MATCHES[matchId] || MATCHES.japan;
      const saved = loadFormationPositions(matchId, heroKey);
      if (match.blueSlotPool) {
        const slots = [{
          key: 'gagamaru',
          role: 'GK',
          x: FIELD.x + FORMATION_DEFAULT_SLOTS.GK[0].x * (FIELD.w / 2),
          y: FIELD.y + FORMATION_DEFAULT_SLOTS.GK[0].y * FIELD.h
        }];
        for (const slot of getStoryBlueSlots(match)) {
          let x = slot.x, y = slot.y;
          if (saved && saved[slot.key]) {
            const abs = formationPosToAbsolute(saved[slot.key]);
            x = abs.x; y = abs.y;
          }
          slots.push({ key: slot.key, role: slot.role, x: FIELD.x + x * (FIELD.w / 2), y: FIELD.y + y * FIELD.h });
        }
        return slots;
      }
      if (match.blueSlots) {
        const slots = [{
          key: 'gagamaru',
          role: 'GK',
          x: FIELD.x + FORMATION_DEFAULT_SLOTS.GK[0].x * (FIELD.w / 2),
          y: FIELD.y + FORMATION_DEFAULT_SLOTS.GK[0].y * FIELD.h
        }];
        for (const slot of match.blueSlots) {
          let x = slot.x, y = slot.y;
          if (saved && saved[slot.key]) {
            const abs = formationPosToAbsolute(saved[slot.key]);
            x = abs.x; y = abs.y;
          }
          slots.push({ key: slot.key, role: slot.role, x: FIELD.x + x * (FIELD.w / 2), y: FIELD.y + y * FIELD.h });
        }
        return slots;
      }
      const fieldHeroes = getFormationFieldHeroes(matchId, heroKey);
      const defaults = getBlueFormation(fieldHeroes);
      const slots = [{
        key: 'gagamaru',
        role: 'GK',
        x: FIELD.x + FORMATION_DEFAULT_SLOTS.GK[0].x * (FIELD.w / 2),
        y: FIELD.y + FORMATION_DEFAULT_SLOTS.GK[0].y * FIELD.h
      }];
      if (saved && saved.gagamaru) {
        const abs = formationPosToAbsolute(saved.gagamaru);
        slots[0].x = abs.x; slots[0].y = abs.y;
      }
      for (const slot of defaults) {
        let x = slot.x, y = slot.y;
        if (saved && saved[slot.heroKey]) {
          const abs = formationPosToAbsolute(saved[slot.heroKey]);
          x = abs.x; y = abs.y;
        }
        slots.push({ key: slot.heroKey, role: slot.role, x, y });
      }
      return slots;
    }

    function getDefaultFormationPositions(matchId, heroKey) {
      const out = {};
      for (const slot of getFormationWithGK(matchId, heroKey)) {
        out[slot.key] = absoluteToFormationPos(slot);
      }
      return out;
    }

    function clampFormationPosition(key, x, y) {
      if (key === 'gagamaru') {
        return { x: clamp(x, 0.010, 0.080), y: clamp(y, 0.300, 0.700) };
      }
      return { x: clamp(x, 0.020, 0.980), y: clamp(y, 0.040, 0.960) };
    }

    return {
      getFormationFieldHeroes,
      orderLineupKeys,
      normalizeStoryLineup,
      getStoryBlueLineup,
      getStoryBlueSlots,
      getActiveRedRoster,
      getActiveRedSlots,
      getBlueFormation,
      getFormationStorageKey,
      formationPosToAbsolute,
      absoluteToFormationPos,
      loadFormationPositions,
      saveFormationPositions,
      clearFormationPositions,
      getFormationWithGK,
      getDefaultFormationPositions,
      clampFormationPosition
    };
  }

  return { createFormationSystem };
});
