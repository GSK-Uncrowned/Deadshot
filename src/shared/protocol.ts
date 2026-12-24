import type { MapId } from './maps.ts';
import type { PrimaryWeaponId, WeaponId } from './weapons.ts';

export type Team = 'alpha' | 'bravo';
export type GameMode = 'tdm' | 'skirmish';
export type Stance = 'tactical' | 'low_ready' | 'high_ready';
export type RoundPhase = 'warmup' | 'live' | 'round_end';

export interface PlayerSnapshot {
  id: string;
  callsign: string;
  isBot?: boolean;
  team: Team;
  primaryWeapon: PrimaryWeaponId;
  activeSlot: 'primary' | 'secondary';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  lean: number; // -1..1
  crouch: number; // 0..1
  stance: Stance;
  ads: boolean;
  canted: boolean;
  flashlightOn: boolean;
  laserOn: boolean;
  reloading: boolean;
  health: number;
  alive: boolean;
  ammo: number;
  reserveMags: number;
  kills: number;
  deaths: number;
  seq: number;
}

export interface RoomSummary {
  code: string;
  hostCallsign: string;
  mapId: MapId;
  mode: GameMode;
  playerCount: number;
  maxPlayers: number;
  phase: RoundPhase;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  mapId: MapId;
  mode: GameMode;
  phase: RoundPhase;
  roundNumber: number;
  roundTimeSec: number;
  alphaScore: number;
  bravoScore: number;
  winScore: number;
  winnerTeam: Team | null;
  botCount: number;
  players: PlayerSnapshot[];
}

export interface KillFeedEntry {
  id: string;
  killerId: string;
  killerName: string;
  killerTeam: Team;
  victimId: string;
  victimName: string;
  victimTeam: Team;
  weaponId: WeaponId;
  headshot: boolean;
  timestamp: number;
}

// Client -> Server messages
export type ClientMessage =
  | { type: 'lobby:list' }
  | {
      type: 'room:create';
      callsign: string;
      mapId: MapId;
      mode: GameMode;
      primaryWeapon: PrimaryWeaponId;
      team?: Team;
      botCount?: number;
    }
  | {
      type: 'room:join';
      code: string;
      callsign: string;
      primaryWeapon: PrimaryWeaponId;
      team?: Team;
    }
  | { type: 'room:leave' }
  | { type: 'room:config'; mapId?: MapId; mode?: GameMode; botCount?: number }
  | { type: 'player:team'; team: Team }
  | { type: 'player:loadout'; primaryWeapon: PrimaryWeaponId }
  | {
      type: 'player:input';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      lean: number;
      crouch: number;
      stance: Stance;
      ads: boolean;
      canted: boolean;
      activeSlot: 'primary' | 'secondary';
      flashlightOn: boolean;
      laserOn: boolean;
      seq: number;
    }
  | {
      type: 'weapon:fire';
      shotId: string;
      origin: [number, number, number];
      dir: [number, number, number];
      weaponId: WeaponId;
    }
  | { type: 'weapon:reload' }
  | { type: 'player:respawn_request' };

// Server -> Client messages
export type ServerMessage =
  | { type: 'connected'; clientId: string; rooms: RoomSummary[] }
  | { type: 'lobby:rooms'; rooms: RoomSummary[] }
  | { type: 'room:joined'; room: RoomSnapshot; youId: string }
  | { type: 'room:error'; message: string }
  | { type: 'world:snapshot'; room: RoomSnapshot }
  | {
      type: 'weapon:fired';
      shooterId: string;
      weaponId: WeaponId;
      origin: [number, number, number];
      dir: [number, number, number];
      hitPoint: [number, number, number];
      hitSurface: 'world' | 'body' | 'head' | 'none';
      hitPlayerId?: string;
    }
  | {
      type: 'player:hit';
      victimId: string;
      attackerId: string;
      damage: number;
      headshot: boolean;
      remainingHealth: number;
      hitDir: [number, number, number];
    }
  | { type: 'player:killed'; entry: KillFeedEntry }
  | { type: 'player:respawned'; playerId: string; x: number; y: number; z: number; yaw: number }
  | { type: 'weapon:reloaded'; playerId: string; ammo: number; reserveMags: number }
  | { type: 'room:notice'; message: string };
