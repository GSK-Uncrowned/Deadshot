import { useEffect, useRef, useState } from 'react';
import { BreachlineEngine, type MatchHudState } from './game/engine.ts';
import { GameSocket } from './game/net.ts';
import { loadPrefs, savePrefs, type PlayerPrefs } from './game/storage.ts';
import type { MapId } from './shared/maps.ts';
import type {
  GameMode,
  KillFeedEntry,
  RoomSnapshot,
  RoomSummary,
  Team,
} from './shared/protocol.ts';
import type { PrimaryWeaponId, WeaponId } from './shared/weapons.ts';
import { ArmoryPanel } from './components/ArmoryPanel.tsx';
import { HudOverlay } from './components/HudOverlay.tsx';
import { LobbyPanel } from './components/LobbyPanel.tsx';
import { MobileControls } from './components/MobileControls.tsx';
import { detectTouchDevice } from './game/storage.ts';

type ViewMode = 'title' | 'armory' | 'lobby' | 'controls' | 'match';

const INITIAL_HUD: MatchHudState = {
  pointerLocked: false,
  touchMode: detectTouchDevice(),
  gyroEnabled: false,
  paused: false,
  soloMode: false,
  soloHits: 0,
  soloHeadshots: 0,
  soloTargetsDown: 0,
  soloTotalTargets: 0,
  alive: true,
  health: 100,
  ammo: 30,
  magCap: 30,
  reserveMags: 4,
  reloading: false,
  fireMode: 'auto',
  weaponId: 'mk18',
  activeSlot: 'primary',
  stance: 'tactical',
  ads: false,
  canted: false,
  crouching: false,
  leanDir: 0,
  flashlightOn: false,
  laserOn: false,
  nvgOn: false,
  wallTucked: false,
  checkMagActive: false,
  hitMarker: null,
  damageFlash: 0,
};

function makeSoloRoomSnapshot(mapId: MapId): RoomSnapshot {
  return {
    code: 'SOLO',
    hostId: 'solo',
    mapId,
    mode: 'tdm',
    phase: 'live',
    roundNumber: 1,
    roundTimeSec: 0,
    alphaScore: 0,
    bravoScore: 0,
    winScore: 0,
    winnerTeam: null,
    botCount: 0,
    players: [],
  };
}

