(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLFormationEditor = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function createFormationEditor(runtime) {
    const {
      G, MATCHES, HEROES, charImages, formation,
      getMenuMatchId, audio, document: doc
    } = runtime;

    const state = {
      open: false,
      matchId: 'japan',
      heroKey: 'isagi',
      positions: {},
      dragging: null
    };

    function setFormationStatus(text) {
      const el = doc.getElementById('formationStatus');
      if (el) el.textContent = text;
    }

    function populateFormationHeroSelect() {
      const select = doc.getElementById('formationHeroSelect');
      if (!select) return;
      const match = MATCHES[state.matchId] || MATCHES.japan;
      select.innerHTML = '';
      match.blueHeroes.forEach(hk => {
        const option = doc.createElement('option');
        option.value = hk;
        option.textContent = HEROES[hk] ? HEROES[hk].name : hk;
        select.appendChild(option);
      });
      select.value = state.heroKey;
    }

    function renderFormationEditor() {
      const tokenWrap = doc.getElementById('formationTokens');
      const field = doc.getElementById('formationField');
      if (!tokenWrap || !field) return;
      populateFormationHeroSelect();
      tokenWrap.innerHTML = '';
      const saved = formation.loadFormationPositions(state.matchId, state.heroKey);
      state.positions = saved
        ? JSON.parse(JSON.stringify(saved))
        : formation.getDefaultFormationPositions(state.matchId, state.heroKey);

      for (const [key, pos] of Object.entries(state.positions)) {
        const token = doc.createElement('div');
        token.className = 'formation-token';
        token.dataset.key = key;
        const hero = key === 'gagamaru' ? null : HEROES[key];
        const color = key === 'gagamaru' ? '#ffd700' : (hero ? hero.color : '#fff');
        token.style.setProperty('--token-color', color);
        token.dataset.num = key === 'gagamaru' ? 'GK' : (hero ? hero.num : '');
        token.title = key === 'gagamaru' ? 'GAGAMARU' : (hero ? hero.name : key);
        const img = charImages[key];
        if (img && img.src) token.style.backgroundImage = `url("${img.src}")`;
        token.style.left = (pos.x * 100) + '%';
        token.style.top = (pos.y * 100) + '%';

        token.addEventListener('pointerdown', e => {
          e.preventDefault();
          state.dragging = key;
          token.classList.add('dragging');
          try { token.setPointerCapture(e.pointerId); } catch {}
        });
        token.addEventListener('pointermove', e => {
          if (state.dragging !== key) return;
          const rect = field.getBoundingClientRect();
          const x = (e.clientX - rect.left) / rect.width;
          const y = (e.clientY - rect.top) / rect.height;
          const clamped = formation.clampFormationPosition(key, x, y);
          state.positions[key] = clamped;
          token.style.left = (clamped.x * 100) + '%';
          token.style.top = (clamped.y * 100) + '%';
        });
        const stopDrag = () => {
          if (state.dragging !== key) return;
          state.dragging = null;
          token.classList.remove('dragging');
          setFormationStatus('Movimiento listo. Recuerda guardar.');
        };
        token.addEventListener('pointerup', stopDrag);
        token.addEventListener('pointercancel', stopDrag);

        tokenWrap.appendChild(token);
      }
    }

    function openFormationEditor() {
      // The formation editor belongs to the normal menu, never to a story match.
      const menuMatchId = getMenuMatchId();
      const match = MATCHES[menuMatchId] || MATCHES.japan;
      state.matchId = menuMatchId;
      state.heroKey = match.blueHeroes.includes(G.selectedHero) ? G.selectedHero : match.blueHeroes[0];
      state.open = true;
      renderFormationEditor();
      doc.getElementById('formationModal').classList.add('show');
      setFormationStatus('');
    }

    function closeFormationEditor() {
      state.open = false;
      state.dragging = null;
      doc.getElementById('formationModal').classList.remove('show');
    }

    function saveFormationEditor() {
      formation.saveFormationPositions(state.matchId, state.heroKey, state.positions);
      setFormationStatus('Formación guardada.');
    }

    function resetFormationEditor() {
      formation.clearFormationPositions(state.matchId, state.heroKey);
      state.positions = formation.getDefaultFormationPositions(state.matchId, state.heroKey);
      renderFormationEditor();
      setFormationStatus('Formación restablecida.');
    }

    function setupFormationEditor() {
      const btn = doc.getElementById('formationBtn');
      const select = doc.getElementById('formationHeroSelect');
      const saveBtn = doc.getElementById('formationSaveBtn');
      const resetBtn = doc.getElementById('formationResetBtn');
      const closeBtn = doc.getElementById('formationCloseBtn');
      if (btn) btn.addEventListener('click', () => { if (audio && audio.ctx) audio.ui(); openFormationEditor(); });
      if (select) select.addEventListener('change', () => {
        state.heroKey = select.value;
        renderFormationEditor();
        setFormationStatus('');
      });
      if (saveBtn) saveBtn.addEventListener('click', saveFormationEditor);
      if (resetBtn) resetBtn.addEventListener('click', resetFormationEditor);
      if (closeBtn) closeBtn.addEventListener('click', closeFormationEditor);
    }

    return {
      state,
      openFormationEditor,
      closeFormationEditor,
      saveFormationEditor,
      resetFormationEditor,
      setupFormationEditor,
      renderFormationEditor
    };
  }

  return { createFormationEditor };
});
