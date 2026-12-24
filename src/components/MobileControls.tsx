import { useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Flashlight,
  Layers,
  Menu,
  MoveUp,
  RotateCw,
  Shield,
  SlidersHorizontal,
  Target,
  Users,
  Zap,
} from 'lucide-react';
import type { MatchHudState } from '../game/engine.ts';
import { WEAPONS } from '../shared/weapons.ts';

interface MobileControlsProps {
  hud: MatchHudState;
  onMove: (x: number, y: number, sprint: boolean) => void;
  onLook: (dx: number, dy: number) => void;
  onFire: (held: boolean) => void;
  onToggleAds: () => void;
  onToggleLean: (dir: -1 | 1) => void;
  onToggleCrouch: () => void;
  onCycleStance: () => void;
  onToggleCanted: () => void;
  onToggleFlashlight: () => void;
  onToggleLaser: () => void;
  onToggleNvg: () => void;
  onToggleFireMode: () => void;
  onReload: () => void;
  onCheckMag: () => void;
  onSwapWeapon: () => void;
  onJump: () => void;
  onPause: () => void;
  onToggleScoreboard: () => void;
  onResetTargets?: () => void;
}

const JOY_RADIUS = 44;

export function MobileControls({
  hud,
  onMove,
  onLook,
  onFire,
  onToggleAds,
  onToggleLean,
  onToggleCrouch,
  onCycleStance,
  onToggleCanted,
  onToggleFlashlight,
  onToggleLaser,
  onToggleNvg,
  onToggleFireMode,
  onReload,
  onCheckMag,
  onSwapWeapon,
  onJump,
  onPause,
  onToggleScoreboard,
  onResetTargets,
}: MobileControlsProps) {
  const spec = WEAPONS[hud.weaponId];

  // Virtual joystick state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; sprinting: boolean }>({
    x: 0,
    y: 0,
    sprinting: false,
  });

  // Right-side look surface state
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Fire button supports simultaneous hold + drag-to-aim
  const firePointerId = useRef<number | null>(null);
  const fireLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [fireHeld, setFireHeld] = useState(false);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    const rect = joyBaseRef.current?.getBoundingClientRect();
    if (!rect) return;
    joyPointerId.current = e.pointerId;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, JOY_RADIUS);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;
    const nx = kx / JOY_RADIUS;
    const ny = -ky / JOY_RADIUS;
    const sprinting = dist >= JOY_RADIUS * 0.88 && ny > 0.55;
    setJoyKnob({ x: kx, y: ky, sprinting });
    onMove(nx, ny, sprinting);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0, sprinting: false });
    onMove(0, 0, false);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (firePointerId.current !== null) return;
    firePointerId.current = e.pointerId;
    fireLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setFireHeld(true);
    onFire(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    const dx = e.clientX - fireLast.current.x;
    const dy = e.clientY - fireLast.current.y;
    fireLast.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      onLook(dx, dy);
    }
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    firePointerId.current = null;
    setFireHeld(false);
    onFire(false);
  };

  const btnBase =
    'flex items-center justify-center border text-[#eceae4] transition-colors touch-none select-none active:scale-95';
  const btnStyle = (active: boolean) => ({
    backgroundColor: active ? 'rgba(212, 161, 76, 0.28)' : 'rgba(12, 14, 16, 0.56)',
    borderColor: active ? '#d4a14c' : 'rgba(255, 255, 255, 0.2)',
    color: active ? '#f3cf85' : '#eceae4',
  });

  const stanceLabel =
    hud.stance === 'low_ready' ? 'LOW' : hud.stance === 'high_ready' ? 'HIGH' : 'TAC';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden touch-none select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full-screen drag-to-look zone behind buttons (excluding left joystick corner) */}
      {hud.alive && (
        <div
          className="pointer-events-auto absolute inset-0 touch-none"
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
        />
      )}

      {/* Top-left Menu, Score & compact tactical attachment strip */}
      <div className="pointer-events-auto absolute top-0 left-0 pt-safe pl-safe p-2.5 sm:p-3.5 flex flex-col gap-2 max-w-[66vw]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onPause();
            }}
            className={`${btnBase} h-10 w-10`}
            style={btnStyle(false)}
            aria-label="Menu"
          >
            <Menu className="w-4 h-4" />
          </button>
          {hud.soloMode ? (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onResetTargets?.();
              }}
              className={`${btnBase} h-10 px-2.5 text-[10px] font-mono-tabular font-semibold`}
              style={btnStyle(false)}
              aria-label="Reset Targets"
            >
              RST
            </button>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleScoreboard();
              }}
              className={`${btnBase} h-10 w-10`}
              style={btnStyle(false)}
              aria-label="Scoreboard"
            >
              <Users className="w-4 h-4" />
            </button>
          )}
          {hud.alive && (
            <>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleFlashlight();
                }}
                className={`${btnBase} h-10 w-10`}
                style={btnStyle(hud.flashlightOn)}
                aria-label="Flashlight"
              >
                <Flashlight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleLaser();
                }}
                className={`${btnBase} h-10 w-10`}
                style={btnStyle(hud.laserOn)}
                aria-label="Laser"
              >
                <Zap className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleNvg();
                }}
                className={`${btnBase} h-10 w-10`}
                style={btnStyle(hud.nvgOn)}
                aria-label="Night Vision"
              >
                <Eye className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {hud.alive && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSwapWeapon();
              }}
              className={`${btnBase} h-9 px-2.5 text-[11px] font-mono-tabular font-semibold`}
              style={btnStyle(hud.activeSlot === 'secondary')}
            >
              {hud.activeSlot === 'primary' ? 'G19X' : 'PRI'}
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onCycleStance();
              }}
              className={`${btnBase} h-9 px-2.5 gap-1 text-[10px] font-mono-tabular font-semibold`}
              style={btnStyle(hud.stance !== 'tactical')}
            >
              <Layers className="w-3 h-3" />
              {stanceLabel}
            </button>
            {spec.allowModeToggle && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleFireMode();
                }}
                className={`${btnBase} h-9 px-2.5 text-[10px] font-mono-tabular font-semibold`}
                style={btnStyle(hud.fireMode === 'semi')}
              >
                {hud.fireMode === 'auto' ? 'AUTO' : 'SEMI'}
              </button>
            )}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onCheckMag();
              }}
              className={`${btnBase} h-9 px-2.5 gap-1 text-[10px] font-mono-tabular font-semibold`}
              style={btnStyle(hud.checkMagActive)}
            >
              <SlidersHorizontal className="w-3 h-3" />
              MAG
            </button>
          </div>
        )}
      </div>

      {/* Left thumb zone: Lean L/R + Virtual Move Joystick */}
      {hud.alive && (
        <div className="pointer-events-none absolute bottom-0 left-0 pb-safe pl-safe p-4 sm:p-5 flex flex-col items-center gap-3">
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleLean(-1);
              }}
              className={`${btnBase} h-11 w-12 text-xs font-mono-tabular font-semibold`}
              style={btnStyle(hud.leanDir === -1)}
              aria-label="Lean Left"
            >
              Q
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleLean(1);
              }}
              className={`${btnBase} h-11 w-12 text-xs font-mono-tabular font-semibold`}
              style={btnStyle(hud.leanDir === 1)}
              aria-label="Lean Right"
            >
              E
            </button>
          </div>

          <div
            ref={joyBaseRef}
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className="pointer-events-auto relative w-[124px] h-[124px] rounded-full border flex items-center justify-center touch-none"
            style={{
              backgroundColor: 'rgba(12, 14, 16, 0.34)',
              borderColor: joyKnob.sprinting ? 'rgba(212, 161, 76, 0.7)' : 'rgba(255, 255, 255, 0.2)',
            }}
          >
            <div
              className="w-12 h-12 rounded-full border pointer-events-none"
              style={{
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                backgroundColor: joyKnob.sprinting
                  ? 'rgba(212, 161, 76, 0.5)'
                  : 'rgba(236, 234, 228, 0.28)',
                borderColor: joyKnob.sprinting ? '#d4a14c' : 'rgba(255, 255, 255, 0.45)',
              }}
            />
          </div>
        </div>
      )}

      {/* Right thumb zone: Fire, ADS, Reload, Crouch, Jump, Canted */}
      {hud.alive && (
        <div className="pointer-events-none absolute bottom-0 right-0 pb-safe pr-safe p-4 sm:p-5 flex flex-col items-end gap-2.5">
          {/* Upper utility row */}
          <div className="pointer-events-auto flex items-center gap-2">
            {spec.hasCanted && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleCanted();
                }}
                className={`${btnBase} h-11 px-3 text-[11px] font-mono-tabular font-semibold`}
                style={btnStyle(hud.canted)}
                aria-label="Canted Sight"
              >
                45°
              </button>
            )}
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleCrouch();
              }}
              className={`${btnBase} h-12 w-12`}
              style={btnStyle(hud.crouching)}
              aria-label="Crouch"
            >
              <Shield className="w-4 h-4" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onJump();
              }}
              className={`${btnBase} h-12 w-12`}
              style={btnStyle(false)}
              aria-label="Jump"
            >
              <MoveUp className="w-4 h-4" />
            </button>
          </div>

          {/* Primary combat cluster */}
          <div className="pointer-events-auto flex items-end gap-2.5">
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onReload();
                }}
                className={`${btnBase} h-12 w-14`}
                style={btnStyle(hud.reloading)}
                aria-label="Reload"
              >
                <RotateCw className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleAds();
                }}
                className={`${btnBase} h-14 w-14`}
                style={btnStyle(hud.ads)}
                aria-label="Aim"
              >
                <Target className="w-6 h-6" />
              </button>
            </div>

            <button
              type="button"
              onPointerDown={handleFireDown}
              onPointerMove={handleFireMove}
              onPointerUp={handleFireUp}
              onPointerCancel={handleFireUp}
              className="flex items-center justify-center rounded-full border-2 touch-none select-none active:scale-95 h-[84px] w-[84px]"
              style={{
                backgroundColor: fireHeld
                  ? 'rgba(212, 161, 76, 0.52)'
                  : 'rgba(212, 161, 76, 0.24)',
                borderColor: '#d4a14c',
                color: '#eceae4',
              }}
              aria-label="Fire"
            >
              <Crosshair className="w-8 h-8" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
