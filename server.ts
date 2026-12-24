import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { MAPS, MAP_IDS, type MapId } from './src/shared/maps.ts';
import {
  WEAPONS,
  PRIMARY_WEAPON_IDS,
  SIDEARM_ID,
  type PrimaryWeaponId,
  type WeaponId,
} from './src/shared/weapons.ts';
import {
  EYE_HEIGHT_CROUCH,
  EYE_HEIGHT_STAND,
  LEAN_OFFSET_MAX,
  clamp,
  rayIntersectAABB,
  rayIntersectSphere,
  raycastMap,
  resolvePlayerCollisions,
} from './src/shared/physics.ts';
import type {
  ClientMessage,
  GameMode,
  KillFeedEntry,
  PlayerSnapshot,
  RoomSnapshot,
  RoomSummary,
  RoundPhase,
  ServerMessage,
  Stance,
  Team,
} from './src/shared/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 10;
const ROUND_TIME_SKIRMISH = 180;
const ROUND_TIME_TDM = 300;
const SNAPSHOT_INTERVAL_MS = 50; // 20 Hz

interface ServerPlayer {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  callsign: string;
  team: Team;
  primaryWeapon: PrimaryWeaponId;
  activeSlot: 'primary' | 'secondary';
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
  flashlightOn: boolean;
  laserOn: boolean;
  reloading: boolean;
  reloadEndsAt: number;
  health: number;
  alive: boolean;
  respawnAt: number;
  magAmmo: Record<'primary' | 'secondary', number>;
  reserveMags: Record<'primary' | 'secondary', number>;
  lastShotAt: number;
  kills: number;
  deaths: number;
  seq: number;
}

interface ServerRoom {
  code: string;
  hostId: string;
  mapId: MapId;
  mode: GameMode;
  phase: RoundPhase;
  roundNumber: number;
  roundTimeSec: number;
  roundEndAt: number;
  alphaScore: number;
  bravoScore: number;
  winScore: number;
  winnerTeam: Team | null;
  players: Map<string, ServerPlayer>;
  spawnCounter: { alpha: number; bravo: number };
}

const rooms = new Map<string, ServerRoom>();
const clients = new Map<string, ServerPlayer>();
let idCounter = 1;

function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${idCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let attempt = 0; attempt < 20; attempt++) {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `BL${Math.floor(1000 + Math.random() * 8999)}`;
}

