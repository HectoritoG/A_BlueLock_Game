# Game core

This folder will hold the game code that is independent from the DOM and can eventually run in a Node server for online rooms.

## Current phase

`public/bluelock.html` is now a thin HTML shell loading `public/game/styles/bluelock.css`, the UMD game modules, and `public/game/main.js` through the classic global bridge (keeping both GitHub Pages static hosting and `file://` workflows working without a bundler).

Each module uses a UMD wrapper so it can be:

- loaded by the browser as a classic script (`window.BLConstants`, `window.BLMath`, `window.BLRng`, `window.BLMatchState`, `window.BLFixedStepLoop`, `window.BLAbilities`, `window.BLEntities`, `window.BLEntityRenderer`, `window.BLFieldRenderer`, `window.BLVfx`, `window.BLSprites`, `window.BLAI`, `window.BLAIController`, `window.BLReplay`, `window.BLFormation`, `window.BLFormationEditor`, `window.BLStoryUI`, `window.BLAudio`, `window.BLSession`, `window.BLHud`, `window.BLInput`, `window.BLNetProtocol`, `window.BLNetTransport`, `window.BLRoom`, `window.BLNetSnapshot`, `window.BLNetInterpolation`, `window.BLLobby`);
- required from Node for unit tests and a future multiplayer server.

## Layers

- `styles/bluelock.css` holds all UI and HUD stylesheets extracted from `bluelock.html`.
- `assets/sprites.js` declaratively loads character portraits (`CHAR_IMAGES`) and pre-renders SVG ability sprites (`VFX_SPRITES`).
- `abilities/registry.js` contains the modular ability dispatch table used by `Player.useAbility()`, keeping per-character ability handlers isolated from `entities.js`.
- `core/constants.js` derives shared hero/rival stats from a canonical `SHARED_CHARACTERS` table with explicit team overrides.
- `core/match-state.js` creates one independent state per match. This is the state a future room will own.
- `entities.js` contains the `Ball` and `Player` simulation classes (including centralized `resetForKickoff()`). Rendering is no longer part of the classes. Audio is injected as `runtime.audio`, and randomness goes through `runtime.rng`.
- `render/entities.js`, `render/field.js`, and `render/vfx.js` contain the canvas renderers for entities, pitch/goals/minimap (with cached minimap context), and particles/ability VFX.
- `ai.js` contains pure tactical helpers for support runs, defensive shape, loose balls and goalkeepers. `systems/ai-controller.js` wires those helpers to per-player AI decisions with injectable `rng`.
- `systems/replay.js` owns goal replay recording and interpolated slow-motion playback.
- `systems/formation.js` owns pure formation calculation and storage, paired with `ui/formation-editor.js` for the interactive editor modal.
- `ui/story.js` owns story progress persistence, chapter rendering, the chapter 6 lineup modal, and half-time substitutions.
- `main.js` owns the browser bootstrap, fixed-step 60 Hz loop, local/network match wiring, and HUD/input integration.
- `audio/sfx.js` wraps the procedural Web Audio sound manager behind `createSfx()`. It disables itself safely when no `AudioContext` exists.
- `session/local-session.js` owns one `MatchState` and its start/end/pause lifecycle. A future room can create one session per match without sharing arrays or nested state.
- `ui/hud.js` owns the DOM HUD updates through `createHud(runtime)`.
- `input/input.js` owns keyboard and touch bindings through `createInput(runtime)`. Game actions are injected, so the module does not depend on audio or the HUD. In guest mode it forwards compact movement/action input instead of mutating local state.
- `net/protocol.js` defines the versioned wire messages shared by host and guest.
- `net/transport.js` wraps the transports used by the lobby: `peer` (PeerJS/WebRTC direct), `relay` (MQTT over TLS WebSocket through a public broker), `auto` (direct first, relay as fallback) and `broadcast` (two tabs in the same browser). All of them implement the same ready-handshake and message queue. The PeerJS transport splits payloads larger than its 16 KB JSON limit into chunks and reassembles them on the other side, so match snapshots do not fail with `message-too-big`.
- `net/mqtt.js` is a minimal MQTT 3.1.1 client over WebSocket. It only needs one outbound TLS connection per player, so the relay works behind symmetric NATs and strict firewalls where a direct WebRTC data channel cannot be established.
- `net/room.js` implements the room lifecycle: hello/welcome, ready, start, input, snapshot, pause, end and leave.
- `net/snapshot.js` serializes the authoritative match into stable player/ball fields and applies it on the guest. Entity references are resolved by stable IDs, never by object identity. Snapshots also use a compact wire format: values are packed into arrays with per-player field masks and rounded to two decimals, which keeps a full 18-player snapshot small enough to avoid chunking on typical connections.
- `net/interpolation.js` buffers guest snapshots and renders between them. Host snapshots carry a `hostTime` and `seq`; the guest estimates the clock offset from the fastest packets, waits a short render delay, and interpolates player/ball positions, facing angles and the timer. The delay grows when arrival jitter is high (up to a cap) so the guest stays smooth instead of stalling. Positions use Hermite interpolation with the sampled velocities, so curved runs follow the real path instead of jumping between straight segments. Large jumps snap instead of sliding across the field.
- `ui/lobby.js` owns the private-room modal, host/join tabs, hero selects and ready/start flow. It is the only networking module that touches the DOM.

