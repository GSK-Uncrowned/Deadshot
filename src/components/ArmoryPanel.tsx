import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { PRIMARY_WEAPON_IDS, SIDEARM_ID, WEAPONS, type PrimaryWeaponId, type WeaponId } from '../shared/weapons.ts';

interface ArmoryPanelProps {
  inspectId: WeaponId;
  selectedPrimary: PrimaryWeaponId;
  onInspect: (id: WeaponId) => void;
  onSelectPrimary: (id: PrimaryWeaponId) => void;
  onDeployClick: () => void;
}

const ALL_IDS: WeaponId[] = [...PRIMARY_WEAPON_IDS, SIDEARM_ID];

export function ArmoryPanel({
  inspectId,
  selectedPrimary,
  onInspect,
  onSelectPrimary,
  onDeployClick,
}: ArmoryPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const spec = WEAPONS[inspectId];
  const isEquipped = spec.slot === 'secondary' || selectedPrimary === inspectId;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col items-center px-3 sm:px-4 pb-3 sm:pb-5 pb-safe">
      {/* Subtle drag hint above bottom dock */}
      <div className="mb-2 flex items-center gap-3 pointer-events-auto">
        <span className="text-[11px] text-[#a5aab2] tracking-wide">
          Drag to orbit · Pinch or scroll to zoom
        </span>
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 px-2.5 py-1 text-[11px] text-[#eceae4] border border-white/15 hover:border-white/35 transition-colors cursor-pointer"
          style={{ backgroundColor: 'rgba(16, 19, 23, 0.85)' }}
        >
          {collapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          {collapsed ? 'Show Armory' : 'Hide Panel'}
        </button>
      </div>

      {!collapsed && (
        <div
          className="pointer-events-auto w-full max-w-[980px] border border-white/10"
          style={{ backgroundColor: 'rgba(14, 17, 21, 0.9)' }}
        >
          {/* Active weapon specification bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4 px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-b border-white/10">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h2 className="font-display text-2xl font-semibold text-[#eceae4] leading-none">
                  {spec.name}
                </h2>
                <span className="text-xs text-[#8c929a]">
                  {spec.caliber}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {spec.opticName}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {spec.finishTag}
                </span>
              </div>
              <p className="text-xs text-[#aeb4bc] mt-1">
                {spec.partsSummary.slice(0, 4).join(' · ')}
              </p>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="hidden sm:flex items-center gap-4 text-xs font-mono-tabular">
                <div>
                  <div className="text-[10px] text-[#8c929a]">RPM</div>
                  <div className="text-[#eceae4]">{spec.rpm}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8c929a]">M/S</div>
                  <div className="text-[#eceae4]">{spec.muzzleVelocityMs}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8c929a]">KG</div>
                  <div className="text-[#eceae4]">{spec.weightKg.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8c929a]">ERGO</div>
                  <div className="text-[#eceae4]">{spec.ergo}</div>
                </div>
              </div>

              {spec.slot === 'primary' && !isEquipped ? (
                <button
                  onClick={() => onSelectPrimary(spec.id as PrimaryWeaponId)}
                  className="px-4 py-2 text-xs font-semibold border border-[#d4a14c] text-[#d4a14c] hover:bg-[#d4a14c] hover:text-[#0c0e10] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Equip Build
                </button>
              ) : (
                <button
                  onClick={onDeployClick}
                  className="px-4 py-2 text-xs font-semibold bg-[#d4a14c] text-[#0c0e10] hover:bg-[#e1b160] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Play Match
                </button>
              )}
            </div>
          </div>

          {/* Horizontal build switcher tabs */}
          <div className="grid grid-cols-3 md:grid-cols-6 divide-x divide-y md:divide-y-0 divide-white/10">
            {ALL_IDS.map((id) => {
              const w = WEAPONS[id];
              const viewing = inspectId === id;
              const equipped = id === selectedPrimary || id === SIDEARM_ID;
              return (
                <button
                  key={id}
                  onClick={() => {
                    onInspect(id);
                    if (w.slot === 'primary') {
                      onSelectPrimary(id as PrimaryWeaponId);
                    }
                  }}
                  className={`text-left px-2.5 sm:px-3.5 py-2 sm:py-2.5 transition-colors cursor-pointer ${
                    viewing ? 'bg-[#1d1c17]' : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-sm font-semibold text-[#eceae4] truncate">
                      {w.shortName}
                    </span>
                    {equipped && w.slot === 'primary' && (
                      <span className="text-[10px] text-[#d4a14c] shrink-0">Active</span>
                    )}
                    {w.slot === 'secondary' && (
                      <span className="text-[10px] text-[#8c929a] shrink-0">Side</span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#8c929a] truncate mt-0.5">{w.platform}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