function sanitizeCallsign(raw: unknown): string {
  if (typeof raw !== 'string') return 'Operator';
  const cleaned = raw.replace(/[^a-zA-Z0-9 _\-]/g, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : 'Operator';
}

function sanitizeMapId(raw: unknown): MapId {
  return typeof raw === 'string' && MAP_IDS.includes(raw as MapId) ? (raw as MapId) : 'killhouse';
}

function sanitizePrimary(raw: unknown): PrimaryWeaponId {
  return typeof raw === 'string' && PRIMARY_WEAPON_IDS.includes(raw as PrimaryWeaponId)
    ? (raw as PrimaryWeaponId)
    : 'mk18';
}

function getWeaponForPlayer(p: ServerPlayer): WeaponId {
  return p.activeSlot === 'primary' ? p.primaryWeapon : SIDEARM_ID;
}

function resetPlayerAmmo(p: ServerPlayer): void {
  const prim = WEAPONS[p.primaryWeapon];
  const sec = WEAPONS[SIDEARM_ID];
  p.magAmmo.primary = prim.magCapacity;
  p.reserveMags.primary = prim.reserveMags;
  p.magAmmo.secondary = sec.magCapacity;
  p.reserveMags.secondary = sec.reserveMags;
  p.reloading = false;
  p.reloadEndsAt = 0;
}

function pickSpawn(room: ServerRoom, team: Team) {
  const map = MAPS[room.mapId];
  const list = team === 'alpha' ? map.alphaSpawns : map.bravoSpawns;
  const idx = room.spawnCounter[team] % list.length;
  room.spawnCounter[team] += 1;
  return list[idx];
}

function spawnPlayer(room: ServerRoom, p: ServerPlayer): void {
  const sp = pickSpawn(room, p.team);
  p.x = sp.x;
  p.y = sp.y;
  p.z = sp.z;
  p.yaw = sp.yaw;
  p.pitch = 0;
  p.lean = 0;
  p.crouch = 0;
  p.stance = 'tactical';
  p.ads = false;
  p.canted = false;
  p.health = 100;
  p.alive = true;
  p.respawnAt = 0;
  p.flashlightOn = MAPS[room.mapId].atmosphere.nvgDefault;
  p.laserOn = MAPS[room.mapId].atmosphere.nvgDefault;
  resetPlayerAmmo(p);
}

function toPlayerSnapshot(p: ServerPlayer): PlayerSnapshot {
  return {
    id: p.id,
    callsign: p.callsign,
    team: p.team,
    primaryWeapon: p.primaryWeapon,
    activeSlot: p.activeSlot,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    lean: p.lean,
    crouch: p.crouch,
    stance: p.stance,
    ads: p.ads,
    canted: p.canted,
    flashlightOn: p.flashlightOn,
    laserOn: p.laserOn,
    reloading: p.reloading,
    health: p.health,
    alive: p.alive,
    ammo: p.magAmmo[p.activeSlot],
    reserveMags: p.reserveMags[p.activeSlot],
    kills: p.kills,
    deaths: p.deaths,
    seq: p.seq,
  };
}

function toRoomSnapshot(room: ServerRoom): RoomSnapshot {
  return {
    code: room.code,
    hostId: room.hostId,
    mapId: room.mapId,
    mode: room.mode,
    phase: room.phase,
    roundNumber: room.roundNumber,
    roundTimeSec: Math.max(0, Math.ceil(room.roundTimeSec)),
    alphaScore: room.alphaScore,
    bravoScore: room.bravoScore,
    winScore: room.winScore,
    winnerTeam: room.winnerTeam,
    players: Array.from(room.players.values()).map(toPlayerSnapshot),
  };
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    const host = room.players.get(room.hostId);
    list.push({
      code: room.code,
      hostCallsign: host?.callsign ?? 'Host',
      mapId: room.mapId,
      mode: room.mode,
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      phase: room.phase,
    });
  }
  return list;
}

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom, msg: ServerMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function broadcastLobbyList(): void {
  const msg = JSON.stringify({ type: 'lobby:rooms', rooms: getRoomSummaries() } satisfies ServerMessage);
  for (const p of clients.values()) {
    if (!p.roomCode && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(msg);
    }
  }
}

function chooseBalancedTeam(room: ServerRoom, preferred?: Team): Team {
  if (preferred === 'alpha' || preferred === 'bravo') return preferred;
  let alpha = 0;
  let bravo = 0;
  for (const p of room.players.values()) {
    if (p.team === 'alpha') alpha++;
    else bravo++;
  }
  return alpha <= bravo ? 'alpha' : 'bravo';
}

function startNewRound(room: ServerRoom): void {
  room.phase = 'live';
  room.winnerTeam = null;
  room.roundNumber += 1;
  room.roundTimeSec = room.mode === 'skirmish' ? ROUND_TIME_SKIRMISH : ROUND_TIME_TDM;
  room.roundEndAt = 0;
  for (const p of room.players.values()) {
    spawnPlayer(room, p);
    broadcastRoom(room, {
      type: 'player:respawned',
      playerId: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
    });
  }
}

function leaveCurrentRoom(player: ServerPlayer): void {
  if (!player.roomCode) return;
  const room = rooms.get(player.roomCode);
  player.roomCode = null;
  if (!room) return;

  room.players.delete(player.id);
  if (room.players.size === 0) {
    rooms.delete(room.code);
  } else {
    if (room.hostId === player.id) {
      const nextHost = room.players.values().next().value as ServerPlayer | undefined;
      if (nextHost) room.hostId = nextHost.id;
    }
    broadcastRoom(room, { type: 'room:notice', message: `${player.callsign} left the match` });
    broadcastRoom(room, { type: 'world:snapshot', room: toRoomSnapshot(room) });
  }
  broadcastLobbyList();
}

