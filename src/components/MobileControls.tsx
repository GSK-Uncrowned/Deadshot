import { useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  Flashlight,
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
  onToggleCanted: () => void;
  onToggleFlashlight: () => void;
  onToggleLaser: () => void;
  onToggleNvg: () => void;
  onToggleGyro: () => void;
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
  onToggleCanted,
  onToggleFlashlight,
  onToggleLaser,
  onToggleNvg,
  onToggleGyro,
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

  // Virtual move joystick state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; sprinting: boolean }>({
    x: 0,
    y: 0,
    sprinting: false,
  });

  // Full-screen look surface state
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Dual claw fire triggers (both support hold + drag-to-aim independently)
  const rightFirePointerId = useRef<number | null>(null);
  const rightFireLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const leftFirePointerId = useRef<number | null>(null);
  const leftFireLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rightFireHeld, setRightFireHeld] = useState(false);
  const [leftFireHeld, setLeftFireHeld] = useState(false);

  const syncFireState = (rightActive: boolean, leftActive: boolean) => {
    onFire(rightActive || leftActive);
  };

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

  const handleRightFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (rightFirePointerId.current !== null) return;
    rightFirePointerId.current = e.pointerId;
    rightFireLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setRightFireHeld(true);
    syncFireState(true, leftFirePointerId.current !== null);
  };

  const handleRightFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (rightFirePointerId.current !== e.pointerId) return;
    const dx = e.clientX - rightFireLast.current.x;
    const dy = e.clientY - rightFireLast.current.y;
    rightFireLast.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      onLook(dx, dy);
    }
  };

  const handleRightFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (rightFirePointerId.current !== e.pointerId) return;
    rightFirePointerId.current = null;
    setRightFireHeld(false);
    syncFireState(false, leftFirePointerId.current !== null);
  };

  const handleLeftFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (leftFirePointerId.current !== null) return;
    leftFirePointerId.current = e.pointerId;
    leftFireLast.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    setLeftFireHeld(true);
    syncFireState(rightFirePointerId.current !== null, true);
  };

  const handleLeftFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (leftFirePointerId.current !== e.pointerId) return;
    const dx = e.clientX - leftFireLast.current.x;
    const dy = e.clientY - leftFireLast.current.y;
    leftFireLast.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      onLook(dx, dy);
    }
  };

  const handleLeftFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (leftFirePointerId.current !== e.pointerId) return;
    leftFirePointerId.current = null;
    setLeftFireHeld(false);
    syncFireState(rightFirePointerId.current !== null, false);
  };

  const btnBase =
    'flex items-center justify-center border text-[#eceae4] transition-colors touch-none select-none active:scale-95';
  const btnStyle = (active: boolean) => ({
    backgroundColor: active ? 'rgba(212, 161, 76, 0.28)' : 'rgba(12, 14, 16, 0.56)',
    borderColor: active ? '#d4a14c' : 'rgba(255, 255, 255, 0.2)',
    color: active ? '#f3cf85' : '#eceae4',
  });

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden touch-none select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Full-screen drag-to-look surface behind buttons */}
      {hud.alive && (
        <div
          className="pointer-events-auto absolute inset-0 touch-none"
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
        />
      )}

      {/* Compact top-left utility strip (Menu, Score/Reset, Attachments, Gyro, Weapon) */}
      <div className="pointer-events-auto absolute top-0 left-0 pt-safe pl-safe p-2 sm:p-3 flex flex-wrap items-center gap-1.5 max-w-[78vw]">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onPause();
          }}
          className={`${btnBase} h-9 w-9`}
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
            className={`${btnBase} h-9 px-2.5 text-[10px] font-mono-tabular font-semibold`}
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
            className={`${btnBase} h-9 w-9`}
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
                onToggleGyro();
              }}
              className={`${btnBase} h-9 px-2 gap-1 text-[10px] font-mono-tabular font-semibold`}
              style={btnStyle(hud.gyroEnabled)}
              aria-label="Toggle Gyroscope"
            >
              <Compass className="w-3.5 h-3.5" />
              GYRO
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleFlashlight();
              }}
              className={`${btnBase} h-9 w-9`}
              style={btnStyle(hud.flashlightOn)}
              aria-label="Flashlight"
            >
              <Flashlight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleLaser();
              }}
              className={`${btnBase} h-9 w-9`}
              style={btnStyle(hud.laserOn)}
              aria-label="Laser"
            >
              <Zap className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleNvg();
              }}
              className={`${btnBase} h-9 w-9`}
              style={btnStyle(hud.nvgOn)}
              aria-label="Night Vision"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSwapWeapon();
              }}
              className={`${btnBase} h-9 px-2.5 text-[10px] font-mono-tabular font-semibold`}
              style={btnStyle(hud.activeSlot === 'secondary')}
            >
              {hud.activeSlot === 'primary' ? 'G19X' : 'PRI'}
            </button>
            {spec.allowModeToggle && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleFireMode();
                }}
                className={`${btnBase} h-9 px-2 text-[10px] font-mono-tabular font-semibold`}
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
              className={`${btnBase} h-9 px-2 gap-1 text-[10px] font-mono-tabular font-semibold`}
              style={btnStyle(hud.checkMagActive)}
            >
              <SlidersHorizontal className="w-3 h-3" />
              MAG
            </button>
          </>
        )}
      </div>

      {/* Upper-right-middle primary claw fire button (not corner, right index zone) */}
      {hud.alive && (
        <button
          type="button"
          onPointerDown={handleRightFireDown}
          onPointerMove={handleRightFireMove}
          onPointerUp={handleRightFireUp}
          onPointerCancel={handleRightFireUp}
          className="pointer-events-auto absolute top-[17%] right-[16%] sm:right-[18%] flex items-center justify-center rounded-full border-2 touch-none select-none active:scale-95 h-[74px] w-[74px]"
          style={{
            backgroundColor: rightFireHeld
              ? 'rgba(212, 161, 76, 0.54)'
              : 'rgba(212, 161, 76, 0.24)',
            borderColor: '#d4a14c',
            color: '#eceae4',
          }}
          aria-label="Fire"
        >
          <Crosshair className="w-7 h-7" />
        </button>
      )}

      {/* Upper-left secondary claw fire button (CODM/PUBG style) */}
      {hud.alive && (
        <button
          type="button"
          onPointerDown={handleLeftFireDown}
          onPointerMove={handleLeftFireMove}
          onPointerUp={handleLeftFireUp}
          onPointerCancel={handleLeftFireUp}
          className="pointer-events-auto absolute top-[24%] left-[12%] sm:left-[14%] flex items-center justify-center rounded-full border-2 touch-none select-none active:scale-95 h-[66px] w-[66px]"
          style={{
            backgroundColor: leftFireHeld
              ? 'rgba(212, 161, 76, 0.54)'
              : 'rgba(212, 161, 76, 0.20)',
            borderColor: 'rgba(212, 161, 76, 0.85)',
            color: '#eceae4',
          }}
          aria-label="Left Fire"
        >
          <Crosshair className="w-6 h-6" />
        </button>
      )}

      {/* Bottom-left thumb zone: Q/E lean + virtual move joystick */}
      {hud.alive && (
        <div className="pointer-events-none absolute bottom-0 left-0 pb-safe pl-safe p-3.5 sm:p-5 flex flex-col items-center gap-2.5">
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
            className="pointer-events-auto relative w-[120px] h-[120px] rounded-full border flex items-center justify-center touch-none"
            style={{
              backgroundColor: 'rgba(12, 14, 16, 0.34)',
              borderColor: joyKnob.sprinting ? 'rgba(212, 161, 76, 0.7)' : 'rgba(255, 255, 255, 0.2)',
            }}
          >
            <div
              className="w-11 h-11 rounded-full border pointer-events-none"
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

      {/* Bottom-right thumb cluster: ADS, Reload, Crouch, Jump, 45° Canted */}
      {hud.alive && (
        <div className="pointer-events-none absolute bottom-0 right-0 pb-safe pr-safe p-3.5 sm:p-5 flex flex-col items-end gap-2.5">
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
                onJump();
              }}
              className={`${btnBase} h-12 w-12 rounded-full`}
              style={btnStyle(false)}
              aria-label="Jump"
            >
              <MoveUp className="w-4 h-4" />
            </button>
          </div>

          <div className="pointer-events-auto flex items-end gap-2.5">
            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onReload();
                }}
                className={`${btnBase} h-12 w-12 rounded-full`}
                style={btnStyle(hud.reloading)}
                aria-label="Reload"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleCrouch();
                }}
                className={`${btnBase} h-12 w-12 rounded-full`}
                style={btnStyle(hud.crouching)}
                aria-label="Crouch"
              >
                <Shield className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleAds();
              }}
              className={`${btnBase} h-[72px] w-[72px] rounded-full border-2`}
              style={btnStyle(hud.ads)}
              aria-label="Aim"
            >
              <Target className="w-7 h-7" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