function readRoomCodeFromHash(): string {
  const m = window.location.hash.match(/room=([A-Z0-9]{4,8})/i);
  return m ? m[1].toUpperCase() : '';
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BreachlineEngine | null>(null);
  const sockRef = useRef<GameSocket | null>(null);
  const viewRef = useRef<ViewMode>('title');

  const [prefs, setPrefs] = useState<PlayerPrefs>(() => loadPrefs());
  const [view, setView] = useState<ViewMode>('title');
  const [inspectId, setInspectId] = useState<WeaponId>(() => loadPrefs().primaryWeapon);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [netStatus, setNetStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [hud, setHud] = useState<MatchHudState>(INITIAL_HUD);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [initialHashCode] = useState(() => readRoomCodeFromHash());

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // Mount Three.js engine and WebSocket client once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialPrefs = loadPrefs();
    const sock = new GameSocket();
    sockRef.current = sock;

    const engine = new BreachlineEngine(container, initialPrefs, {
      onHudUpdate: (s) => setHud(s),
      onPointerLockChange: (locked) => {
        setHud((prev) => ({ ...prev, pointerLocked: locked }));
      },
      onInputEmit: (payload) => sock.send({ type: 'player:input', ...payload }),
      onFireEmit: (payload) => sock.send({ type: 'weapon:fire', ...payload }),
      onReloadEmit: () => sock.send({ type: 'weapon:reload' }),
      onContextLost: () => setContextLost(true),
    });
    engineRef.current = engine;

    const unsubStatus = sock.onStatus((s) => {
      setNetStatus(s);
      if (s === 'connected') {
        sock.send({ type: 'lobby:list' });
      }
    });

    const unsubMsg = sock.onMessage((msg) => {
      if (msg.type === 'connected') {
        setRooms(msg.rooms);
      } else if (msg.type === 'lobby:rooms') {
        setRooms(msg.rooms);
      } else if (msg.type === 'room:error') {
        setLobbyError(msg.message);
      } else if (msg.type === 'room:joined') {
        setLobbyError(null);
        setRoom(msg.room);
        setYouId(msg.youId);
        setKillFeed([]);
        window.location.hash = `room=${msg.room.code}`;
        setView('match');
        engine.enterMatch(msg.room, msg.youId);
        engine.requestPointerLock();
      } else if (msg.type === 'world:snapshot') {
        setRoom(msg.room);
        engine.handleServerMessage(msg);
      } else if (msg.type === 'player:killed') {
        setKillFeed((prev) => [...prev.slice(-4), msg.entry]);
        engine.handleServerMessage(msg);
      } else if (msg.type === 'room:notice') {
        setNotice(msg.message);
        window.setTimeout(() => setNotice((curr) => (curr === msg.message ? null : curr)), 3200);
      } else {
        engine.handleServerMessage(msg);
      }
    });

    sock.connect();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && viewRef.current === 'match') {
        e.preventDefault();
        setScoreboardOpen(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        setScoreboardOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      unsubStatus();
      unsubMsg();
      sock.disconnect();
      engine.dispose();
      engineRef.current = null;
      sockRef.current = null;
    };
  }, []);

  // Auto-open lobby when user arrives with a shared #room=CODE URL
  useEffect(() => {
    if (initialHashCode && view === 'title') {
      setView('lobby');
    }
  }, [initialHashCode, view]);

  const updatePrefs = (patch: Partial<PlayerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      engineRef.current?.setPrefs(next);
      return next;
    });
  };

  const handleToggleGyro = async () => {
    if (prefs.gyroEnabled) {
      updatePrefs({ gyroEnabled: false });
      return;
    }
    const granted = (await engineRef.current?.requestGyroPermission()) ?? false;
    if (granted) {
      updatePrefs({ gyroEnabled: true });
    } else {
      setNotice('Motion permission denied or unavailable on this device');
      window.setTimeout(() => setNotice((curr) => (curr?.startsWith('Motion permission') ? null : curr)), 3200);
    }
  };

  const handleSelectPrimary = (id: PrimaryWeaponId) => {
    updatePrefs({ primaryWeapon: id });
    sockRef.current?.send({ type: 'player:loadout', primaryWeapon: id });
  };

  const handleInspectWeapon = (id: WeaponId) => {
    setInspectId(id);
    engineRef.current?.setArmoryWeapon(id);
  };

  const handleCreateRoom = (mapId: MapId, mode: GameMode, team: Team, botCount: number) => {
    setLobbyError(null);
    sockRef.current?.send({
      type: 'room:create',
      callsign: prefs.callsign,
      mapId,
      mode,
      primaryWeapon: prefs.primaryWeapon,
      team,
      botCount,
    });
  };

  const handlePlaySolo = () => {
    const mapId: MapId = 'killhouse';
    setLobbyError(null);
    setKillFeed([]);
    setScoreboardOpen(false);
    setRoom(makeSoloRoomSnapshot(mapId));
    setYouId('solo');
    setView('match');
    engineRef.current?.enterSoloRange(mapId);
    engineRef.current?.requestPointerLock();
  };

  const handleJoinRoom = (code: string, team?: Team) => {
    setLobbyError(null);
    sockRef.current?.send({
      type: 'room:join',
      code,
      callsign: prefs.callsign,
      primaryWeapon: prefs.primaryWeapon,
      team,
    });
  };

  const handleLeaveRoom = () => {
    if (!hud.soloMode) {
      sockRef.current?.send({ type: 'room:leave' });
    }
    setRoom(null);
    setYouId(null);
    setScoreboardOpen(false);
    setKillFeed([]);
    window.history.replaceState(null, '', window.location.pathname);
    engineRef.current?.enterArmory();
    setView('title');
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0c0e10]">
      {/* Dedicated isolated WebGL canvas host */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0e10]/95 p-6 text-center">
          <div className="max-w-sm border border-white/15 p-6 bg-[#14171b]">
            <h2 className="font-display text-2xl font-semibold text-[#eceae4]">
              Graphics context lost
            </h2>
            <p className="text-xs text-[#8c929a] mt-2">
              Your browser reset the 3D renderer. Reload the page to restore the armory and match.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 text-xs font-semibold bg-[#d4a14c] text-[#0c0e10] cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      )}

      {/* Non-match top bar (strict 3-zone contract) */}
      {view !== 'match' && (
        <header className="pointer-events-auto fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 sm:gap-8 px-3 sm:px-6 py-3 sm:py-4 pt-safe border-b border-white/10" style={{ backgroundColor: 'rgba(12, 14, 16, 0.72)' }}>
          <button
            onClick={() => setView('title')}
            className="font-display text-xl sm:text-2xl font-bold tracking-wider text-[#eceae4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            BREACHLINE
          </button>

          <nav className="flex items-center gap-3 sm:gap-6 text-xs sm:text-sm font-medium text-[#9fa5ad]">
            <button
              onClick={() => setView('lobby')}
              className={`hover:text-[#eceae4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${view === 'lobby' ? 'text-[#eceae4]' : ''}`}
            >
              Rooms
            </button>
            <button
              onClick={() => setView('armory')}
              className={`hover:text-[#eceae4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${view === 'armory' ? 'text-[#eceae4]' : ''}`}
            >
              Weapons
            </button>
            <button
              onClick={() => setView('controls')}
              className={`hover:text-[#eceae4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${view === 'controls' ? 'text-[#eceae4]' : ''}`}
            >
              Controls
            </button>
          </nav>

          <button
            onClick={() => setView('lobby')}
            className="px-3 sm:px-4 py-2 text-xs font-semibold bg-[#d4a14c] text-[#0c0e10] hover:bg-[#e1b160] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Deploy
          </button>
        </header>
      )}

      {/* Title view: unobstructed 3D rifle centerpiece + clean minimal bottom call-to-action */}
      {view === 'title' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 px-4 sm:px-8 pb-5 sm:pb-8 pb-safe">
          <div className="max-w-md">
            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#eceae4] leading-[0.95] text-balance">
              Close-quarters realism in the browser.
            </h1>
            <p className="text-xs sm:text-sm text-[#aeb4bc] mt-2 sm:mt-3 leading-relaxed">
              Accurate tactical builds, physicalized optics, corner leaning, weapon lights, IR lasers, and four distinct CQB environments.
            </p>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              onClick={() => setView('armory')}
              className="px-4 sm:px-5 py-3 text-xs sm:text-sm font-medium text-[#eceae4] border border-white/20 hover:border-white/45 transition-colors whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'rgba(14, 17, 21, 0.8)' }}
            >
              Weapons
            </button>
            <button
              onClick={() => setView('lobby')}
              className="px-4 sm:px-5 py-3 text-xs sm:text-sm font-medium text-[#eceae4] border border-white/20 hover:border-white/45 transition-colors whitespace-nowrap cursor-pointer"
              style={{ backgroundColor: 'rgba(14, 17, 21, 0.8)' }}
            >
              Multiplayer
            </button>
            <button
              onClick={handlePlaySolo}
              className="px-5 sm:px-6 py-3 text-xs sm:text-sm font-semibold bg-[#d4a14c] text-[#0c0e10] hover:bg-[#e1b160] transition-colors whitespace-nowrap cursor-pointer"
            >
              Play Solo
            </button>
          </div>
        </div>
      )}

      {/* Weapons armory inspection dock */}
      {view === 'armory' && (
        <ArmoryPanel
          inspectId={inspectId}
          selectedPrimary={prefs.primaryWeapon}
          onInspect={handleInspectWeapon}
          onSelectPrimary={handleSelectPrimary}
          onDeployClick={() => setView('lobby')}
        />
      )}

      {/* Controls reference overlay */}
      {view === 'controls' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-4 pt-safe pb-safe">
          <div
            className="w-full max-w-[680px] max-h-[88vh] overflow-y-auto border border-white/12 p-4 sm:p-6"
            style={{ backgroundColor: 'rgba(15, 18, 22, 0.94)' }}
          >
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-white/10">
              <h2 className="font-display text-2xl font-semibold text-[#eceae4]">
                Tactical Controls
              </h2>
              <button
                onClick={() => setView('title')}
                className="text-xs text-[#8c929a] hover:text-[#eceae4] cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 py-4 sm:py-5 text-sm">
              {[
                ['WASD / Shift', 'Move and sprint'],
                ['Space / C', 'Step jump and crouch toggle'],
                ['Left Mouse', 'Fire weapon'],
                ['Right Mouse', 'Aim through physical optic'],
                ['Q / E', 'Lean left or right around cover'],
                ['T / Middle Click', 'Roll 45° to canted backup sight'],
                ['V', 'Cycle low-ready, tactical, high-ready'],
                ['F / L', 'Toggle weapon light and laser'],
                ['N', 'Toggle night vision'],
                ['R / M', 'Reload or check magazine weight'],
                ['B', 'Switch semi / full-auto selector'],
                ['1 / 2 / Tab', 'Primary, G19X sidearm, scoreboard'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3 border-b border-white/6 pb-2">
                  <span className="font-mono-tabular text-xs text-[#d4a14c] shrink-0">{k}</span>
                  <span className="text-xs text-[#c7ccd2] text-right">{desc}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-5">
                <label className="flex items-center gap-2 text-xs text-[#b4b9c0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.leanToggle}
                    onChange={(e) => updatePrefs({ leanToggle: e.target.checked })}
                    className="accent-[#d4a14c] w-4 h-4"
                  />
                  Toggle lean instead of hold
                </label>
                <label className="flex items-center gap-2 text-xs text-[#b4b9c0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.touchControls ?? detectTouchDevice()}
                    onChange={(e) => updatePrefs({ touchControls: e.target.checked })}
                    className="accent-[#d4a14c] w-4 h-4"
                  />
                  Mobile touch controls
                </label>
              </div>
              <button
                onClick={() => setView('lobby')}
                className="px-4 py-2 text-xs font-semibold bg-[#d4a14c] text-[#0c0e10] cursor-pointer"
              >
                Open Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multiplayer Lobby */}
      {view === 'lobby' && (
        <LobbyPanel
          callsign={prefs.callsign}
          onCallsignChange={(callsign) => updatePrefs({ callsign })}
          primaryWeapon={prefs.primaryWeapon}
          rooms={rooms}
          initialJoinCode={initialHashCode}
          errorMsg={lobbyError}
          connected={netStatus === 'connected'}
          onRefresh={() => sockRef.current?.send({ type: 'lobby:list' })}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onClose={() => setView('title')}
        />
      )}

      {/* Live Match Zero-HUD Overlay */}
      {view === 'match' && room && youId && (
        <>
          {hud.touchMode && !hud.paused && !scoreboardOpen && (
            <MobileControls
              hud={hud}
              onMove={(x, y, sprint) => engineRef.current?.setTouchMove(x, y, sprint)}
              onLook={(dx, dy) => engineRef.current?.applyTouchLook(dx, dy)}
              onFire={(held) => engineRef.current?.setTouchFire(held)}
              onToggleAds={() => engineRef.current?.toggleAds()}
              onToggleLean={(dir) => engineRef.current?.toggleLean(dir)}
              onToggleCrouch={() => engineRef.current?.toggleCrouch()}
              onToggleCanted={() => engineRef.current?.toggleCanted()}
              onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
              onToggleLaser={() => engineRef.current?.toggleLaser()}
              onToggleNvg={() => engineRef.current?.toggleNvg()}
              onToggleGyro={handleToggleGyro}
              onToggleFireMode={() => engineRef.current?.toggleFireMode()}
              onReload={() => engineRef.current?.triggerReload()}
              onCheckMag={() => engineRef.current?.triggerCheckMag()}
              onSwapWeapon={() => engineRef.current?.toggleWeaponSlot()}
              onJump={() => engineRef.current?.triggerJump()}
              onPause={() => {
                setScoreboardOpen(false);
                engineRef.current?.setPaused(true);
              }}
              onToggleScoreboard={() => setScoreboardOpen((open) => !open)}
              onResetTargets={() => engineRef.current?.resetPracticeTargets()}
            />
          )}
          <HudOverlay
            hud={hud}
            room={room}
            youId={youId}
            killFeed={killFeed}
            notice={notice}
            scoreboardOpen={scoreboardOpen}
            onCloseScoreboard={() => setScoreboardOpen(false)}
            prefs={prefs}
            onUpdatePrefs={updatePrefs}
            onResume={() => engineRef.current?.requestPointerLock()}
            onChangeLoadout={handleSelectPrimary}
            onSwitchTeam={(team) => sockRef.current?.send({ type: 'player:team', team })}
            onSwitchMap={(mapId) => {
              if (hud.soloMode) {
                setRoom(makeSoloRoomSnapshot(mapId));
                engineRef.current?.setSoloMap(mapId);
              } else {
                sockRef.current?.send({ type: 'room:config', mapId });
              }
            }}
            onSwitchBots={(botCount) => sockRef.current?.send({ type: 'room:config', botCount })}
            onResetTargets={() => engineRef.current?.resetPracticeTargets()}
            onToggleGyro={handleToggleGyro}
            onLeaveRoom={handleLeaveRoom}
          />
        </>
      )}
    </div>
  );
}