function handleFire(room: ServerRoom, shooter: ServerPlayer, msg: Extract<ClientMessage, { type: 'weapon:fire' }>): void {
  if (!shooter.alive) return;
  if (shooter.reloading) return;

  const weaponId = getWeaponForPlayer(shooter);
  const spec = WEAPONS[weaponId];
  const now = Date.now();
  const minIntervalMs = (60_000 / spec.rpm) * 0.82; // slight network jitter grace
  if (now - shooter.lastShotAt < minIntervalMs) return;
  if (shooter.magAmmo[shooter.activeSlot] <= 0) return;

  shooter.lastShotAt = now;
  shooter.magAmmo[shooter.activeSlot] -= 1;

  // Normalize ray direction safely
  let [dx, dy, dz] = msg.dir;
  const len = Math.hypot(dx, dy, dz);
  if (!Number.isFinite(len) || len < 0.001) return;
  dx /= len;
  dy /= len;
  dz /= len;

  // Anchor ray origin near shooter's authoritative eye position (with small lean/lag tolerance)
  const eyeY =
    shooter.y + EYE_HEIGHT_STAND + (EYE_HEIGHT_CROUCH - EYE_HEIGHT_STAND) * shooter.crouch;
  const rightX = Math.cos(shooter.yaw);
  const rightZ = -Math.sin(shooter.yaw);
  const authOx = shooter.x + rightX * shooter.lean * LEAN_OFFSET_MAX;
  const authOy = eyeY;
  const authOz = shooter.z + rightZ * shooter.lean * LEAN_OFFSET_MAX;

  let ox = Number.isFinite(msg.origin[0]) ? msg.origin[0] : authOx;
  let oy = Number.isFinite(msg.origin[1]) ? msg.origin[1] : authOy;
  let oz = Number.isFinite(msg.origin[2]) ? msg.origin[2] : authOz;
  if (Math.hypot(ox - authOx, oy - authOy, oz - authOz) > 1.2) {
    ox = authOx;
    oy = authOy;
    oz = authOz;
  }

  const map = MAPS[room.mapId];
  const worldHit = raycastMap(map, ox, oy, oz, dx, dy, dz, 110);
  let maxDist = worldHit ? worldHit.distance : 110;
  let hitPoint: [number, number, number] = worldHit
    ? worldHit.point
    : [ox + dx * maxDist, oy + dy * maxDist, oz + dz * maxDist];
  let hitSurface: 'world' | 'body' | 'head' | 'none' = worldHit ? 'world' : 'none';
  let hitPlayer: ServerPlayer | null = null;
  let hitHead = false;

  // Check opponent hitboxes (friendly fire disabled for clean skirmishes)
  for (const target of room.players.values()) {
    if (target.id === shooter.id || !target.alive) continue;
    if (target.team === shooter.team) continue;

    const tRightX = Math.cos(target.yaw);
    const tRightZ = -Math.sin(target.yaw);
    const tx = target.x + tRightX * target.lean * LEAN_OFFSET_MAX;
    const tz = target.z + tRightZ * target.lean * LEAN_OFFSET_MAX;
    const tHeadY =
      target.y + EYE_HEIGHT_STAND + (EYE_HEIGHT_CROUCH - EYE_HEIGHT_STAND) * target.crouch - 0.04;
    const tBodyH = 1.48 + (0.98 - 1.48) * target.crouch;

    // Head sphere check first
    const headDist = rayIntersectSphere(ox, oy, oz, dx, dy, dz, tx, tHeadY, tz, 0.175, maxDist);
    if (headDist !== null && headDist < maxDist) {
      maxDist = headDist;
      hitPoint = [ox + dx * maxDist, oy + dy * maxDist, oz + dz * maxDist];
      hitPlayer = target;
      hitHead = true;
      hitSurface = 'head';
      continue;
    }

    // Torso / legs bounding box
    const bodyDist = rayIntersectAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      {
        id: target.id,
        x: tx,
        y: target.y + tBodyH / 2,
        z: tz,
        w: 0.56,
        h: tBodyH,
        d: 0.44,
        material: 'steel',
      },
      maxDist
    );
    if (bodyDist !== null && bodyDist < maxDist) {
      maxDist = bodyDist;
      hitPoint = [ox + dx * maxDist, oy + dy * maxDist, oz + dz * maxDist];
      hitPlayer = target;
      hitHead = false;
      hitSurface = 'body';
    }
  }

  broadcastRoom(room, {
    type: 'weapon:fired',
    shooterId: shooter.id,
    weaponId,
    origin: [ox, oy, oz],
    dir: [dx, dy, dz],
    hitPoint,
    hitSurface,
    hitPlayerId: hitPlayer?.id,
  });

  if (hitPlayer) {
    const damage = Math.round(spec.damage * (hitHead ? spec.headshotMult : 1));
    hitPlayer.health = Math.max(0, hitPlayer.health - damage);

    broadcastRoom(room, {
      type: 'player:hit',
      victimId: hitPlayer.id,
      attackerId: shooter.id,
      damage,
      headshot: hitHead,
      remainingHealth: hitPlayer.health,
      hitDir: [dx, dy, dz],
    });

    if (hitPlayer.health <= 0 && hitPlayer.alive) {
      hitPlayer.alive = false;
      hitPlayer.deaths += 1;
      shooter.kills += 1;

      const entry: KillFeedEntry = {
        id: nextId('kf'),
        killerId: shooter.id,
        killerName: shooter.callsign,
        killerTeam: shooter.team,
        victimId: hitPlayer.id,
        victimName: hitPlayer.callsign,
        victimTeam: hitPlayer.team,
        weaponId,
        headshot: hitHead,
        timestamp: Date.now(),
      };
      broadcastRoom(room, { type: 'player:killed', entry });

      if (room.mode === 'tdm') {
        hitPlayer.respawnAt = Date.now() + 3000;
        if (shooter.team === 'alpha') room.alphaScore += 1;
        else room.bravoScore += 1;
        if (room.alphaScore >= room.winScore || room.bravoScore >= room.winScore) {
          room.phase = 'round_end';
          room.winnerTeam = room.alphaScore >= room.winScore ? 'alpha' : 'bravo';
          room.roundEndAt = Date.now() + 5500;
        }
      } else {
        // Skirmish round elimination check
        let alphaAlive = 0;
        let bravoAlive = 0;
        for (const p of room.players.values()) {
          if (p.alive) {
            if (p.team === 'alpha') alphaAlive++;
            else bravoAlive++;
          }
        }
        if (alphaAlive === 0 || bravoAlive === 0) {
          const winner: Team = alphaAlive > 0 ? 'alpha' : 'bravo';
          if (winner === 'alpha') room.alphaScore += 1;
          else room.bravoScore += 1;
          room.phase = 'round_end';
          room.winnerTeam = winner;
          room.roundEndAt = Date.now() + 4500;
        }
      }
    }
  }
}