## Private 1v1 rooms

The browser game stays a classic script until `public/game/main.js` replaces the inline bootstrap.

- The host owns the authoritative `MatchState` and simulation. It sends compact snapshots at 15 Hz.
- The guest controls one red rival hero and sends compact movement/action input at 30 Hz.
- The guest never simulates the match; it buffers host snapshots and renders ~90 ms behind them (plus an adaptive jitter allowance), interpolating between snapshots so movement runs at display refresh instead of stepping at 15 Hz.
- Goal replays stay host-authoritative: the host keeps sending replay snapshots while it plays the recorded frames, and the guest renders the same replay with the replay camera, the replay banner and the goal message.
- If the guest leaves, the host keeps playing and the guest hero falls back to AI control.
- If the host leaves, the guest pauses and can return to the menu.
- PeerJS uses its public signaling broker, then a WebRTC data channel, so two players can be in different cities as long as both have internet. Most home networks connect directly; very restrictive NAT/firewall setups may need a TURN relay, which the public PeerJS broker does not provide. The `BroadcastChannel` mode is only for two tabs in the same browser.
- Because of that, the lobby offers three connection modes: `Auto` (direct WebRTC first, falling back to the relay after 12 s), `Solo P2P` and `Solo relé`. The relay forwards the same protocol messages through a public MQTT broker over TLS, so it only needs one outbound HTTPS connection per player and works with carrier-grade NAT or strict firewalls. Both peers must pick the same mode when the direct path is blocked.
- The room code is also the MQTT topic (`bluelock/v1/<code>/host` and `.../guest`), so the six character code is what keeps a stranger out of the room.
- GitHub Pages can host this because it only serves static files; the signaling broker and the optional relay are external and gameplay traffic is peer-to-peer when possible.
- Keep the host tab visible. The game includes a watchdog that keeps the simulation alive when the browser throttles `requestAnimationFrame`, but a visible tab has the best frame rate.

## Performance

The host is the authoritative simulation, so it is the page that has to do the most work per frame. The frame budget is protected with a few cheap tricks:

- The simulation always runs in fixed 60 Hz steps for every player, and the render is capped near 60 fps. The ball and player damping is converted to time based decay, so the pace is identical on a 60, 120, 144 or 240 Hz monitor. This keeps multiplayer fair and stops high refresh displays from changing the match speed.
- AI movement uses a lower acceleration than the human player (`AI_MOVE_ACCEL` vs `HUMAN_MOVE_ACCEL`), and the tactical factors are tuned so the NPCs stay controlled instead of frantic. Rival and allied NPCs share the same base speed and `rivalSpeed` is `1.00` on every difficulty, so neither team gets a raw speed edge; difficulty comes from tactical sharpness, ability and goalkeeping values.
- Ball friction depends on the ball state (ground pass, ground shot, loose ball) and is soft enough for passes to reach the receiver, shots to keep their range and goalkeepers to clear past midfield. The prediction in `ai.js` mirrors the same values so the AI commits to the real path.
- Shots are tuned for pace: normal shots use a higher base speed (`13 * shotPower`, capped at 22), a tap still fires at 35% power (`SHOT_MIN_POWER`) and ability shots step up from there. Power forwards such as Kunigami, Barou and Shidou keep the hardest shots, with Kaiser's Impact trimmed to 26 (23 awakened).
- Normal passes share a one second cooldown per player (`PASS_COOLDOWN`), which stops pass spam. Ability passes that must chain (hotline returns, special passes) opt out of the cooldown so the hero kits keep working.
- Tackles share a shorter `TACKLE_COOLDOWN` (2.7 s) so pressing is responsive without becoming a tackle fest.
- Goal replays record the last 2.5 s at 60 Hz and interpolate between frames on playback, so the move runs smoothly at the display rate. The goal frame itself is captured before the replay starts, the camera snaps to the replay framing and the ball gets a continuous motion trail.
- Taking the ball grants a short protection window before rivals can steal it back: `POSSESSION_GRACE` (0.6 s) after a reception or loose ball and `TURNOVER_GRACE` (1.0 s) after winning it from the opponent, with an extra `NAGI_GRACE_BONUS` for Nagi. The AI also skips tackle attempts while the carrier is protected, so it visibly waits instead of bouncing the ball back instantly.
- The tactical context (team shape, ball path prediction, roles) is rebuilt at 30 Hz. The per-player AI keeps running every frame so the chance based decisions (shots, abilities) stay exactly the same.
- The player sprites are cropped to a circle once into an offscreen canvas, so the renderer does not build a clip path for every player on every frame.
- Only the grass stripes inside the camera view are painted; every stripe covers the whole field height, so painting all of them fills the screen many times per frame.
- The HUD only writes to the DOM when a value actually changes.
- When the measured frame time stays above 24 ms the game drops to a low power mode (flat pitch, no player shadows) until the machine recovers.

