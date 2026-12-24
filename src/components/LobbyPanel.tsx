import { useState } from 'react';
import { RefreshCw, ArrowRight, Plus, Users } from 'lucide-react';
import { MAPS, MAP_IDS, type MapId } from '../shared/maps.ts';
import type { GameMode, RoomSummary, Team } from '../shared/protocol.ts';
import { WEAPONS, type PrimaryWeaponId } from '../shared/weapons.ts';

interface LobbyPanelProps {
  callsign: string;
  onCallsignChange: (name: string) => void;
  primaryWeapon: PrimaryWeaponId;
  rooms: RoomSummary[];
  initialJoinCode?: string;
  errorMsg: string | null;
  connected: boolean;
  onRefresh: () => void;
  onCreateRoom: (mapId: MapId, mode: GameMode, team: Team, botCount: number) => void;
  onJoinRoom: (code: string, team?: Team) => void;
  onClose: () => void;
}

export function LobbyPanel({
  callsign,
  onCallsignChange,
  primaryWeapon,
  rooms,
  initialJoinCode = '',
  errorMsg,
  connected,
  onRefresh,
  onCreateRoom,
  onJoinRoom,
  onClose,
}: LobbyPanelProps) {
  const [selectedMap, setSelectedMap] = useState<MapId>('killhouse');
  const [selectedMode, setSelectedMode] = useState<GameMode>('tdm');
  const [selectedTeam, setSelectedTeam] = useState<Team>('alpha');
  const [botCount, setBotCount] = useState<number>(4);
  const [joinCode, setJoinCode] = useState(initialJoinCode);

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-2.5 sm:p-4 pt-safe pb-safe">
      <div
        className="w-full max-w-[920px] max-h-[88vh] overflow-y-auto border border-white/10"
        style={{ backgroundColor: 'rgba(16, 19, 23, 0.94)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#eceae4]">
              Multiplayer Lobby
            </h2>
            <p className="text-xs text-[#8c929a] mt-0.5">
              Loadout: {WEAPONS[primaryWeapon].name}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {connected ? 'Connected' : 'Reconnecting'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onRefresh}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#eceae4] border border-white/12 hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-[#8c929a] hover:text-[#eceae4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>

        {/* Callsign & Quick Join bar */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 px-4 py-3.5 sm:px-6 sm:py-4 border-b border-white/10">
          <div>
            <label className="block text-xs text-[#8c929a] mb-1.5">Operator Callsign</label>
            <input
              type="text"
              maxLength={18}
              value={callsign}
              onChange={(e) => onCallsignChange(e.target.value)}
              placeholder="Operator"
              className="w-full px-3 py-2 text-base sm:text-sm bg-[#0c0e10] text-[#eceae4] border border-white/12 focus:border-[#d4a14c] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#8c929a] mb-1.5">Join by Room Code</label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="EX: K7P2M9"
                className="flex-1 px-3 py-2 text-base sm:text-sm font-mono-tabular bg-[#0c0e10] text-[#eceae4] border border-white/12 focus:border-[#d4a14c] outline-none uppercase"
              />
              <button
                onClick={() => joinCode.trim() && onJoinRoom(joinCode.trim().toUpperCase())}
                disabled={!joinCode.trim() || !connected}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1c2026] text-[#eceae4] border border-white/15 hover:border-[#d4a14c] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Join
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="px-6 py-2.5 text-xs text-[#f08b7d] bg-[#2a1715] border-b border-[#592622]">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Create Match */}
          <div className="lg:col-span-7 p-4 sm:p-6 lg:border-r border-white/10">
            <h3 className="text-sm font-semibold text-[#eceae4] mb-3">Host New Match</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-5">
              {MAP_IDS.map((id) => {
                const m = MAPS[id];
                const active = selectedMap === id;
                return (
                  <button
                    key={id}
                    onClick={() => setSelectedMap(id)}
                    className={`text-left p-3 border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#d4a14c] bg-[#1d1c17]'
                        : 'border-white/10 bg-[#0f1215] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-[#eceae4]">
                        {m.name}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#8c929a]">
                        {m.atmosphere.timeLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#8c929a] mt-1 leading-snug">{m.subtitle}</p>
                    <p className="text-[11px] text-[#b4b9c0] mt-1.5">{m.atmosphere.lightingHint}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <div className="text-xs text-[#8c929a] mb-1.5">Mode</div>
                <div className="flex border border-white/12">
                  <button
                    onClick={() => setSelectedMode('tdm')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selectedMode === 'tdm'
                        ? 'bg-[#eceae4] text-[#0c0e10]'
                        : 'bg-[#0c0e10] text-[#8c929a] hover:text-[#eceae4]'
                    }`}
                  >
                    Deathmatch
                  </button>
                  <button
                    onClick={() => setSelectedMode('skirmish')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selectedMode === 'skirmish'
                        ? 'bg-[#eceae4] text-[#0c0e10]'
                        : 'bg-[#0c0e10] text-[#8c929a] hover:text-[#eceae4]'
                    }`}
                  >
                    Skirmish
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs text-[#8c929a] mb-1.5">Starting Side</div>
                <div className="flex border border-white/12">
                  <button
                    onClick={() => setSelectedTeam('alpha')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selectedTeam === 'alpha'
                        ? 'bg-[#d4a14c] text-[#0c0e10]'
                        : 'bg-[#0c0e10] text-[#8c929a] hover:text-[#eceae4]'
                    }`}
                  >
                    Alpha
                  </button>
                  <button
                    onClick={() => setSelectedTeam('bravo')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selectedTeam === 'bravo'
                        ? 'bg-[#c2493e] text-[#eceae4]'
                        : 'bg-[#0c0e10] text-[#8c929a] hover:text-[#eceae4]'
                    }`}
                  >
                    Bravo
                  </button>
                </div>
              </div>
              <div>
                <div className="text-xs text-[#8c929a] mb-1.5">AI Operators</div>
                <div className="flex border border-white/12">
                  {[0, 2, 4, 6, 8].map((n) => (
                    <button
                      key={n}
                      onClick={() => setBotCount(n)}
                      className={`px-2.5 py-1.5 text-xs font-mono-tabular font-medium transition-colors cursor-pointer ${
                        botCount === n
                          ? 'bg-[#eceae4] text-[#0c0e10]'
                          : 'bg-[#0c0e10] text-[#8c929a] hover:text-[#eceae4]'
                      }`}
                    >
                      {n === 0 ? 'Off' : n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => onCreateRoom(selectedMap, selectedMode, selectedTeam, botCount)}
              disabled={!connected}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold bg-[#d4a14c] text-[#0c0e10] hover:bg-[#e1b160] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {botCount > 0 ? 'Create Room with AI & Deploy' : 'Create Room & Deploy'}
            </button>
          </div>

          {/* Right: Active Rooms */}
          <div className="lg:col-span-5 p-4 sm:p-6 border-t lg:border-t-0 border-white/10 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#eceae4]">Open Rooms</h3>
              <span className="font-mono-tabular text-xs text-[#8c929a]">
                {rooms.length} active
              </span>
            </div>

            {rooms.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center border border-white/10 bg-[#0f1215] p-6 text-center">
                <Users className="w-6 h-6 text-[#5f656e] mb-2" />
                <p className="text-sm text-[#eceae4]">No open matches yet</p>
                <p className="text-xs text-[#8c929a] mt-1">
                  Create a room to start playing right away and share the room code with friends.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {rooms.map((r) => (
                  <button
                    key={r.code}
                    onClick={() => onJoinRoom(r.code)}
                    className="w-full text-left p-3 border border-white/10 bg-[#0f1215] hover:border-[#d4a14c] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-semibold text-[#eceae4]">
                        {MAPS[r.mapId].name}
                      </span>
                      <span className="font-mono-tabular text-xs text-[#d4a14c]">{r.code}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#8c929a] mt-1">
                      <span>
                        {r.mode === 'tdm' ? 'Deathmatch' : 'Skirmish'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        Host: {r.hostCallsign}
                      </span>
                      <span className="font-mono-tabular text-[#eceae4]">
                        {r.playerCount}/{r.maxPlayers}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
