(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLStoryUI = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function createStoryUI(runtime) {
    const {
      G, MATCHES, HEROES, STORY, BLUE_ROLES,
      formation, audio: SFX, document,
      localStorage, sessionStorage,
      helpers
    } = runtime;
    const {
      orderLineupKeys, normalizeStoryLineup, getStoryBlueLineup
    } = formation;
    const {
      getActivePlayer, createPlayers, resetPositions,
      updateScoreUI, updateTimerUI, updateHeroPanel,
      updateCooldownUI, updateShotChargeUI, showAbilityNotif,
      resetFrameClock, startGame
    } = helpers;

    // === MINI MODO HISTORIA (SEGUNDA SELECCIÓN) ===
    const STORY_STORAGE_KEY = 'bluelockStoryProgress';
    function getStoryProgress(){
      try{
        const raw = localStorage.getItem(STORY_STORAGE_KEY);
        if(raw){ const parsed = JSON.parse(raw); if(parsed && Array.isArray(parsed.completed)) return parsed.completed; }
      } catch(e){}
      return [];
    }
    function setStoryProgress(completed){
      try{ localStorage.setItem(STORY_STORAGE_KEY, JSON.stringify({ completed: completed })); } catch(e){}
    }
    function completeStoryChapter(matchId){
      const progress = getStoryProgress();
      if(!progress.includes(matchId)) progress.push(matchId);
      setStoryProgress(progress);
    }
    function isStoryChapterUnlocked(chapter){
      if(!chapter) return false;
      if(!chapter.requires) return true;
      return getStoryProgress().includes(chapter.requires);
    }
    function formatStoryDuration(seconds){
      const total = Math.max(0, Math.round(seconds || 0));
      const mins = Math.floor(total / 60);
      const secs = total % 60;
      return mins + ':' + String(secs).padStart(2, '0');
    }
    
    // === STORY LINEUP / HALF TIME ===
    const lineupEditor = {
      open:false,
      mode:'prematch',
      matchId:'second6',
      selected:[],
      heroKey:''
    };
    function lineupRoleLabel(key){
      const role = BLUE_ROLES[key] || 'DEF';
      return role === 'FWD' ? 'DEL' : role === 'MID' ? 'MED' : 'DEF';
    }
    function setLineupError(text){
      const el = document.getElementById('lineupError');
      if(el) el.textContent = text || '';
    }
    function openLineupModal(matchId, options){
      const opts = options || {};
      const match = MATCHES[matchId];
      if(!match || !match.lineupSelect || !Array.isArray(match.blueSquad)) return false;
      const size = match.lineupSelect.size || 8;
      const mode = opts.mode === 'halftime' ? 'halftime' : 'prematch';
      const requested = Array.isArray(opts.lineup) ? opts.lineup : (getStoryBlueLineup(match) || []);
      let selected = orderLineupKeys(match, requested);
      if(selected.length !== size){
        selected = orderLineupKeys(match, (match.blueHeroes || []).slice(0, size));
      }
      const preferredHero = opts.heroKey || G.selectedHero || match.defaultHero || selected[0];
      lineupEditor.open = true;
      lineupEditor.mode = mode;
      lineupEditor.matchId = match.id;
      lineupEditor.selected = selected;
      lineupEditor.heroKey = selected.includes(preferredHero)
        ? preferredHero
        : (selected.includes(match.defaultHero) ? match.defaultHero : (selected[0] || ''));
      const modal = document.getElementById('lineupModal');
      if(modal) modal.classList.add('show');
      setLineupError('');
      renderLineupModal();
      return true;
    }
    function renderLineupModal(){
      const match = MATCHES[lineupEditor.matchId];
      if(!match || !match.lineupSelect) return;
      const size = match.lineupSelect.size || 8;
      const squad = match.blueSquad || [];
      const selected = new Set(lineupEditor.selected);
      const isHalftime = lineupEditor.mode === 'halftime';
      const title = document.getElementById('lineupTitle');
      const subtitle = document.getElementById('lineupSubtitle');
      const count = document.getElementById('lineupCount');
      const grid = document.getElementById('lineupGrid');
      const heroSelect = document.getElementById('lineupHeroSelect');
      const cancelBtn = document.getElementById('lineupCancelBtn');
      const closeBtn = document.getElementById('lineupCloseBtn');
      if(title) title.textContent = isHalftime ? 'CAMBIOS · DESCANSO' : 'ALINEACIÓN BLUE LOCK';
      if(subtitle){
        subtitle.textContent = isHalftime
          ? 'Segunda parte: U20 sustituye a Haru Hayate por Shidou. Ajusta tu alineación y tu héroe.'
          : 'Elige 8 de los 10 convocados de Blue Lock y el héroe que controlarás contra U20 Japón.';
      }
      if(count) count.textContent = 'SELECCIONADOS ' + selected.size + '/' + size;
      if(cancelBtn) cancelBtn.style.display = isHalftime ? 'none' : '';
      if(closeBtn) closeBtn.style.display = isHalftime ? 'none' : '';
      if(grid){
        grid.innerHTML = '';
        for(const key of squad){
          const cfg = HEROES[key];
          if(!cfg) continue;
          const isSelected = selected.has(key);
          const isHero = isSelected && lineupEditor.heroKey === key;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'lineup-player' + (isSelected ? ' selected' : '') + (isHero ? ' hero' : '');
          btn.dataset.key = key;
          btn.style.setProperty('--player-color', cfg.color || '#00d9ff');
          btn.disabled = !isSelected && selected.size >= size;
          btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
          btn.innerHTML = '<span class="lineup-player-role">' + lineupRoleLabel(key) + '</span>' +
            '<span class="lineup-player-name">' + cfg.name + '</span>' +
            '<span class="lineup-player-tag">' + (isHero ? 'HÉROE' : (isSelected ? 'TITULAR' : 'SUPLENTE')) + '</span>';
          btn.addEventListener('click', () => toggleLineupPlayer(key));
          grid.appendChild(btn);
        }
      }
      if(heroSelect){
        heroSelect.innerHTML = '';
        const selectedOrder = orderLineupKeys(match, lineupEditor.selected);
        for(const key of selectedOrder){
          const cfg = HEROES[key];
          if(!cfg) continue;
          const opt = document.createElement('option');
          opt.value = key;
          opt.textContent = cfg.name;
          heroSelect.appendChild(opt);
        }
        heroSelect.disabled = selectedOrder.length === 0;
        if(lineupEditor.heroKey && selectedOrder.includes(lineupEditor.heroKey)) heroSelect.value = lineupEditor.heroKey;
        heroSelect.onchange = () => {
          const key = heroSelect.value;
          if(!lineupEditor.selected.includes(key)) return;
          lineupEditor.heroKey = key;
          setLineupError('');
          renderLineupModal();
        };
      }
    }
    function toggleLineupPlayer(key){
      const match = MATCHES[lineupEditor.matchId];
      if(!match || !match.lineupSelect || !Array.isArray(match.blueSquad) || !match.blueSquad.includes(key)) return;
      const size = match.lineupSelect.size || 8;
      const idx = lineupEditor.selected.indexOf(key);
      if(idx >= 0){
        lineupEditor.selected.splice(idx, 1);
      } else {
        if(lineupEditor.selected.length >= size){
          setLineupError('Ya tienes ' + size + ' jugadores. Quita a uno antes de añadir otro.');
          return;
        }
        lineupEditor.selected.push(key);
      }
      lineupEditor.selected = orderLineupKeys(match, lineupEditor.selected);
      if(!lineupEditor.selected.includes(lineupEditor.heroKey)){
        lineupEditor.heroKey = lineupEditor.selected.includes(match.defaultHero)
          ? match.defaultHero
          : (lineupEditor.selected[0] || '');
      }
      setLineupError('');
      renderLineupModal();
    }
    function confirmLineupModal(){
      const match = MATCHES[lineupEditor.matchId];
      if(!match || !match.lineupSelect) return;
      const size = match.lineupSelect.size || 8;
      if(lineupEditor.selected.length !== size){
        setLineupError('Debes seleccionar exactamente ' + size + ' jugadores (' + lineupEditor.selected.length + '/' + size + ').');
        return;
      }
      if(!lineupEditor.heroKey || !lineupEditor.selected.includes(lineupEditor.heroKey)){
        setLineupError('Elige un héroe entre los ' + size + ' titulares.');
        return;
      }
      const ordered = orderLineupKeys(match, lineupEditor.selected);
      const heroKey = lineupEditor.heroKey;
      const mode = lineupEditor.mode;
      if(mode === 'halftime'){
        closeLineupModal();
        applyStoryHalftime(ordered, heroKey);
        return;
      }
      closeStoryScreen();
      SFX.init(); SFX.resume(); SFX.ui();
      G.selectedMatch = match.id;
      if(match.duration) G.matchDuration = match.duration;
      closeLineupModal();
      startGame(heroKey, { matchId: match.id, matchDuration: match.duration || G.matchDuration, storyLineup: ordered });
    }
    function closeLineupModal(){
      lineupEditor.open = false;
      const modal = document.getElementById('lineupModal');
      if(modal) modal.classList.remove('show');
      setLineupError('');
    }
    function cancelLineupModal(){
      if(lineupEditor.mode === 'halftime') return;
      closeLineupModal();
      SFX.ui();
    }
    function setupLineupModal(){
      const confirmBtn = document.getElementById('lineupConfirmBtn');
      const cancelBtn = document.getElementById('lineupCancelBtn');
      const closeBtn = document.getElementById('lineupCloseBtn');
      if(confirmBtn) confirmBtn.addEventListener('click', confirmLineupModal);
      if(cancelBtn) cancelBtn.addEventListener('click', cancelLineupModal);
      if(closeBtn) closeBtn.addEventListener('click', cancelLineupModal);
    }
    function triggerStoryHalftime(){
      if(!G.storyMode || G.storyHalftimeDone || G.halftimeModalOpen) return;
      const match = MATCHES[G.selectedMatch];
      if(!match || !match.redRivalsSecondHalf) return;
      G.storyHalftimeDone = true;
      G.paused = true;
      G.halftimeModalOpen = true;
      const active = getActivePlayer();
      if(active) active.cancelShotCharge();
      SFX.whistle(false);
      openLineupModal(match.id, {
        mode: 'halftime',
        lineup: getStoryBlueLineup(match) || match.blueHeroes,
        heroKey: G.selectedHero
      });
    }
    function applyStoryHalftime(lineupKeys, heroKey){
      const match = MATCHES[G.selectedMatch];
      if(!G.storyMode || !match || !match.lineupSelect) return false;
      const lineup = normalizeStoryLineup(match, lineupKeys) || normalizeStoryLineup(match, match.blueHeroes);
      if(!lineup || !lineup.length) return false;
      let nextHero = heroKey;
      if(!lineup.includes(nextHero)){
        nextHero = lineup.includes(match.defaultHero) ? match.defaultHero : lineup[0];
      }
      G.storyLineup = lineup;
      G.selectedHero = nextHero;
      G.storyHalf = 'second';
      G.halftimeModalOpen = false;
      closeLineupModal();
      G.paused = false;
      createPlayers();
      resetPositions();
      updateScoreUI(); updateTimerUI(); updateHeroPanel(getActivePlayer()); updateCooldownUI(); updateShotChargeUI();
      showAbilityNotif('SEGUNDO TIEMPO · SHIDOU AL CAMPO', '#00d9ff');
      resetFrameClock();
      return true;
    }
    function renderStoryChapters(){
      const container = document.getElementById('storyChapters');
      if(!container) return;
      if(!STORY || !STORY.chapters) return;
      container.innerHTML = '';
      STORY.chapters.forEach(ch => {
        const match = MATCHES[ch.matchId];
        if(!match) return;
        const locked = !isStoryChapterUnlocked(ch);
        const done = getStoryProgress().includes(ch.matchId);
        const color = (HEROES[match.blueHeroes[0]] || {}).color || '#4fc3f7';
        const card = document.createElement('div');
        card.className = 'story-card' + (locked ? ' locked' : '') + (done ? ' done' : '');
        card.dataset.match = ch.matchId;
        card.style.setProperty('--story-color', color);
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', (locked ? 'Capítulo bloqueado: ' : 'Capítulo disponible: ') + ch.brief);
        card.innerHTML =
          '<div class="story-card-top"><span class="story-card-num">CAPÍTULO ' + ch.order + '</span>' +
          '<span class="story-card-size">' + ch.size + '</span>' +
          '<span class="story-card-state">' + (done ? 'COMPLETADO' : (locked ? 'BLOQUEADO' : 'NUEVO')) + '</span>' +
          '</div>' +
          '<div class="story-card-teams">' + match.blueLabel + ' <span class="story-vs">VS</span> ' + match.redLabel + '</div>' +
          '<div class="story-card-brief">' + ch.brief + '</div>' +
          '<div class="story-card-foot"><span class="story-card-meta">' + formatStoryDuration(match.duration) + ' · ' + (match.objective ? ('Anota ' + (match.objective.goals || 1) + ' gol' + ((match.objective.goals || 1) === 1 ? '' : 'es') + ' antes de que te anoten ' + (match.objective.rivalLimit || 5)) : (locked ? 'Derrota para desbloquear el siguiente' : (done ? 'Rejugar el capítulo' : 'Gana el capítulo para desbloquear el siguiente'))) + '</span>' +
          '<span class="story-card-action">' + (locked ? '🔒' : (done ? 'REJUGAR' : 'JUGAR ▶')) + '</span>' +
          '</div>';
        card.addEventListener('click', () => { if(!locked) startStoryChapter(ch.matchId); });
        container.appendChild(card);
      });
      const progressEl = document.getElementById('storyProgress');
      if(progressEl){
        const total = STORY.chapters.length;
        const doneCount = getStoryProgress().length;
        progressEl.textContent = 'CAPÍTULOS SUPERADOS ' + doneCount + '/' + total;
      }
      const tagline = document.getElementById('storyTagline');
      if(tagline && STORY.tagline) tagline.textContent = STORY.tagline;
    }
    function openStoryScreen(){
      const el = document.getElementById('storyScreen');
      if(!el) return;
      el.classList.add('show');
      renderStoryChapters();
    }
    function closeStoryScreen(){
      const el = document.getElementById('storyScreen');
      if(el) el.classList.remove('show');
    }
    function startStoryChapter(matchId){
      const match = MATCHES[matchId];
      if(!match || !match.story) return;
      if(match.forcedHero && !match.blueHeroes.includes(match.forcedHero)) return;
      const chapters = (STORY && STORY.chapters) || [];
      const index = chapters.findIndex(c => c.matchId === matchId);
      if(index < 0 || !isStoryChapterUnlocked(chapters[index])) return;
      if(match.lineupSelect){
        SFX.init(); SFX.resume(); SFX.ui();
        // Do not touch G.selectedMatch/G.matchDuration until the lineup is
        // confirmed: cancelling the modal must leave normal matches untouched.
        openLineupModal(match.id, {
          mode: 'prematch',
          lineup: match.blueHeroes,
          heroKey: match.defaultHero || match.blueHeroes[0]
        });
        return;
      }
      closeStoryScreen();
      SFX.init(); SFX.resume(); SFX.ui();
      G.selectedMatch = match.id;
      if(match.duration) G.matchDuration = match.duration;
      startGame(match.forcedHero || match.blueHeroes[0], { matchId: match.id, matchDuration: match.duration || G.matchDuration });
    }
    const storyBtn = document.getElementById('storyBtn');
    if(storyBtn) storyBtn.addEventListener('click', () => { SFX.ui(); openStoryScreen(); });
    const storyBackBtn = document.getElementById('storyBackBtn');
    if(storyBackBtn) storyBackBtn.addEventListener('click', () => closeStoryScreen());
    try{
      if(sessionStorage.getItem('bluelockOpenStory') === '1'){
        sessionStorage.removeItem('bluelockOpenStory');
        openStoryScreen();
      }
    } catch(e){}

    return {
      STORY_STORAGE_KEY,
      lineupEditor,
      getStoryProgress,
      setStoryProgress,
      completeStoryChapter,
      isStoryChapterUnlocked,
      formatStoryDuration,
      lineupRoleLabel,
      openLineupModal,
      renderLineupModal,
      toggleLineupPlayer,
      confirmLineupModal,
      closeLineupModal,
      cancelLineupModal,
      setupLineupModal,
      triggerStoryHalftime,
      applyStoryHalftime,
      renderStoryChapters,
      openStoryScreen,
      closeStoryScreen,
      startStoryChapter
    };
  }

  return { createStoryUI };
});