## Rules

- `core/` and `ai.js` must not use `window`, `document`, `canvas`, `Image`, `Audio` or `localStorage`.
- New gameplay randomness must go through an injected `rng` function. Local play currently defaults to `Math.random` until seeded sessions are wired.
- `visualRng` is only for cosmetic effects.
- Constants and math helpers must stay pure and serializable.
- `entities.js` must stay free of canvas and DOM access. `render/` is the only layer that draws.
- Browser-only code belongs in `audio/`, `input/`, `ui/` or `net/`; match lifecycle code belongs in `session/`.
- Network code sends inputs or snapshots, never DOM objects or canvas contexts.
- Snapshot/input payloads must stay small and versioned. Add new fields to `PLAYER_SYNC_FIELDS`/`BALL_SYNC_FIELDS` instead of sending whole objects.

## Story mode (Segunda Selección)

The "Modo historia" button opens a story screen with the ordered chapters:

- Chapter 1 — `second3v3`: Rin, Tokimitsu and Aryu (playable, Rin is the starting hero) vs Isagi, Nagi and Bachira (3 vs 3).
- Chapter 2 — `second2v2`: Isagi and Nagi vs Barou and Naruhaya (2 vs 2).
- Chapter 3 — `second3v3b`: Isagi, Nagi and Barou vs Reo, Kunigami and Chigiri (3 vs 3).
- Chapter 4 — `second4v4`: Isagi, Barou, Nagi and Chigiri vs Rin, Bachira, Aryu and Tokimitsu (4 vs 4).
- Chapter 5 — `second5v5`: Rin, Bachira, Isagi, Aryu and Tokimitsu (playable, Rin is the starting hero) vs the World Quintet: Loki, Adam Blake, Leonardo Luna, Dada Silva and Pablo Cavasoz (5 vs 5). Special chapter: the goal is to score at least 1 goal before the rivals score 5.

Rules:

- Chapter 1 is always available; every later chapter unlocks only after the previous one is won (blue score higher, except chapters with an `objective`).
- Each chapter uses a fixed team roster and formation (`blueSlots`/`redSlots` in `MATCHES`). The goalkeepers stay Gagamaru and a rival GK, so each story team is (N field players + GK).
- The starting hero is fixed per chapter (`forcedHero`): Rin in chapters 1 and 5, Isagi in the rest.
- Special objective chapters (`match.objective: { goals, rivalLimit }`, used by chapter 5): the chapter is won when blue scores at least `goals` before time runs out, even if the rival wins the match itself. If the rivals reach `rivalLimit` goals while blue still has 0, the match ends immediately as a defeat; running out of time with 0 blue goals is also a defeat. The HUD shows the objective progress during the match.
- Each chapter has its own duration (`match.duration`, 120 s for all).
- Progress is stored in `localStorage` under `bluelockStoryProgress`; the end screen says `CONTINUAR` and reopens the story screen after a won chapter.
- Story rivals always use the `legendary` profile (`STORY_DIFFICULTY`), no matter which difficulty is picked in the menu. Normal matches keep the menu choice.
- Rival kits featured in the story (they work for both teams): Aryu is tall with a long aerial reach, claims nearby loose balls/shots and follows with a short dash; Tokimitsu's Shield Charge pushes and stuns nearby rivals while giving him a tackle-blocking shield; Naruhaya gets a modest speed boost without the ball (`NARUHAYA_OFFBALL_SPEED`, 1.12), and his **Off ball movements** ability lays the ball off to Barou and then turns him invisible so he can strip the carrier on contact. His character images live in `public/characters/naruhaya.jpg` and `naruhaya_awaken.jpg`.
