(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLConstants = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const HEROES = {
    isagi: { name:'ISAGI', passive:'Spatial Awareness', active:'Direct Shot', awakenName:'World\'s Best', passiveDesc:'Pases precisos y visión de juego.', activeDesc:'Sin balón: al recibir o con un balón suelto muy cerca, dispara automáticamente al ángulo más abierto y gana velocidad x1.2 mientras esté armado.', awakenDesc:'Dash + mismo disparo automático o tiro directo a balón suelto; muy difícil de atajar y gana velocidad x1.3 mientras esté armado.', color:'#4fc3f7', num:'11', speed:3.9, ballControl:1.3, passPower:1.8, passAccuracy:1.7, shotPower:1.3, shotAccuracy:1.5, size:1.0, dribbleStyle:'calculated', activeDuration:1.0, activeCooldown:11.0, awakenDuration:8.0, rarity:'SR' },
    rin: { name:'RIN', passive:'Precision Striker', active:'Pulverize', awakenName:'Pulverize Curve', passiveDesc:'Disparos potentes y precisos.', activeDesc:'Carga un tiro curvo al palo lejano y ralentiza a todos.', awakenDesc:'Congela el tiempo un instante y remata con un tiro curvo potente.', color:'#2dd4a8', num:'10', speed:4.0, ballControl:1.2, passPower:1.2, passAccuracy:1.2, shotPower:1.7, shotAccuracy:1.7, size:1.0, dribbleStyle:'aggressive', activeDuration:2.0, activeCooldown:9.0, awakenDuration:12.0, rarity:'SSR' },
    nagi: { name:'NAGI', passive:'Perfect Trap', active:'Trap', awakenName:'Genius Trap', passiveDesc:'Control perfecto y 0.9s de inmunidad al recibir el balón.', activeDesc:'Con balón: carga y remata un tiro trampa; si un rival intenta robarte, ejecutas un Fake Volley. Sin balón: dash hacia la pelota; si la atrapas, aturdes rivales cercanos y rematas con Trap Shot.', awakenDesc:'Voleas falsas encadenadas: cada intento de robo ejecuta un Fake Volley; a la 4.ª, remate automático esquinado con Five Stage Volley. Sin balón: dash al balón, aturde y remata con Trap Shot. Sin cooldown hasta el remate.', color:'#b14aed', num:'07', speed:3.6, ballControl:2.5, passPower:1.2, passAccuracy:1.2, shotPower:1.5, shotAccuracy:1.4, size:1.05, dribbleStyle:'sticky', activeDuration:1.5, activeCooldown:8.0, awakenDuration:8.0, rarity:'SSR' },
    bachira: { name:'BACHIRA', passive:'Monster Dribble', active:'Scissors Dribble', awakenName:'Elastic Sombrero', passiveDesc:'Regate impredecible y difícil de tacklear.', activeDesc:'Tijeras que aturden rivales y avanzan. Al activar, elimina efectos de control.', awakenDesc:'Combo invencible e inmune a efectos de control: Tijeras → Elástica → Sombrerito.', color:'#ffd700', num:'08', speed:4.3, ballControl:1.7, passPower:1.2, passAccuracy:1.2, shotPower:1.2, shotAccuracy:1.2, size:1.0, dribbleStyle:'zigzag', activeDuration:2.5, activeCooldown:14.0, awakenDuration:8.0, rarity:'SR' },
    chigiri: { name:'CHIGIRI', passive:'Speed Demon', active:'Light Speed', awakenName:'Lightspeed God', passiveDesc:'El más rápido del campo.', activeDesc:'2.5s de velocidad x1.3 y roba al contacto.', awakenDesc:'Mini dash, velocidad x1.7 y roba el balón al chocar.', color:'#e8365d', num:'22', speed:4.8, ballControl:1.4, passPower:1.2, passAccuracy:1.2, shotPower:1.3, shotAccuracy:1.3, size:0.95, dribbleStyle:'speed', activeDuration:2.5, activeCooldown:19.0, awakenDuration:8.0, rarity:'SR' },
    yukimiya: { name:'YUKIMIYA', passive:'Phantom Dribble', active:'La Boba', awakenName:'Phantom Feint', passiveDesc:'Regate elegante que confunde a los rivales.', activeDesc:'Crea un fantasma, da un dash y es inmune a control; aturde rivales cercanos y gana velocidad x1.2 por 2s.', awakenDesc:'La Boba x3 seguidas con dash e inmunidad a control (0.5s entre cada una y menos distancia), aturde 1.2s y gana velocidad x1.2.', color:'#ffb347', num:'16', speed:4.1, ballControl:1.8, passPower:1.2, passAccuracy:1.2, shotPower:1.3, shotAccuracy:1.3, size:1.0, dribbleStyle:'precise', activeDuration:1.8, activeCooldown:10.0, awakenDuration:8.0, rarity:'R' },
    kurona: { name:'KURONA', passive:'Shark Tackle', active:'Planetary Hotline', awakenName:'Apex Predator', passiveDesc:'Su tacleada DASH tiene mayor alcance.', activeDesc:'Dash + pase perfecto; el aliado hace un dash y te lo devuelve. 3s: agujero negro que ralentiza rivales y roba al chocar.', awakenDesc:'Hotline potenciado: el compañero hace un dash mayor + agujero negro que ralentiza rivales 3s y roba al chocar.', color:'#c27890', num:'23', speed:4.4, ballControl:1.4, passPower:1.2, passAccuracy:1.2, shotPower:1.3, shotAccuracy:1.3, size:0.95, dribbleStyle:'speed', activeDuration:3.0, activeCooldown:11.0, awakenDuration:8.0, rarity:'R' },
    hiori: { name:'HIORI', passive:'AI Network', active:'Cold Pass', awakenName:'System Override', passiveDesc:'Calcula rutas y sus pases curvan automáticamente.', activeDesc:'Pase perfecto que prioriza al jugador humano + ralentiza rivales 1.5s.', awakenDesc:'Pase perfecto + crea un área de copo de nieve celeste: congela rivales 1.5s y los ralentiza 3s.', color:'#00ff88', num:'14', speed:4.0, ballControl:1.6, passPower:2.0, passAccuracy:2.2, shotPower:1.3, shotAccuracy:1.1, size:1.0, dribbleStyle:'tactical', activeDuration:1.0, activeCooldown:7.0, awakenDuration:8.0, rarity:'SR' },
    kunigami: { name:'KUNIGAMI', passive:'Power Forward', active:'Power Dash', awakenName:'Hero Shot', passiveDesc:'Disparos devastadores y embestidas potentes.', activeDesc:'Embiste con escudo hacia adelante.', awakenDesc:'Escudo reforzado y embestida más potente.', color:'#ff8c00', num:'22', speed:3.8, ballControl:1.2, passPower:2.0, passAccuracy:2.0, shotPower:3.4, shotAccuracy:2.6, size:1.1, dribbleStyle:'aggressive', activeDuration:1.5, activeCooldown:8.0, awakenDuration:8.0, rarity:'SR' },
    kaiser: { name:'KAISER', passive:'Absolute Accuracy', active:'Ruta del Emperador', awakenName:'Ruta del Emperador: Zero', passiveDesc:'Sus disparos son devastadores y precisos.', activeDesc:'Sin balón: mini dash en zigzag con partículas rosa y azul. Si recibes el balón en 2s, disparas el Kaiser Impact. Con balón: Kaiser Impact directo.', awakenDesc:'Ruta mejorada: zigzag más rápido. Si recibes el balón en 2s, ejecutas el Kaiser Impact Zero. Con balón: dash + tiro curvo.', color:'#e040fb', num:'10', speed:4.1, ballControl:1.4, passPower:1.3, passAccuracy:1.5, shotPower:2.0, shotAccuracy:1.8, size:1.0, dribbleStyle:'aggressive', activeDuration:1.5, activeCooldown:8.0, awakenDuration:10.0, rarity:'SSR' },
    ness: { name:'NESS', passive:'Precision Dribble', active:'World Class Pass', awakenName:'World Class Awakening', passiveDesc:'Regate preciso y pases de clase mundial.', activeDesc:'Pase no interceptable al compañero. Reinicia su cooldown y pasas a controlarlo.', awakenDesc:'Pase no interceptable que despierta al compañero en vez de reiniciar su cooldown; pasas a controlarlo.', color:'#4488ff', num:'14', speed:3.9, ballControl:1.8, passPower:2.2, passAccuracy:2.4, shotPower:1.2, shotAccuracy:1.3, size:1.0, dribbleStyle:'precise', activeDuration:1.5, activeCooldown:7.0, awakenDuration:8.0, rarity:'SR' },
    kiyora: { name:'KIYORA', passive:'Agile Steps', active:'Breakdance Spin', awakenName:'Breakdance Storm', passiveDesc:'Esquiva natural y aceleración superior.', activeDesc:'Con balón: giro breakdance que aturde a los rivales cercanos, pasa y da velocidad x1.3. Sin balón: rechaza el balón solo si un rival lo tiene y aturde 1.8s.', awakenDesc:'Aturdimiento aumentado y velocidad x1.4 por 2s.', color:'#00e5a0', num:'15', speed:4.7, ballControl:1.7, passPower:1.6, passAccuracy:1.6, shotPower:1.2, shotAccuracy:1.2, size:0.95, dribbleStyle:'speed', activeDuration:2.0, activeCooldown:9.0, awakenDuration:8.0, rarity:'SR' },
    aryu: { name:'ARYU', passive:'Aerial Reach', active:'Graceful Tackle', awakenName:'Perfect Steal', passiveDesc:'Alto y con gran dominio aéreo: intercepta balones y tiros cercanos.', activeDesc:'Intercepta balones cercanos con su largo alcance y sale con un mini dash.', awakenDesc:'Alcance aéreo mayor y mini dash más potente.', color:'#ff66aa', num:'05', speed:3.9, ballControl:1.3, passPower:1.5, passAccuracy:1.5, shotPower:1.5, shotAccuracy:1.5, size:1.25, dribbleStyle:'defensive', activeDuration:1.5, activeCooldown:5.0, awakenDuration:8.0, rarity:'SR' },
    tokimitsu: { name:'TOKIMITSU', passive:'Power Forward', active:'Shield Charge', awakenName:'Hero Shield', passiveDesc:'Embiste potente que abre huecos.', activeDesc:'Empuja y aturde a los rivales cercanos y gana un escudo contra tacleadas.', awakenDesc:'Embestida y escudo más largos.', color:'#44aa44', num:'17', speed:3.8, ballControl:1.2, passPower:2.0, passAccuracy:2.0, shotPower:3.4, shotAccuracy:2.6, size:1.1, dribbleStyle:'aggressive', activeDuration:1.5, activeCooldown:3.5, awakenDuration:8.0, rarity:'SR' },
    barou: { name:'BAROU', passive:'Center Shot King', active:'Charging King', awakenName:'Tyrant King', passiveDesc:'Dispara hacia el poste lejano del portero y remata con mucha potencia.', activeDesc:'Carga en zigzag de giros rectos con escudo: embiste y aturde a los rivales cercanos.', awakenDesc:'Zigzag más potente y escudo más largo.', color:'#ffd700', num:'04', speed:3.9, ballControl:1.4, passPower:1.6, passAccuracy:1.6, shotPower:3.6, shotAccuracy:3.2, size:1.1, dribbleStyle:'aggressive', activeDuration:2.2, activeCooldown:5.5, awakenDuration:10.0, rarity:'SR' },
    karasu: { name:'KARASU', passive:'Tactician', active:'Crow Defense', awakenName:'Absolute Crow', passiveDesc:'Lee el juego y ordena la presión del equipo.', activeDesc:'Se transforma en cuervo: acelera y roba el balón al contacto; ralentiza a los rivales cercanos.', awakenDesc:'Cuervo absoluto: mayor aceleración, robo y ralentización durante más tiempo.', color:'#b14aed', num:'03', speed:3.8, ballControl:1.4, passPower:2.4, passAccuracy:2.6, shotPower:2.0, shotAccuracy:2.2, size:1.0, dribbleStyle:'tactical', activeDuration:3.0, activeCooldown:7.0, awakenDuration:8.0, rarity:'SR' },
    niko: { name:'NIKO', passive:'Time Lag', active:'Time Stop', awakenName:'Eternal Lag', passiveDesc:'Defensor que anticipa los movimientos rivales.', activeDesc:'Congela brevemente a los rivales cercanos y los ralentiza.', awakenDesc:'Detiene el tiempo más tiempo y frena a todos los rivales del área.', color:'#66ccff', num:'06', speed:3.7, ballControl:1.4, passPower:1.8, passAccuracy:1.8, shotPower:1.6, shotAccuracy:1.6, size:1.0, dribbleStyle:'tactical', activeDuration:2.0, activeCooldown:10.0, awakenDuration:8.0, rarity:'SR' }
  };

  const RIVALS = {
    sae: { name:'SAE', passive:'Genius Passer', active:'Genius Flow', awakenName:'Divine Destruction', color:'#ff8c00', num:'06', speed:4.4, ballControl:1.8, passPower:3.4, passAccuracy:3.6, shotPower:2.8, shotAccuracy:3.0, size:1.05, dribbleStyle:'precise', activeDuration:3.0, activeCooldown:5.0, awakenDuration:10.0 },
    shidou: { name:'SHIDOU', passive:'Wild Striker', active:'Wild King Bicycle Kick', awakenName:'Wild King', color:'#ff2e63', num:'99', speed:4.5, ballControl:1.2, passPower:1.8, passAccuracy:1.8, shotPower:3.2, shotAccuracy:2.4, size:1.05, dribbleStyle:'wild', activeDuration:2.0, activeCooldown:3.5, awakenDuration:10.0 },
    aiku: { name:'AIKU', passive:'Iron Wall', active:'Iron Wall Intercept', awakenName:'Absolute Iron Wall', color:'#00ff88', num:'04', speed:3.7, ballControl:1.3, passPower:2.0, passAccuracy:2.0, shotPower:1.8, shotAccuracy:2.0, size:1.15, dribbleStyle:'defensive', activeDuration:2.0, activeCooldown:2.0, awakenDuration:8.0 },
    karasu: { name:'KARASU', passive:'Tactician', active:'Crow Defense', awakenName:'Absolute Crow', color:'#b14aed', num:'03', speed:3.8, ballControl:1.4, passPower:2.4, passAccuracy:2.6, shotPower:2.0, shotAccuracy:2.2, size:1.0, dribbleStyle:'tactical', activeDuration:3.0, activeCooldown:7.0, awakenDuration:8.0 },
    otoya: { name:'OTOYA', passive:'Ninja Step', active:'Shadow Step', awakenName:'Shadow Ninja', color:'#ff69b4', num:'09', speed:4.5, ballControl:1.5, passPower:2.0, passAccuracy:2.0, shotPower:2.2, shotAccuracy:2.2, size:0.95, dribbleStyle:'ninja', activeDuration:2.5, activeCooldown:8.0, awakenDuration:8.0 },
    reo: { name:'REO', passive:'Chameleon', active:'Copycat', awakenName:'Perfect Copy', color:'#b14aed', num:'07', speed:4.0, ballControl:1.5, passPower:2.4, passAccuracy:2.4, shotPower:2.6, shotAccuracy:2.4, size:1.0, dribbleStyle:'precise', activeDuration:2.0, activeCooldown:8.0, awakenDuration:8.0 },
    naruhaya: { name:'NARUHAYA', passive:'Phantom Stepper', active:'Off ball movements', awakenName:'Perfect Phantom', color:'#9ad1d4', num:'12', speed:4.1, ballControl:1.3, passPower:1.5, passAccuracy:1.5, shotPower:1.5, shotAccuracy:1.5, size:1.05, dribbleStyle:'defensive', activeDuration:1.5, activeCooldown:6.0, awakenDuration:8.0 },
    // The reversed first chapter puts these heroes on the rival team.
    isagi: { name:'ISAGI', passive:'Spatial Awareness', active:'Direct Shot', awakenName:'World\'s Best', color:'#4fc3f7', num:'11', speed:3.9, ballControl:1.3, passPower:1.8, passAccuracy:1.7, shotPower:1.3, shotAccuracy:1.5, size:1.0, dribbleStyle:'calculated', activeDuration:1.0, activeCooldown:11.0, awakenDuration:8.0 },
    nagi: { name:'NAGI', passive:'Perfect Trap', active:'Trap', awakenName:'Genius Trap', color:'#b14aed', num:'07', speed:3.6, ballControl:2.5, passPower:1.2, passAccuracy:1.2, shotPower:1.5, shotAccuracy:1.4, size:1.05, dribbleStyle:'sticky', activeDuration:1.5, activeCooldown:8.0, awakenDuration:8.0 },
    bachira: { name:'BACHIRA', passive:'Monster Dribble', active:'Scissors Dribble', awakenName:'Elastic Sombrero', color:'#ffd700', num:'08', speed:4.3, ballControl:1.7, passPower:1.2, passAccuracy:1.2, shotPower:1.2, shotAccuracy:1.2, size:1.0, dribbleStyle:'zigzag', activeDuration:2.5, activeCooldown:14.0, awakenDuration:8.0 },
    rin: { name:'RIN', passive:'Precision Striker', active:'Pulverize', awakenName:'Pulverize Curve', color:'#2dd4a8', num:'10', speed:4.0, ballControl:1.2, passPower:1.2, passAccuracy:1.2, shotPower:1.7, shotAccuracy:1.7, size:1.0, dribbleStyle:'aggressive', activeDuration:2.0, activeCooldown:9.0, awakenDuration:12.0 },
    kunigami: { name:'KUNIGAMI', passive:'Power Forward', active:'Power Dash', awakenName:'Hero Shot', color:'#ff8c00', num:'22', speed:3.8, ballControl:1.2, passPower:2.0, passAccuracy:2.0, shotPower:3.4, shotAccuracy:2.6, size:1.1, dribbleStyle:'aggressive', activeDuration:1.5, activeCooldown:3.5, awakenDuration:8.0 },
    barou: { name:'BAROU', passive:'Center Shot King', active:'Charging King', awakenName:'Tyrant King', color:'#ffd700', num:'04', speed:3.9, ballControl:1.4, passPower:1.6, passAccuracy:1.6, shotPower:3.6, shotAccuracy:3.2, size:1.1, dribbleStyle:'aggressive', activeDuration:2.2, activeCooldown:5.5, awakenDuration:10.0 },
    snuffy: { name:'SNUFFY', passive:'Master Tactician', active:'Tactical Command', awakenName:'Absolute Command', color:'#ff4444', num:'10', speed:3.6, ballControl:1.5, passPower:2.2, passAccuracy:2.2, shotPower:2.0, shotAccuracy:2.0, size:1.0, dribbleStyle:'tactical', activeDuration:3.0, activeCooldown:8.0, awakenDuration:8.0 },
    aryu: { name:'ARYU', passive:'Aerial Reach', active:'Graceful Tackle', awakenName:'Perfect Steal', color:'#ff66aa', num:'05', speed:3.9, ballControl:1.3, passPower:1.5, passAccuracy:1.5, shotPower:1.5, shotAccuracy:1.5, size:1.25, dribbleStyle:'defensive', activeDuration:1.5, activeCooldown:5.0, awakenDuration:8.0 },
    niko: { name:'NIKO', passive:'Time Lag', active:'Time Stop', awakenName:'Eternal Lag', color:'#66ccff', num:'06', speed:3.7, ballControl:1.4, passPower:1.8, passAccuracy:1.8, shotPower:1.6, shotAccuracy:1.6, size:1.0, dribbleStyle:'tactical', activeDuration:2.0, activeCooldown:10.0, awakenDuration:8.0 },
    donlorenzo: { name:'D.LORENZO', passive:'Absolute Wall', active:'Iron Fortress', awakenName:'Impenetrable Wall', color:'#ffaa00', num:'03', speed:3.5, ballControl:1.3, passPower:1.8, passAccuracy:1.8, shotPower:1.8, shotAccuracy:1.8, size:1.15, dribbleStyle:'defensive', activeDuration:2.5, activeCooldown:6.0, awakenDuration:8.0 },
    shiguma: { name:'SHIGUMA', passive:'Basic Play', active:'Sprint', awakenName:'Full Sprint', color:'#888888', num:'08', speed:3.6, ballControl:1.1, passPower:1.2, passAccuracy:1.2, shotPower:1.2, shotAccuracy:1.2, size:1.0, dribbleStyle:'basic', activeDuration:2.0, activeCooldown:12.0, awakenDuration:8.0 },
    // === PXG TEAM ===
    rinpxg: { name:'RIN PXG', passive:'Ruthless Striker', active:'Pulverize', awakenName:'MASS DESTRUCTION', color:'#2dd4a8', num:'10', speed:4.2, ballControl:1.3, passPower:1.2, passAccuracy:1.2, shotPower:1.8, shotAccuracy:1.8, size:1.0, dribbleStyle:'aggressive', activeDuration:2.0, activeCooldown:9.0, awakenDuration:10.0 },
    loki: { name:'LOKI', passive:'Wind God', active:'Phantom Sprint', awakenName:'Phantom God', color:'#00e5ff', num:'99', speed:5.5, ballControl:1.5, passPower:1.2, passAccuracy:1.2, shotPower:1.8, shotAccuracy:1.5, size:0.95, dribbleStyle:'speed', activeDuration:2.5, activeCooldown:8.0, awakenDuration:8.0 },
    charles: { name:'C.CHEVALIER', passive:'Genius Passer', active:'Laser Pass', awakenName:'Genius Laser', color:'#e0e060', num:'10', speed:3.8, ballControl:1.6, passPower:2.8, passAccuracy:3.0, shotPower:1.5, shotAccuracy:1.5, size:1.0, dribbleStyle:'tactical', activeDuration:1.0, activeCooldown:5.0, awakenDuration:8.0 },
    nanase: { name:'NANASE', passive:'Silent Assist', active:'Shield Pass', awakenName:'Perfect Shield Pass', color:'#88ccaa', num:'14', speed:4.0, ballControl:1.5, passPower:2.2, passAccuracy:2.4, shotPower:1.0, shotAccuracy:1.2, size:0.95, dribbleStyle:'tactical', activeDuration:0.8, activeCooldown:3.0, awakenDuration:8.0 },
    tokimitsu: { name:'TOKIMITSU', passive:'Power Forward', active:'Shield Charge', awakenName:'Hero Shield', normalActive:'Power Dash', normalAwakenName:'Hero Shot', color:'#44aa44', num:'17', speed:3.8, ballControl:1.2, passPower:2.0, passAccuracy:2.0, shotPower:3.4, shotAccuracy:2.6, size:1.1, dribbleStyle:'aggressive', activeDuration:1.5, activeCooldown:3.5, awakenDuration:8.0 },
    zantetsu: { name:'ZANTETSU', passive:'Ninja Step', active:'Shadow Step', awakenName:'Shadow Ninja', color:'#cccccc', num:'11', speed:4.5, ballControl:1.5, passPower:2.0, passAccuracy:2.0, shotPower:2.2, shotAccuracy:2.2, size:0.95, dribbleStyle:'ninja', activeDuration:2.5, activeCooldown:8.0, awakenDuration:8.0 },
    chigiri: { name:'CHIGIRI', passive:'Speed Demon', active:'Light Speed', awakenName:'Lightspeed God', color:'#e8365d', num:'22', speed:4.8, ballControl:1.4, passPower:1.2, passAccuracy:1.3, shotPower:1.3, shotAccuracy:1.3, size:0.95, dribbleStyle:'speed', activeDuration:2.5, activeCooldown:19.0, awakenDuration:8.0 },
    // === QUINTETO MUNDIAL (NEW GENERATION WORLD XI) ===
    adam: { name:'ADAM BLAKE', passive:'Titan Striker', active:'Power Break', awakenName:'World Breaker', color:'#ff7a00', num:'07', speed:4.4, ballControl:1.5, passPower:2.0, passAccuracy:2.0, shotPower:3.6, shotAccuracy:3.0, size:1.15, dribbleStyle:'aggressive', activeDuration:2.0, activeCooldown:6.0, awakenDuration:10.0 },
    luna: { name:'LEONARDO LUNA', passive:'Moonlit Precision', active:'Crescent Shot', awakenName:'Full Moon', color:'#ffd166', num:'10', speed:4.5, ballControl:1.9, passPower:2.8, passAccuracy:3.0, shotPower:2.8, shotAccuracy:3.0, size:1.0, dribbleStyle:'precise', activeDuration:2.0, activeCooldown:7.0, awakenDuration:10.0 },
    dada: { name:'DADA SILVA', passive:'Samba Rhythm', active:'Carnival Step', awakenName:'Rio Carnival', color:'#00e676', num:'11', speed:4.8, ballControl:2.0, passPower:2.2, passAccuracy:2.2, shotPower:3.0, shotAccuracy:2.8, size:1.0, dribbleStyle:'zigzag', activeDuration:2.5, activeCooldown:8.0, awakenDuration:10.0 },
    pablo: { name:'PABLO CAVASOZ', passive:'El Cerebro', active:'Tactical Thread', awakenName:'Total Control', color:'#7c9cff', num:'08', speed:4.3, ballControl:1.8, passPower:3.0, passAccuracy:3.2, shotPower:2.6, shotAccuracy:2.8, size:1.0, dribbleStyle:'tactical', activeDuration:2.0, activeCooldown:7.0, awakenDuration:10.0 },
    // === U20 JAPÓN (CAPÍTULO FINAL) ===
    neru: { name:'NERU', passive:'Acceleration Burst', active:'Blitz Step', awakenName:'Blitz Overdrive', color:'#00d4ff', num:'02', speed:4.6, ballControl:1.3, passPower:1.8, passAccuracy:1.8, shotPower:1.5, shotAccuracy:1.5, size:0.95, dribbleStyle:'speed', activeDuration:1.6, activeCooldown:6.0, awakenDuration:8.0 },
    darai: { name:'DARAI', passive:'Stealth Stride', active:'Shadow Glide', awakenName:'Phantom Stride', color:'#7f8cff', num:'03', speed:4.2, ballControl:1.5, passPower:2.0, passAccuracy:2.1, shotPower:1.4, shotAccuracy:1.5, size:0.9, dribbleStyle:'ninja', activeDuration:2.0, activeCooldown:7.0, awakenDuration:8.0 },
    niou: { name:'NIOU', passive:'Physical Wall', active:'Iron Push', awakenName:'Absolute Wall', color:'#ff7a59', num:'04', speed:3.6, ballControl:1.2, passPower:2.0, passAccuracy:2.0, shotPower:2.0, shotAccuracy:1.8, size:1.2, dribbleStyle:'defensive', activeDuration:2.0, activeCooldown:5.0, awakenDuration:8.0 },
    kitsunezato: { name:'KITSUNEZATO', passive:'Fox Agility', active:'Phantom Feint', awakenName:'Nine Tails', color:'#ffb347', num:'07', speed:4.5, ballControl:1.7, passPower:2.0, passAccuracy:2.0, shotPower:2.0, shotAccuracy:2.1, size:0.95, dribbleStyle:'precise', activeDuration:1.8, activeCooldown:7.0, awakenDuration:8.0 },
    sendou: { name:'SENDOU', passive:'Star Striker', active:'Star Shot', awakenName:'Super Star Shot', color:'#ffd166', num:'09', speed:4.2, ballControl:1.5, passPower:2.0, passAccuracy:2.2, shotPower:2.8, shotAccuracy:2.6, size:1.0, dribbleStyle:'calculated', activeDuration:1.5, activeCooldown:6.0, awakenDuration:8.0 },
    hayate: { name:'HAYATE', passive:'Field Vision', active:'Read Intercept', awakenName:'Total Read', color:'#88d8b0', num:'05', speed:3.9, ballControl:1.4, passPower:2.2, passAccuracy:2.4, shotPower:1.6, shotAccuracy:1.8, size:1.0, dribbleStyle:'tactical', activeDuration:2.0, activeCooldown:6.0, awakenDuration:8.0 }
  };

  const RIVAL_GK_NAMES = ['IBARAKI','DARAI','NIKA','HAO','WAKABAYASHI'];

  // Some rivals do not play the role of the slot they are placed in: Karasu
  // is a defensive midfielder even when the formation puts him next to the
  // centre backs.
  const RIVAL_ROLE_OVERRIDES = {
    karasu: 'MID'
  };
  const MATCHES = {
    japan: {
      id:'japan', name:'SELECCIÓN JAPÓN',
      blueLabel:'BLUE LOCK', redLabel:'SELECCIÓN JAPÓN',
      blueHeroes:['isagi','rin','nagi','bachira','chigiri','yukimiya','kurona','hiori'],
      redRivals:['aiku','karasu','otoya','sae','reo','kunigami','barou','shidou'],
      blueInfo:'Gagamaru (POR) · Kurona · Hiori · Bachira · Chigiri · Yukimiya · Nagi · Isagi/Rin (Tú)',
      redInfo:'Sae · Shidou · Reo · Kunigami · Barou · Aiku · Karasu · Otoya + Portero'
    },
    pxg: {
      id:'pxg', name:'PXG',
      blueLabel:'BASTARD MÜNCHEN', redLabel:'PXG',
      blueHeroes:['kaiser','isagi','ness','kunigami','kiyora','yukimiya','kurona','hiori'],
      redRivals:['karasu','tokimitsu','loki','nanase','charles','zantetsu','rinpxg','shidou'],
      blueInfo:'Gagamaru (POR) · Kurona · Hiori · Ness · Kiyora · Yukimiya · Kunigami · Kaiser/Isagi (Tú)',
      redInfo:'Shidou · Rin PXG · Zantetsu · Charles · Nanase · Loki · Tokimitsu · Karasu + Portero'
    },
    // === SEGUNDA SELECCIÓN (minis modo historia) ===
    second3v3: {
      id:'second3v3', name:'SEGUNDA SELECCIÓN · 3 VS 3',
      story: { order:1, requires:null },
      blueLabel:'RIN · TOKIMITSU · ARYU', redLabel:'ISAGI · NAGI · BACHIRA',
      blueHeroes:['rin','tokimitsu','aryu'],
      redRivals:['isagi','nagi','bachira'],
      blueInfo:'Rin · Tokimitsu · Aryu + Gagamaru (Tú controlas a Rin)',
      redInfo:'Isagi · Nagi · Bachira + Portero',
      forcedHero:'rin',
      duration:120,
      // Fixed formations for the small story teams (position fraction of the
      // own half for blue, mirrored for red). The goalkeepers are always
      // Gagamaru and a rival GK, so the story teams are (N field + GK).
      blueSlots:[
        {key:'rin', role:'FWD', x:0.76, y:0.50},
        {key:'tokimitsu', role:'MID', x:0.50, y:0.32},
        {key:'aryu', role:'MID', x:0.50, y:0.68}
      ],
      redSlots:[
        {key:'isagi', role:'FWD', x:0.76, y:0.50},
        {key:'nagi', role:'MID', x:0.50, y:0.32},
        {key:'bachira', role:'MID', x:0.50, y:0.68}
      ]
    },
    second2v2: {
      id:'second2v2', name:'SEGUNDA SELECCIÓN · 2 VS 2',
      story: { order:2, requires:'second3v3' },
      blueLabel:'ISAGI · NAGI', redLabel:'BAROU · NARUHAYA',
      blueHeroes:['isagi','nagi'],
      redRivals:['barou','naruhaya'],
      blueInfo:'Isagi · Nagi + Gagamaru',
      redInfo:'Barou · Naruhaya + Portero',
      forcedHero:'isagi',
      duration:120,
      blueSlots:[
        {key:'isagi', role:'FWD', x:0.72, y:0.50},
        {key:'nagi', role:'MID', x:0.40, y:0.50}
      ],
      redSlots:[
        {key:'barou', role:'FWD', x:0.72, y:0.50},
        {key:'naruhaya', role:'MID', x:0.40, y:0.50}
      ]
    },
    second3v3b: {
      id:'second3v3b', name:'SEGUNDA SELECCIÓN · 3 VS 3',
      story: { order:3, requires:'second2v2' },
      blueLabel:'ISAGI · NAGI · BAROU', redLabel:'REO · KUNIGAMI · CHIGIRI',
      blueHeroes:['isagi','nagi','barou'],
      redRivals:['reo','kunigami','chigiri'],
      blueInfo:'Isagi · Nagi · Barou + Gagamaru',
      redInfo:'Reo · Kunigami · Chigiri + Portero',
      forcedHero:'isagi',
      duration:120,
      blueSlots:[
        {key:'isagi', role:'FWD', x:0.76, y:0.50},
        {key:'nagi', role:'DEF', x:0.40, y:0.32},
        {key:'barou', role:'FWD', x:0.76, y:0.68}
      ],
      redSlots:[
        {key:'reo', role:'MID', x:0.50, y:0.32},
        {key:'kunigami', role:'DEF', x:0.40, y:0.68},
        {key:'chigiri', role:'DEF', x:0.40, y:0.32}
      ]
    },
    second4v4: {
      id:'second4v4', name:'SEGUNDA SELECCIÓN · 4 VS 4',
      story: { order:4, requires:'second3v3b' },
      blueLabel:'ISAGI · BAROU · NAGI · CHIGIRI', redLabel:'RIN · BACHIRA · ARYU · TOKIMITSU',
      blueHeroes:['isagi','barou','nagi','chigiri'],
      redRivals:['rin','bachira','aryu','tokimitsu'],
      blueInfo:'Isagi · Barou · Nagi · Chigiri + Gagamaru',
      redInfo:'Rin · Bachira · Aryu · Tokimitsu + Portero',
      forcedHero:'isagi',
      duration:180,
      blueSlots:[
        {key:'isagi', role:'FWD', x:0.76, y:0.50},
        {key:'barou', role:'FWD', x:0.76, y:0.68},
        {key:'nagi', role:'DEF', x:0.40, y:0.32},
        {key:'chigiri', role:'DEF', x:0.40, y:0.68}
      ],
      redSlots:[
        {key:'rin', role:'FWD', x:0.76, y:0.50},
        {key:'bachira', role:'DEF', x:0.40, y:0.32},
        {key:'aryu', role:'MID', x:0.50, y:0.68},
        {key:'tokimitsu', role:'MID', x:0.50, y:0.32}
      ]
    },
    second5v5: {
      id:'second5v5', name:'SEGUNDA SELECCIÓN · 5 VS 5',
      story: { order:5, requires:'second4v4' },
      // Special chapter: scoring just one goal before the World Quintet scores
      // five wins the chapter (you are destined to lose the match itself).
      objective: { goals:1, rivalLimit:5 },
      blueLabel:'RIN · BACHIRA · ISAGI · ARYU · TOKIMITSU', redLabel:'QUINTETO MUNDIAL',
      blueHeroes:['rin','bachira','isagi','aryu','tokimitsu'],
      redRivals:['loki','adam','luna','dada','pablo'],
      blueInfo:'Rin · Bachira · Isagi · Aryu · Tokimitsu + Gagamaru (Tú controlas a Rin)',
      redInfo:'Loki · Adam Blake · Leonardo Luna · Dada Silva · Pablo Cavasoz + Portero',
      forcedHero:'rin',
      duration:120,
      blueSlots:[
        {key:'rin', role:'FWD', x:0.76, y:0.50},
        {key:'bachira', role:'MID', x:0.52, y:0.28},
        {key:'isagi', role:'MID', x:0.52, y:0.72},
        {key:'aryu', role:'DEF', x:0.32, y:0.32},
        {key:'tokimitsu', role:'DEF', x:0.32, y:0.68}
      ],
      redSlots:[
        {key:'loki', role:'FWD', x:0.76, y:0.50},
        {key:'adam', role:'FWD', x:0.66, y:0.28},
        {key:'luna', role:'MID', x:0.50, y:0.50},
        {key:'dada', role:'MID', x:0.50, y:0.72},
        {key:'pablo', role:'DEF', x:0.30, y:0.50}
      ]
    },
    second6: {
      id:'second6', name:'BLUE LOCK VS U20',
      story: { order:6, requires:'second5v5' },
      // Final chapter for now: 8 of the 10 called-up players are chosen before
      // kick off and can be changed again at half time. U20 swaps Haru Hayate
      // for Shidou for the second half.
      blueLabel:'BLUE LOCK', redLabel:'U20 JAPÓN',
      lineupSelect: { size:8, hero:true },
      blueSquad:['isagi','rin','nagi','chigiri','barou','yukimiya','bachira','hiori','karasu','niko'],
      blueHeroes:['isagi','rin','nagi','chigiri','barou','yukimiya','bachira','hiori'],
      defaultHero:'isagi',
      redRivals:['aiku','sae','neru','darai','niou','hayate','kitsunezato','sendou'],
      redRivalsSecondHalf:['aiku','sae','neru','darai','niou','shidou','kitsunezato','sendou'],
      blueInfo:'Elige 8 de los 10 convocados y tu héroe. En el descanso podrás hacer cambios.',
      redInfo:'Aiku · Sae · Neru · Darai · Niou · Hayate · Kitsunezato · Sendou + Portero · 2ª parte: Shidou por Hayate',
      duration:300,
      // Every called-up player owns a unique slot. The lineup keeps its chosen
      // keys, but the formation always filters this pool in pool order so any
      // combination of 8 players gets eight distinct positions.
      blueSlotPool:[
        {key:'isagi', role:'FWD', x:0.78, y:0.30},
        {key:'rin', role:'FWD', x:0.84, y:0.50},
        {key:'barou', role:'FWD', x:0.78, y:0.70},
        {key:'hiori', role:'MID', x:0.58, y:0.30},
        {key:'karasu', role:'MID', x:0.58, y:0.70},
        {key:'nagi', role:'DEF', x:0.38, y:0.15},
        {key:'chigiri', role:'DEF', x:0.42, y:0.32},
        {key:'yukimiya', role:'DEF', x:0.36, y:0.50},
        {key:'bachira', role:'DEF', x:0.42, y:0.68},
        {key:'niko', role:'DEF', x:0.38, y:0.85}
      ],
      redSlots:[
        {key:'aiku', role:'DEF', x:0.30, y:0.50},
        {key:'sae', role:'MID', x:0.56, y:0.50},
        {key:'neru', role:'DEF', x:0.40, y:0.18},
        {key:'darai', role:'DEF', x:0.40, y:0.82},
        {key:'niou', role:'DEF', x:0.28, y:0.28},
        {key:'hayate', role:'DEF', x:0.28, y:0.72},
        {key:'kitsunezato', role:'FWD', x:0.76, y:0.30},
        {key:'sendou', role:'FWD', x:0.76, y:0.70}
      ],
      redSlotsSecondHalf:[
        {key:'aiku', role:'DEF', x:0.30, y:0.50},
        {key:'sae', role:'MID', x:0.56, y:0.50},
        {key:'neru', role:'DEF', x:0.40, y:0.18},
        {key:'darai', role:'DEF', x:0.40, y:0.82},
        {key:'niou', role:'DEF', x:0.28, y:0.28},
        {key:'shidou', role:'FWD', x:0.68, y:0.72},
        {key:'kitsunezato', role:'FWD', x:0.76, y:0.30},
        {key:'sendou', role:'FWD', x:0.76, y:0.70}
      ]
    }
  };
  // Story rivals always play at the "legendary" level, whatever difficulty the
  // player picked in the menu (only the story chapters use this policy).
  const STORY_DIFFICULTY = 'legendary';
  // Naruhaya gets only a small speed edge while he is not carrying the ball.
  const NARUHAYA_OFFBALL_SPEED = 1.12;
  // Story mode: ordered chapters that unlock one after the previous is won.
  const STORY = {
    id:'secondSelection',
    name:'SEGUNDA SELECCIÓN',
    tagline:'Solo el delantero que sobreviva seguirá en Blue Lock.',
    chapters: [
      {
        matchId:'second3v3',
        order:1,
        size:'3 VS 3',
        requires:null,
        brief:'Rin, Tokimitsu y Aryu (tú controlas a Rin) se enfrentan a Isagi, Nagi y Bachira en el primer duelo de la Segunda Selección.'
      },
      {
        matchId:'second2v2',
        order:2,
        size:'2 VS 2',
        requires:'second3v3',
        brief:'Con Isagi y Nagi, el segundo duelo enfrenta a Barou y Naruhaya. Naruhaya pasa a Barou y desaparece.'
      },
      {
        matchId:'second3v3b',
        order:3,
        size:'3 VS 3',
        requires:'second2v2',
        brief:'Con Isagi, Nagi y Barou, el tercer duelo enfrenta a Reo, Kunigami y Chigiri.'
      },
      {
        matchId:'second4v4',
        order:4,
        size:'4 VS 4',
        requires:'second3v3b',
        brief:'El cuarto duelo reúne a Isagi, Barou, Nagi y Chigiri contra Rin, Bachira, Aryu y Tokimitsu.'
      },
      {
        matchId:'second5v5',
        order:5,
        size:'5 VS 5',
        requires:'second4v4',
        brief:'Capítulo especial: Rin, Bachira, Isagi, Aryu y Tokimitsu se enfrentan al Quinteto Mundial. Anota al menos 1 gol antes de que te anoten 5; estás destinado a perder el partido, pero ese gol basta para superar el capítulo.'
      },
      {
        matchId:'second6',
        order:6,
        size:'8 VS 8',
        requires:'second5v5',
        brief:'Capítulo final: elige 8 de los 10 convocados de Blue Lock y tu héroe contra la selección U20 Japón. En el descanso podrás cambiar la alineación; U20 sustituye a Haru Hayate por Shidou.'
      }
    ]
  };
  const MATCH_ORDER = ['japan','pxg'];

  // === TAMAÑOS AJUSTADOS (LIGERAMENTE MÁS GRANDES QUE EL ORIGINAL) ===
  const FIELD = { x:0, y:0, w:4200, h:800 };
  const GOAL_W = 280, GOAL_DEPTH = 40, PLAYER_R = 18, BALL_R = 14, MATCH_TIME = 180;
  // Pitch markings. Every size is derived from the goal width so the goal area
  // always contains the goal and the whole pitch stays proportional to the
  // 4200x800 field:
  //   AREA       penalty area -> 560 deep x 600 wide
  //   SMALL_AREA goal area (area chica) -> 200 deep x 420 wide
  const AREA = { w:GOAL_W * 2.0, h:GOAL_W * 2.14 };
  const SMALL_AREA = { w:GOAL_W * 0.71, h:GOAL_W * 1.5 };
  const PENALTY_SPOT = GOAL_W * 1.29;    // 360 from the goal line
  const PENALTY_ARC_R = GOAL_W * 1.07;   // 300, the "D" in front of the penalty area
  const CENTER_CIRCLE_R = GOAL_W * 0.57; // 160
  const CORNER_ARC_R = GOAL_W * 0.21;    // 60
  const AWAKEN_CHARGE_EXTRA_TIME = 1.0; // A full awaken charge takes 1 extra second
  const SHOT_CHARGE_TIME = 0.6; // Seconds to fully charge a normal shot
  const SAE_OFF_BALANCE_RANGE = 270; // Max distance for Sae to target the ball carrier with Off Balance
  const SHOT_MIN_POWER = 0.35; // A tap still fires at 35% of the normal shot power
  const PASS_COOLDOWN = 1.0; // Seconds between two passes from the same player
  const TACKLE_COOLDOWN = 2.7; // Seconds before the same player can tackle again
  const POSSESSION_GRACE = 0.6; // Protection after receiving or trapping the ball
  const TURNOVER_GRACE = 1.0; // Longer protection after winning the ball from a rival
  const NAGI_GRACE_BONUS = 0.3; // Perfect control adds extra protection to Nagi

  // Difficulty multipliers: rivalSpeed, rivalAbility, rivalGKSave, blueGKSave
  // `tactical` scales how sharp the rival team plays (support runs, pressing
  // and loose ball tracking) without touching the raw speed values.
  //
  // rivalSpeed stays at 1.00 everywhere on purpose: the rival NPCs move at the
  // same base speed as the allied NPCs. Difficulty is expressed through the
  // tactical sharpness, ability and goalkeeping values instead, so a rival is
  // never slower just for being a rival.
  const DIFFICULTY = {
    easy:      { rivalSpeed:1.00, rivalAbility:0.55, rivalGKSave:-0.15, blueGKSave:0.20, tactical:0.85, label:'Rivales menos precisos y porteros débiles. Ideal para practicar.', name:'Fácil' },
    normal:    { rivalSpeed:1.00, rivalAbility:1.00, rivalGKSave:0.00,  blueGKSave:0.00, tactical:1.00, label:'Duelo parejo para un desafío justo.', name:'Normal' },
    hard:      { rivalSpeed:1.00, rivalAbility:1.40, rivalGKSave:0.12,  blueGKSave:-0.10, tactical:1.10, label:'Rivales más precisos y agresivos. Portero rival experto.', name:'Difícil' },
    legendary: { rivalSpeed:1.00, rivalAbility:1.80, rivalGKSave:0.22,  blueGKSave:-0.18, tactical:1.20, label:'Modo pesadilla. Rivales letales y habilidosos.', name:'Leyenda' }
  };

  // === FORMATION CONSTANTS ===

  const BLUE_ROLES = {
    isagi:'FWD', rin:'FWD', kaiser:'FWD', barou:'FWD',
    kurona:'MID', hiori:'MID', tokimitsu:'MID', aryu:'MID',
    karasu:'MID', niko:'DEF',
    nagi:'DEF', bachira:'DEF', chigiri:'DEF', yukimiya:'DEF',
    ness:'DEF', kunigami:'DEF', kiyora:'DEF'
  };

  const FORMATION_STORAGE_PREFIX = 'bluelockFormation:';

  const FORMATION_DEFAULT_SLOTS = {
    GK:  [{ x:0.0286, y:0.500 }],
    DEF: [{ x:0.3810, y:0.150 }, { x:0.3810, y:0.383 }, { x:0.3810, y:0.617 }, { x:0.3810, y:0.850 }],
    MID: [{ x:0.6670, y:0.300 }, { x:0.6670, y:0.700 }],
    FWD: [{ x:0.8810, y:0.325 }, { x:0.8810, y:0.675 }]
  };

  // === POWER-UP TYPES ===
  const POWERUP_TYPES = {
    speed:   { color:'#00ced1', icon:'⚡', name:'VELOCIDAD', duration:5.0 },
    shield:  { color:'#ffd700', icon:'🛡', name:'ESCUDO', duration:4.0 },
    cooldown:{ color:'#ff00ff', icon:'✦', name:'COOLDOWN RESET', duration:0 },
    heal:    { color:'#00ff88', icon:'♥', name:'DESPERTAR +30', duration:0 }
  };

  // === VISUAL EFFECT LIMITS ===

  const MAX_PARTICLES = 200;

  return {
    HEROES,
    RIVALS,
    RIVAL_GK_NAMES,
    RIVAL_ROLE_OVERRIDES,
    MATCHES,
    MATCH_ORDER,
    STORY,
    STORY_DIFFICULTY,
    NARUHAYA_OFFBALL_SPEED,
    FIELD,
    AREA,
    SMALL_AREA,
    PENALTY_SPOT,
    PENALTY_ARC_R,
    CENTER_CIRCLE_R,
    CORNER_ARC_R,
    GOAL_W,
    GOAL_DEPTH,
    PLAYER_R,
    BALL_R,
    MATCH_TIME,
    AWAKEN_CHARGE_EXTRA_TIME,
    SHOT_CHARGE_TIME,
    SAE_OFF_BALANCE_RANGE,
    SHOT_MIN_POWER,
    PASS_COOLDOWN,
    TACKLE_COOLDOWN,
    POSSESSION_GRACE,
    TURNOVER_GRACE,
    NAGI_GRACE_BONUS,
    DIFFICULTY,
    BLUE_ROLES,
    FORMATION_STORAGE_PREFIX,
    FORMATION_DEFAULT_SLOTS,
    POWERUP_TYPES,
    MAX_PARTICLES
  };
});