function tickRooms(dtSec: number): void {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.players.size === 0) {
      rooms.delete(room.code);
      continue;
    }

    // Complete reloads
    for (const p of room.players.values()) {
      if (p.reloading && now >= p.reloadEndsAt) {
        const spec = WEAPONS[getWeaponForPlayer(p)];
        if (p.reserveMags[p.activeSlot] > 0) {
          p.reserveMags[p.activeSlot] -= 1;
          p.magAmmo[p.activeSlot] = spec.magCapacity;
        }
        p.reloading = false;
        p.reloadEndsAt = 0;
        broadcastRoom(room, {
          type: 'weapon:reloaded',
          playerId: p.id,
          ammo: p.magAmmo[p.activeSlot],
          reserveMags: p.reserveMags[p.activeSlot],
        });
      }

      if (!p.alive && room.mode === 'tdm' && room.phase === 'live' && p.respawnAt > 0 && now >= p.respawnAt) {
        spawnPlayer(room, p);
        broadcastRoom(room, {
          type: 'player:respawned',
          playerId: p.id,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
        });
      }
    }

    // Round timers
    if (room.phase === 'live') {
      const hasAlpha = Array.from(room.players.values()).some((p) => p.team === 'alpha');
      const hasBravo = Array.from(room.players.values()).some((p) => p.team === 'bravo');
      if (hasAlpha && hasBravo) {
        room.roundTimeSec -= dtSec;
        if (room.roundTimeSec <= 0) {
          room.roundTimeSec = 0;
          room.phase = 'round_end';
          room.winnerTeam =
            room.alphaScore > room.bravoScore
              ? 'alpha'
              : room.bravoScore > room.alphaScore
                ? 'bravo'
                : null;
          room.roundEndAt = now + 4500;
        }
      }
    } else if (room.phase === 'round_end' && now >= room.roundEndAt) {
      if (room.mode === 'tdm') {
        room.alphaScore = 0;
        room.bravoScore = 0;
      }
      startNewRound(room);
    }

    broadcastRoom(room, { type: 'world:snapshot', room: toRoomSnapshot(room) });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, players: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = nextId('op');
    const player: ServerPlayer = {
      id: clientId,
      ws,
      roomCode: null,
      callsign: 'Operator',
      team: 'alpha',
      primaryWeapon: 'mk18',
      activeSlot: 'primary',
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      lean: 0,
      crouch: 0,
      stance: 'tactical',
      ads: false,
      canted: false,
      flashlightOn: false,
      laserOn: false,
      reloading: false,
      reloadEndsAt: 0,
      health: 100,
      alive: true,
      respawnAt: 0,
      magAmmo: { primary: 30, secondary: 17 },
      reserveMags: { primary: 4, secondary: 3 },
      lastShotAt: 0,
      kills: 0,
      deaths: 0,
      seq: 0,
    };
    clients.set(clientId, player);

    send(ws, { type: 'connected', clientId, rooms: getRoomSummaries() });

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'lobby:list': {
          send(ws, { type: 'lobby:rooms', rooms: getRoomSummaries() });
          break;
        }
        case 'room:create': {
          leaveCurrentRoom(player);
          const code = generateRoomCode();
          const mapId = sanitizeMapId(msg.mapId);
          const mode: GameMode = msg.mode === 'skirmish' ? 'skirmish' : 'tdm';
          player.callsign = sanitizeCallsign(msg.callsign);
          player.primaryWeapon = sanitizePrimary(msg.primaryWeapon);
          player.team = msg.team === 'bravo' ? 'bravo' : 'alpha';
          player.kills = 0;
          player.deaths = 0;
          player.activeSlot = 'primary';

          const room: ServerRoom = {
            code,
            hostId: player.id,
            mapId,
            mode,
            phase: 'live',
            roundNumber: 1,
            roundTimeSec: mode === 'skirmish' ? ROUND_TIME_SKIRMISH : ROUND_TIME_TDM,
            roundEndAt: 0,
            alphaScore: 0,
            bravoScore: 0,
            winScore: mode === 'skirmish' ? 7 : 20,
            winnerTeam: null,
            players: new Map([[player.id, player]]),
            spawnCounter: { alpha: 0, bravo: 0 },
          };
          rooms.set(code, room);
          player.roomCode = code;
          spawnPlayer(room, player);

          send(ws, { type: 'room:joined', room: toRoomSnapshot(room), youId: player.id });
          broadcastLobbyList();
          break;
        }
        case 'room:join': {
          const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
          const room = rooms.get(code);
          if (!room) {
            send(ws, { type: 'room:error', message: `Room "${code}" not found.` });
            return;
          }
          if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
            send(ws, { type: 'room:error', message: 'Room is full.' });
            return;
          }
          leaveCurrentRoom(player);
          player.callsign = sanitizeCallsign(msg.callsign);
          player.primaryWeapon = sanitizePrimary(msg.primaryWeapon);
          player.team = chooseBalancedTeam(room, msg.team);
          player.kills = 0;
          player.deaths = 0;
          player.activeSlot = 'primary';
          room.players.set(player.id, player);
          player.roomCode = code;
          spawnPlayer(room, player);

          send(ws, { type: 'room:joined', room: toRoomSnapshot(room), youId: player.id });
          broadcastRoom(room, { type: 'room:notice', message: `${player.callsign} joined ${player.team.toUpperCase()}` }, player.id);
          broadcastRoom(room, { type: 'world:snapshot', room: toRoomSnapshot(room) });
          broadcastLobbyList();
          break;
        }
        case 'room:leave': {
          leaveCurrentRoom(player);
          send(ws, { type: 'lobby:rooms', rooms: getRoomSummaries() });
          break;
        }
        case 'room:config': {
          if (!player.roomCode) return;
          const room = rooms.get(player.roomCode);
          if (!room || room.hostId !== player.id) return;
          if (msg.mapId) room.mapId = sanitizeMapId(msg.mapId);
          if (msg.mode) room.mode = msg.mode === 'skirmish' ? 'skirmish' : 'tdm';
          room.alphaScore = 0;
          room.bravoScore = 0;
          room.winScore = room.mode === 'skirmish' ? 7 : 20;
          room.roundNumber = 0;
          startNewRound(room);
          broadcastRoom(room, {
            type: 'room:notice',
            message: `Switched to ${MAPS[room.mapId].name} (${room.mode.toUpperCase()})`,
          });
          broadcastRoom(room, { type: 'world:snapshot', room: toRoomSnapshot(room) });
          broadcastLobbyList();
          break;
        }
        case 'player:team': {
          if (!player.roomCode) return;
          const room = rooms.get(player.roomCode);
          if (!room) return;
          const newTeam: Team = msg.team === 'bravo' ? 'bravo' : 'alpha';
          if (newTeam !== player.team) {
            player.team = newTeam;
            spawnPlayer(room, player);
            broadcastRoom(room, {
              type: 'player:respawned',
              playerId: player.id,
              x: player.x,
              y: player.y,
              z: player.z,
              yaw: player.yaw,
            });
          }
          break;
        }
        case 'player:loadout': {
          const next = sanitizePrimary(msg.primaryWeapon);
          player.primaryWeapon = next;
          player.magAmmo.primary = WEAPONS[next].magCapacity;
          player.reserveMags.primary = WEAPONS[next].reserveMags;
          player.reloading = false;
          player.reloadEndsAt = 0;
          break;
        }
        case 'player:input': {
          if (!player.roomCode || !player.alive) return;
          const room = rooms.get(player.roomCode);
          if (!room) return;
          const map = MAPS[room.mapId];
          const crouch = clamp(Number(msg.crouch) || 0, 0, 1);
          const height = 1.78 + (1.18 - 1.78) * crouch;
          const resolved = resolvePlayerCollisions(
            map,
            {
              x: Number.isFinite(msg.x) ? msg.x : player.x,
              y: Number.isFinite(msg.y) ? clamp(msg.y, 0, 1.5) : player.y,
              z: Number.isFinite(msg.z) ? msg.z : player.z,
            },
            0.34,
            height
          );
          player.x = resolved.x;
          player.y = resolved.y;
          player.z = resolved.z;
          player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
          player.pitch = Number.isFinite(msg.pitch) ? clamp(msg.pitch, -1.48, 1.48) : player.pitch;
          player.lean = clamp(Number(msg.lean) || 0, -1, 1);
          player.crouch = crouch;
          player.stance =
            msg.stance === 'low_ready' || msg.stance === 'high_ready' ? msg.stance : 'tactical';
          player.ads = Boolean(msg.ads);
          player.canted = Boolean(msg.canted);
          if (msg.activeSlot === 'primary' || msg.activeSlot === 'secondary') {
            if (player.activeSlot !== msg.activeSlot) {
              player.activeSlot = msg.activeSlot;
              player.reloading = false;
              player.reloadEndsAt = 0;
            }
          }
          player.flashlightOn = Boolean(msg.flashlightOn);
          player.laserOn = Boolean(msg.laserOn);
          player.seq = Number(msg.seq) || player.seq;
          break;
        }
        case 'weapon:fire': {
          if (!player.roomCode) return;
          const room = rooms.get(player.roomCode);
          if (!room) return;
          handleFire(room, player, msg);
          break;
        }
        case 'weapon:reload': {
          if (!player.roomCode || !player.alive || player.reloading) return;
          const spec = WEAPONS[getWeaponForPlayer(player)];
          if (
            player.reserveMags[player.activeSlot] <= 0 ||
            player.magAmmo[player.activeSlot] >= spec.magCapacity
          ) {
            return;
          }
          player.reloading = true;
          player.reloadEndsAt = Date.now() + spec.reloadTimeSec * 1000;
          break;
        }
        case 'player:respawn_request': {
          if (!player.roomCode) return;
          const room = rooms.get(player.roomCode);
          if (!room) return;
          if (!player.alive && room.mode === 'tdm') {
            spawnPlayer(room, player);
            broadcastRoom(room, {
              type: 'player:respawned',
              playerId: player.id,
              x: player.x,
              y: player.y,
              z: player.z,
              yaw: player.yaw,
            });
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(player);
      clients.delete(clientId);
    });
  });

  // 20 Hz server simulation loop
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    tickRooms(dt);
  }, SNAPSHOT_INTERVAL_MS);

  // Mount Vite middleware in dev, static dist in prod
  const isProd = process.env.NODE_ENV === 'production' || !fs.existsSync(path.join(__dirname, 'vite.config.ts'));
  if (!isProd && process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Breachline server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Breachline server:', err);
  process.exit(1);
});
