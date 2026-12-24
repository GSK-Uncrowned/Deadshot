import { MAPS, MAP_IDS, type MapId } from '../shared/maps.ts';
import type { KillFeedEntry, RoomSnapshot, Team } from '../shared/protocol.ts';
import { WEAPONS, type PrimaryWeaponId } from '../shared/weapons.ts';
import { PRIMARY_WEAPON_IDS } from '../shared/weapons.ts';
import type { MatchHudState } from '../game/engine.ts';
import type { PlayerPrefs } from '../game/storage.ts';

interface HudOverlayProps {
  hud: MatchHudState;
  room: RoomSnapshot;
  youId: string;
  killFeed: KillFeedEntry[];
  notice: string | null;
  scoreboardOpen: boolean;
  onCloseScoreboard?: () => void;
  prefs: PlayerPrefs;
  onUpdatePrefs: (patch: Partial<PlayerPrefs>) => void;
  onResume: () => void;
  onChangeLoadout: (id: PrimaryWeaponId) => void;
  onSwitchTeam: (team: Team) => void;
  onSwitchMap: (mapId: MapId) => void;
  onSwitchBots: (botCount: number) => void;
  onResetTargets?: () => void;
  onToggleGyro?: () => void;
  onLeaveRoom: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function HudOverlay({
  hud,
  room,
  youId,
  killFeed,
  notice,
  scoreboardOpen,
  onCloseScoreboard,
  prefs,
  onUpdatePrefs,
  onResume,
  onChangeLoadout,
  onSwitchTeam,
  onSwitchMap,
  onSwitchBots,
  onResetTargets,
  onToggleGyro,
  onLeaveRoom,
}: HudOverlayProps) {
  const isHost = hud.soloMode || room.hostId === youId;
  const spec = WEAPONS[hud.weaponId];
  const showPause = hud.touchMode ? hud.paused : !hud.pointerLocked;
  const isPlaying = hud.touchMode ? !hud.paused : hud.pointerLocked;
  const magWeightLabel =
    hud.ammo <= 0
      ? 'Empty'
      : hud.ammo >= hud.magCap * 0.78
        ? 'Full'
        : hud.ammo >= hud.magCap * 0.42
          ? 'About half'
          : 'Low';

  const nvgColor =
    prefs.nvgTint === 'green'
      ? 'rgba(54, 215, 110, 0.22)'
      : 'rgba(135, 200, 230, 0.16)';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Night-Vision phosphor optical filter & subtle goggle vignette */}
      {hud.nvgOn && (
        <>
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: nvgColor,
              mixBlendMode: 'screen',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 42%, rgba(4, 12, 8, 0.78) 84%, rgba(2, 6, 4, 0.96) 100%)',
            }}
          />
        </>
      )}

      {/* Damage edge vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0"
          style={{
            opacity: Math.min(1, hud.damageFlash),
            background:
              'radial-gradient(circle at center, transparent 45%, rgba(145, 28, 24, 0.65) 100%)',
          }}
        />
      )}

      {/* Subtle transient hit marker tick ONLY when landing a hit (zero permanent crosshair) */}
      {hud.hitMarker && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className={`w-4 h-4 rotate-45 border-2 ${
              hud.hitMarker === 'head' ? 'border-[#d4a14c]' : 'border-[#eceae4]'
            }`}
            style={{ opacity: 0.9 }}
          />
        </div>
      )}

      {/* Minimal top-right kill feed (multiplayer) or compact target counter (solo practice) */}
      {hud.soloMode ? (
        <div
          className="absolute top-0 right-0 pt-safe pr-safe p-2.5 sm:p-4"
        >
          <div
            className="px-2.5 py-1 text-[11px] sm:text-xs font-mono-tabular border border-white/10 text-[#d8d5ce]"
            style={{ backgroundColor: 'rgba(12, 14, 16, 0.76)' }}
          >
            <span className="text-[#d4a14c]">{hud.soloTargetsDown}</span> down
            <span className="text-[#6d737c] mx-1.5">·</span>
            {hud.soloHits} hits
            {hud.soloHeadshots > 0 && (
              <>
                <span className="text-[#6d737c] mx-1.5">·</span>
                <span className="text-[#d4a14c]">{hud.soloHeadshots} A-head</span>
              </>
            )}
          </div>
        </div>
      ) : (
        killFeed.length > 0 && (
          <div className="absolute top-0 right-0 pt-safe pr-safe p-2.5 sm:p-4 flex flex-col items-end gap-1 sm:gap-1.5">
            {killFeed.map((kf) => (
              <div
                key={kf.id}
                className="px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs border border-white/10"
                style={{ backgroundColor: 'rgba(12, 14, 16, 0.76)' }}
              >
                <span className={kf.killerTeam === 'alpha' ? 'text-[#d4a14c]' : 'text-[#e07b72]'}>
                  {kf.killerName}
                </span>
                <span className="text-[#8c929a] mx-1.5">
                  {WEAPONS[kf.weaponId].shortName}
                  {kf.headshot ? ' · HS' : ''}
                </span>
                <span className={kf.victimTeam === 'alpha' ? 'text-[#d4a14c]' : 'text-[#e07b72]'}>
                  {kf.victimName}
                </span>
              </div>
            ))}
          </div>
        )
      )}

      {/* Subtle server notice toast */}
      {notice && (
        <div className="absolute top-14 sm:top-5 left-1/2 -translate-x-1/2 px-3 py-1 text-xs text-[#eceae4] border border-white/10 max-w-[90vw] truncate" style={{ backgroundColor: 'rgba(12, 14, 16, 0.82)' }}>
          {notice}
        </div>
      )}

      {/* Transient zero-HUD mag check / reload readout (shown only when triggered via M/H, R, or MAG button) */}
      {(hud.checkMagActive || hud.reloading) && hud.alive && (
        <div
          className={`absolute right-4 sm:right-6 px-3.5 py-2 border border-white/12 text-right ${
            hud.touchMode ? 'bottom-52 sm:bottom-6' : 'bottom-6'
          }`}
          style={{ backgroundColor: 'rgba(12, 14, 16, 0.82)' }}
        >
          <div className="font-display text-lg font-semibold text-[#eceae4] leading-none">
            {hud.reloading ? 'Reloading' : magWeightLabel}
          </div>
          <div className="text-[11px] font-mono-tabular text-[#8c929a] mt-1">
            {hud.ammo}/{hud.magCap} · {hud.reserveMags} mags · {hud.fireMode.toUpperCase()}
          </div>
        </div>
      )}

      {/* Ultra-minimal subtle hint strip ONLY when weapon tucked or canted active */}
      {isPlaying && hud.alive && (hud.wallTucked || hud.canted) && (
        <div
          className={`absolute left-4 sm:left-6 text-[11px] text-[#c8cdd3] tracking-wide ${
            hud.touchMode ? 'bottom-52 sm:bottom-5' : 'bottom-5'
          }`}
        >
          {hud.wallTucked ? 'Barrel obstructed' : ''}
          {hud.wallTucked && hud.canted ? ' · ' : ''}
          {hud.canted ? 'Canted sight' : ''}
        </div>
      )}

      {/* Round winner banner */}
      {room.phase === 'round_end' && (
        <div className="absolute inset-x-0 top-20 flex justify-center">
          <div
            className="px-7 py-4 border border-white/15 text-center"
            style={{ backgroundColor: 'rgba(12, 14, 16, 0.9)' }}
          >
            <div className="text-xs text-[#8c929a]">
              Round {room.roundNumber} Complete
            </div>
            <div className="font-display text-3xl font-semibold text-[#eceae4] mt-1">
              {room.winnerTeam
                ? `${room.winnerTeam === 'alpha' ? 'Alpha' : 'Bravo'} Victory`
                : 'Draw Round'}
            </div>
            <div className="font-mono-tabular text-sm text-[#d4a14c] mt-1">
              {room.alphaScore} — {room.bravoScore}
            </div>
          </div>
        </div>
      )}

      {/* Eliminated / Respawn notice */}
      {!hud.alive && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="px-6 py-4 border border-white/15 text-center"
            style={{ backgroundColor: 'rgba(12, 14, 16, 0.86)' }}
          >
            <div className="font-display text-2xl font-semibold text-[#eceae4]">
              Eliminated
            </div>
            <p className="text-xs text-[#8c929a] mt-1">
              {room.mode === 'tdm'
                ? 'Redeploying in a moment'
                : 'Waiting for round to conclude'}
            </p>
          </div>
        </div>
      )}

      {/* Scoreboard overlay (Hold Tab or tap Score on mobile) */}
      {scoreboardOpen && (
        <div
          className={`${hud.touchMode ? 'pointer-events-auto' : ''} absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-4`}
          style={{ backgroundColor: hud.touchMode ? 'rgba(6, 8, 10, 0.56)' : 'transparent' }}
          onClick={() => hud.touchMode && onCloseScoreboard?.()}
        >
          <div
            className="w-full max-w-[680px] border border-white/15"
            style={{ backgroundColor: 'rgba(14, 17, 21, 0.94)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-white/10">
              <div className="min-w-0">
                <div className="font-display text-lg sm:text-xl font-semibold text-[#eceae4] truncate">
                  {MAPS[room.mapId].name} · {room.mode === 'tdm' ? 'Deathmatch' : 'Skirmish'}
                </div>
                <div className="text-xs text-[#8c929a] font-mono-tabular">
                  Room {room.code} · {formatTime(room.roundTimeSec)}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2 sm:gap-4 font-mono-tabular text-base sm:text-lg font-semibold">
                  <span className="text-[#d4a14c]">A {room.alphaScore}</span>
                  <span className="text-[#5f656e]">—</span>
                  <span className="text-[#e07b72]">B {room.bravoScore}</span>
                </div>
                {hud.touchMode && onCloseScoreboard && (
                  <button
                    onClick={onCloseScoreboard}
                    className="px-3 py-1.5 text-xs font-medium text-[#eceae4] border border-white/18 cursor-pointer"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 divide-x divide-white/10">
              {(['alpha', 'bravo'] as Team[]).map((team) => {
                const list = room.players.filter((p) => p.team === team);
                return (
                  <div key={team} className="p-3 sm:p-4">
                    <div
                      className={`text-xs font-semibold mb-2 ${
                        team === 'alpha' ? 'text-[#d4a14c]' : 'text-[#e07b72]'
                      }`}
                    >
                      {team === 'alpha' ? 'Alpha Team' : 'Bravo Team'}
                    </div>
                    <div className="space-y-1.5">
                      {list.length === 0 ? (
                        <div className="text-xs text-[#5f656e]">No players</div>
                      ) : (
                        list.map((p) => (
                          <div
                            key={p.id}
                            className={`flex items-center justify-between text-xs px-2 py-1 ${
                              p.id === youId ? 'bg-white/8 text-[#eceae4]' : 'text-[#b6bcc4]'
                            }`}
                          >
                            <span className="truncate">
                              {p.callsign}
                              {p.isBot && <span className="text-[10px] text-[#7e858e] ml-1.5">AI</span>}
                              {!p.alive ? ' (out)' : ''}
                            </span>
                            <span className="font-mono-tabular shrink-0 ml-2">
                              {p.kills}/{p.deaths}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Pause / Deploy / Settings menu */}
      {showPause && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-4 pt-safe pb-safe" style={{ backgroundColor: 'rgba(6, 8, 10, 0.56)' }}>
          <div
            className="w-full max-w-[660px] max-h-[90vh] overflow-y-auto border border-white/12"
            style={{ backgroundColor: 'rgba(15, 18, 22, 0.96)' }}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10">
              <div className="min-w-0">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#eceae4] truncate">
                  {hud.soloMode ? `Practice Range · ${MAPS[room.mapId].name}` : MAPS[room.mapId].name}
                </h2>
                <p className="text-xs text-[#8c929a] font-mono-tabular mt-0.5 truncate">
                  {hud.soloMode
                    ? `${hud.soloTotalTargets} cardboard targets · Offline solo`
                    : `Room ${room.code} · ${room.players.length} in match · ${room.mode === 'tdm' ? 'Deathmatch' : 'Skirmish'}`}
                </p>
              </div>
              <button
                onClick={onResume}
                className="px-4 sm:px-5 py-2.5 text-xs font-semibold bg-[#d4a14c] text-[#0c0e10] hover:bg-[#e1b160] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {hud.touchMode ? 'Resume' : 'Click to Aim'}
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {/* Weapon quick swap */}
              <div>
                <div className="text-xs text-[#8c929a] mb-2">Primary Build</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PRIMARY_WEAPON_IDS.map((id) => {
                    const active = prefs.primaryWeapon === id;
                    return (
                      <button
                        key={id}
                        onClick={() => onChangeLoadout(id)}
                        className={`px-3 py-2 text-left text-xs border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#d4a14c] bg-[#1d1c17] text-[#eceae4]'
                            : 'border-white/10 text-[#9ba1a9] hover:border-white/25'
                        }`}
                      >
                        <div className="font-medium">{WEAPONS[id].shortName}</div>
                        <div className="text-[10px] text-[#7c828a] mt-0.5">{WEAPONS[id].opticName}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Team & Host map/bot/target controls */}
              <div className="flex flex-wrap items-start justify-between gap-4 pt-1 border-t border-white/10">
                {!hud.soloMode ? (
                  <div className="pt-3">
                    <div className="text-xs text-[#8c929a] mb-1.5">Switch Side</div>
                    <div className="flex border border-white/12">
                      <button
                        onClick={() => onSwitchTeam('alpha')}
                        className="px-3.5 py-1.5 text-xs text-[#d4a14c] hover:bg-white/6 transition-colors cursor-pointer"
                      >
                        Alpha
                      </button>
                      <button
                        onClick={() => onSwitchTeam('bravo')}
                        className="px-3.5 py-1.5 text-xs text-[#e07b72] hover:bg-white/6 transition-colors cursor-pointer"
                      >
                        Bravo
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3">
                    <div className="text-xs text-[#8c929a] mb-1.5">Targets</div>
                    <button
                      onClick={onResetTargets}
                      className="px-3.5 py-1.5 text-xs font-medium text-[#eceae4] border border-white/18 hover:border-[#d4a14c] transition-colors cursor-pointer"
                    >
                      Reset Targets
                    </button>
                  </div>
                )}

                {isHost && (
                  <div className="pt-3 flex flex-wrap gap-4">
                    <div>
                      <div className="text-xs text-[#8c929a] mb-1.5">
                        {hud.soloMode ? 'Practice Map' : 'Change Map (Host)'}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {MAP_IDS.map((m) => (
                          <button
                            key={m}
                            onClick={() => onSwitchMap(m)}
                            className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                              room.mapId === m
                                ? 'border-[#d4a14c] text-[#eceae4]'
                                : 'border-white/12 text-[#8c929a] hover:text-[#eceae4]'
                            }`}
                          >
                            {MAPS[m].name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {!hud.soloMode && (
                      <div>
                        <div className="text-xs text-[#8c929a] mb-1.5">AI Operators</div>
                        <div className="flex border border-white/12">
                          {[0, 2, 4, 6, 8].map((n) => (
                            <button
                              key={n}
                              onClick={() => onSwitchBots(n)}
                              className={`px-2.5 py-1.5 text-xs font-mono-tabular transition-colors cursor-pointer ${
                                room.botCount === n
                                  ? 'bg-[#d4a14c] text-[#0c0e10]'
                                  : 'text-[#8c929a] hover:text-[#eceae4]'
                              }`}
                            >
                              {n === 0 ? 'Off' : n}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Settings sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-white/10">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#8c929a]">Sensitivity</span>
                    <span className="font-mono-tabular text-[#eceae4]">{prefs.sensitivity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.4}
                    step={0.05}
                    value={prefs.sensitivity}
                    onChange={(e) => onUpdatePrefs({ sensitivity: parseFloat(e.target.value) })}
                    className="tac-range w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#8c929a]">Volume</span>
                    <span className="font-mono-tabular text-[#eceae4]">{Math.round(prefs.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={prefs.volume}
                    onChange={(e) => onUpdatePrefs({ volume: parseFloat(e.target.value) })}
                    className="tac-range w-full"
                  />
                </div>
                <div>
                  <div className="text-xs text-[#8c929a] mb-1.5">NVG Phosphor</div>
                  <div className="flex border border-white/12">
                    <button
                      onClick={() => onUpdatePrefs({ nvgTint: 'white' })}
                      className={`flex-1 py-1 text-xs cursor-pointer ${
                        prefs.nvgTint === 'white' ? 'bg-[#eceae4] text-[#0c0e10]' : 'text-[#8c929a]'
                      }`}
                    >
                      White
                    </button>
                    <button
                      onClick={() => onUpdatePrefs({ nvgTint: 'green' })}
                      className={`flex-1 py-1 text-xs cursor-pointer ${
                        prefs.nvgTint === 'green' ? 'bg-[#34d399] text-[#0c0e10]' : 'text-[#8c929a]'
                      }`}
                    >
                      Green
                    </button>
                  </div>
                </div>
              </div>

              {/* Touch & Gyroscope controls */}
              <div className="space-y-3 pt-3 border-t border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 text-xs text-[#c7ccd2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hud.touchMode}
                      onChange={(e) => onUpdatePrefs({ touchControls: e.target.checked })}
                      className="accent-[#d4a14c] w-4 h-4"
                    />
                    On-screen touch controls
                  </label>
                  {hud.touchMode && (
                    <label className="flex items-center gap-2.5 text-xs text-[#c7ccd2] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hud.gyroEnabled}
                        onChange={() => onToggleGyro?.()}
                        className="accent-[#d4a14c] w-4 h-4"
                      />
                      Gyroscope aiming
                    </label>
                  )}
                </div>

                {hud.touchMode && (
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-[#8c929a]">Gyro Sensitivity</span>
                      <span className="font-mono-tabular text-[#eceae4]">{prefs.gyroSensitivity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={3.0}
                      step={0.05}
                      value={prefs.gyroSensitivity}
                      onChange={(e) => onUpdatePrefs({ gyroSensitivity: parseFloat(e.target.value) })}
                      className="tac-range w-full"
                    />
                  </div>
                )}
              </div>

              {/* Compact control reference */}
              {hud.touchMode ? (
                <div className="pt-2 border-t border-white/10 text-[11px] text-[#9ea5ad] leading-relaxed">
                  Claw layout: fire from upper-right or upper-left triggers (drag either to track). Tilt to aim with Gyro enabled; push left stick fully up to sprint.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 pt-3 border-t border-white/10 text-[11px] text-[#9ea5ad]">
                  <div><span className="font-mono-tabular text-[#eceae4]">WASD</span> Move</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">RMB</span> Aim optic</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">Q / E</span> Lean corner</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">T / MMB</span> Canted sight</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">V</span> Low/High ready</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">F / L</span> Light / Laser</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">N</span> Night vision</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">R / M</span> Reload / Check</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">B</span> Fire mode</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">C</span> Crouch</div>
                  <div><span className="font-mono-tabular text-[#eceae4]">1 / 2</span> Primary / G19X</div>
                  <div>
                    <span className="font-mono-tabular text-[#eceae4]">{hud.soloMode ? 'G' : 'Tab'}</span>{' '}
                    {hud.soloMode ? 'Reset targets' : 'Scoreboard'}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                <div className="text-xs text-[#8c929a]">
                  {hud.soloMode ? (
                    <>Active: {spec.name} · Head box drops target in 1 shot</>
                  ) : (
                    <>
                      Active: {spec.name} · Share code <span className="font-mono-tabular text-[#d4a14c]">{room.code}</span>
                    </>
                  )}
                </div>
                <button
                  onClick={onLeaveRoom}
                  className="px-4 py-1.5 text-xs text-[#e07b72] border border-[#5c2b27] hover:bg-[#2a1615] transition-colors cursor-pointer"
                >
                  {hud.soloMode ? 'Leave Range' : 'Leave Match'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
