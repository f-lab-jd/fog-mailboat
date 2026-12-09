import React from "react";
import {
  DOCKS,
  getHalfDocks,
  type DockIndex,
  type RoundPhase,
  type SonarAxis,
} from "../lib/game";

interface HarborChartProps {
  mailbags: readonly [number, number, number, number];
  phase: RoundPhase;
  sonarAxis: SonarAxis;
  decryptedClue: boolean | null;
  selectedDocks: DockIndex[];
  revealedFogDock: DockIndex | null;
  hitFog: boolean | null;
  onToggleDock: (dock: DockIndex) => void;
}

const CENTER_X = 300;
const CENTER_Y = 220;

export const HarborChart: React.FC<HarborChartProps> = ({
  mailbags,
  phase,
  sonarAxis,
  decryptedClue,
  selectedDocks,
  revealedFogDock,
  hitFog,
  onToggleDock,
}) => {
  const halfInfo =
    decryptedClue !== null && sonarAxis !== 2 ? getHalfDocks(sonarAxis, decryptedClue) : null;

  const isInteractive = phase === "planning";

  // Build route curve from central harbor mooring -> Stop 1 -> Stop 2
  const stop1 = selectedDocks[0] !== undefined ? DOCKS[selectedDocks[0]] : null;
  const stop2 = selectedDocks[1] !== undefined ? DOCKS[selectedDocks[1]] : null;

  const routeStroke =
    phase === "revealed"
      ? hitFog
        ? "#e05a47"
        : "#34d399"
      : "#eab654";

  const showNorthFogMask =
    phase !== "revealed" &&
    halfInfo !== null &&
    sonarAxis === 0 &&
    decryptedClue === true;
  const showSouthFogMask =
    phase !== "revealed" &&
    halfInfo !== null &&
    sonarAxis === 0 &&
    decryptedClue === false;
  const showWestFogMask =
    phase !== "revealed" &&
    halfInfo !== null &&
    sonarAxis === 1 &&
    decryptedClue === true;
  const showEastFogMask =
    phase !== "revealed" &&
    halfInfo !== null &&
    sonarAxis === 1 &&
    decryptedClue === false;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#2a4359]/80 bg-[#0a1826] shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
      {/* Subtle top chart frame header */}
      <div className="flex items-center justify-between border-b border-[#1d3448] bg-[#0c1d2d]/90 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-mono-code tracking-wider text-[#9db6cc]">
          <span className="inline-block h-2 w-2 rounded-full bg-[#38bdf8] shadow-[0_0_8px_#38bdf8]" />
          <span>CHART NO. 04 · OUTER FOG HARBOR</span>
        </div>
        <div className="flex items-center gap-3 font-mono-code text-[11px] text-[#8ba5bc]">
          <span>54°12&apos;N 008°31&apos;E</span>
          <span className="hidden sm:inline text-[#d9a441]">
            {phase === "idle" && "SELECT SONAR AXIS"}
            {phase === "clue_sealed" && "1-BIT CLUE SEALED"}
            {phase === "planning" && "PLOT 2-DOCK ROUTE"}
            {phase === "committed" && "ROUTE LOCKED · AWAITING KMS"}
            {phase === "revealed" && (hitFog ? "FOG TURNBACK" : "MAIL DELIVERED")}
          </span>
        </div>
      </div>

      {/* Interactive SVG Nautical Harbor Canvas */}
      <div className="relative w-full">
        <svg
          viewBox="0 0 600 440"
          className="block h-auto w-full select-none"
          role="img"
          aria-label="Fog Mailboat interactive harbor chart with NW, NE, SW, and SE docks"
        >
          <defs>
            <radialGradient id="seaDepth" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#122b40" />
              <stop offset="60%" stopColor="#0b1b2a" />
              <stop offset="100%" stopColor="#07111b" />
            </radialGradient>

            <linearGradient id="fogMist" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.22" />
              <stop offset="50%" stopColor="#cbd5e1" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#64748b" stopOpacity="0.24" />
            </linearGradient>

            <linearGradient id="clearWater" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.04" />
            </linearGradient>

            <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>

            <pattern id="chartGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#1c354a"
                strokeWidth="0.6"
                strokeOpacity="0.45"
              />
            </pattern>
          </defs>

          {/* Deep Sea Background & Nautical Grid */}
          <rect width="600" height="440" fill="url(#seaDepth)" />
          <rect width="600" height="440" fill="url(#chartGrid)" />

          {/* Bathymetric Depth Rings */}
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r="68"
            fill="none"
            stroke="#24435d"
            strokeWidth="1"
            strokeDasharray="3 5"
          />
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r="142"
            fill="none"
            stroke="#1e3950"
            strokeWidth="1"
          />
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r="215"
            fill="none"
            stroke="#193044"
            strokeWidth="1"
            strokeDasharray="6 6"
          />

          {/* Subtle Diagonal Rhumb Lines */}
          <line
            x1="40"
            y1="40"
            x2="560"
            y2="400"
            stroke="#1c354a"
            strokeWidth="0.7"
            strokeOpacity="0.5"
          />
          <line
            x1="560"
            y1="40"
            x2="40"
            y2="400"
            stroke="#1c354a"
            strokeWidth="0.7"
            strokeOpacity="0.5"
          />

          {/* Half-Chart Fog / Clear Channel Overlays after 1-bit Clue Decryption */}
          {showNorthFogMask && (
            <>
              <rect x="0" y="0" width="600" height="220" fill="url(#fogMist)" />
              <rect x="0" y="220" width="600" height="220" fill="url(#clearWater)" />
              <g className="animate-fog" pointerEvents="none">
                <ellipse cx="160" cy="88" rx="110" ry="38" fill="#cbd5e1" fillOpacity="0.09" />
                <ellipse cx="430" cy="112" rx="125" ry="42" fill="#e2e8f0" fillOpacity="0.08" />
                <ellipse cx="300" cy="52" rx="140" ry="30" fill="#94a3b8" fillOpacity="0.1" />
              </g>
            </>
          )}
          {showSouthFogMask && (
            <>
              <rect x="0" y="220" width="600" height="220" fill="url(#fogMist)" />
              <rect x="0" y="0" width="600" height="220" fill="url(#clearWater)" />
              <g className="animate-fog" pointerEvents="none">
                <ellipse cx="160" cy="345" rx="115" ry="38" fill="#cbd5e1" fillOpacity="0.09" />
                <ellipse cx="440" cy="330" rx="125" ry="42" fill="#e2e8f0" fillOpacity="0.08" />
                <ellipse cx="300" cy="390" rx="145" ry="30" fill="#94a3b8" fillOpacity="0.1" />
              </g>
            </>
          )}
          {showWestFogMask && (
            <>
              <rect x="0" y="0" width="300" height="440" fill="url(#fogMist)" />
              <rect x="300" y="0" width="300" height="440" fill="url(#clearWater)" />
              <g className="animate-fog" pointerEvents="none">
                <ellipse cx="135" cy="120" rx="95" ry="50" fill="#cbd5e1" fillOpacity="0.09" />
                <ellipse cx="155" cy="315" rx="100" ry="52" fill="#e2e8f0" fillOpacity="0.08" />
              </g>
            </>
          )}
          {showEastFogMask && (
            <>
              <rect x="300" y="0" width="300" height="440" fill="url(#fogMist)" />
              <rect x="0" y="0" width="300" height="440" fill="url(#clearWater)" />
              <g className="animate-fog" pointerEvents="none">
                <ellipse cx="465" cy="120" rx="95" ry="50" fill="#cbd5e1" fillOpacity="0.09" />
                <ellipse cx="445" cy="315" rx="100" ry="52" fill="#e2e8f0" fillOpacity="0.08" />
              </g>
            </>
          )}

          {/* Sonar Axis Split Beam (none on a blind leg) */}
          {sonarAxis === 2 ? null : sonarAxis === 0 ? (
            <g>
              <line
                x1="20"
                y1={CENTER_Y}
                x2="580"
                y2={CENTER_Y}
                stroke={decryptedClue !== null ? "#38bdf8" : "#d9a441"}
                strokeWidth="1.6"
                strokeDasharray="7 5"
                strokeOpacity={phase === "revealed" ? 0.25 : 0.75}
              />
              <text
                x="32"
                y={CENTER_Y - 8}
                fill="#7ea3c0"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1.2"
              >
                NORTH SECTOR
              </text>
              <text
                x="32"
                y={CENTER_Y + 16}
                fill="#7ea3c0"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1.2"
              >
                SOUTH SECTOR
              </text>
            </g>
          ) : (
            <g>
              <line
                x1={CENTER_X}
                y1="18"
                x2={CENTER_X}
                y2="422"
                stroke={decryptedClue !== null ? "#38bdf8" : "#d9a441"}
                strokeWidth="1.6"
                strokeDasharray="7 5"
                strokeOpacity={phase === "revealed" ? 0.25 : 0.75}
              />
              <text
                x={CENTER_X - 98}
                y="34"
                fill="#7ea3c0"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1.2"
              >
                WEST SECTOR
              </text>
              <text
                x={CENTER_X + 14}
                y="34"
                fill="#7ea3c0"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1.2"
              >
                EAST SECTOR
              </text>
            </g>
          )}

          {/* Cardinal Compass Ticks */}
          <text
            x={CENTER_X}
            y="16"
            textAnchor="middle"
            fill="#d9a441"
            fontSize="11"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            N
          </text>
          <text
            x={CENTER_X}
            y="434"
            textAnchor="middle"
            fill="#708da6"
            fontSize="11"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            S
          </text>
          <text
            x="14"
            y={CENTER_Y + 4}
            textAnchor="middle"
            fill="#708da6"
            fontSize="11"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            W
          </text>
          <text
            x="586"
            y={CENTER_Y + 4}
            textAnchor="middle"
            fill="#708da6"
            fontSize="11"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            E
          </text>

          {/* Planned / Locked Mailboat Shipping Route */}
          {stop1 && (
            <path
              d={`M ${CENTER_X} ${CENTER_Y} Q ${(CENTER_X + stop1.svgX) / 2} ${
                (CENTER_Y + stop1.svgY) / 2 - 18
              } ${stop1.svgX} ${stop1.svgY}`}
              fill="none"
              stroke={routeStroke}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray="8 6"
              className="animate-route-dash"
              filter="url(#softGlow)"
            />
          )}
          {stop1 && stop2 && (
            <path
              d={`M ${stop1.svgX} ${stop1.svgY} Q ${CENTER_X} ${
                (stop1.svgY + stop2.svgY) / 2 + (stop1.svgY === stop2.svgY ? -24 : 0)
              } ${stop2.svgX} ${stop2.svgY}`}
              fill="none"
              stroke={routeStroke}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray="8 6"
              className="animate-route-dash"
              filter="url(#softGlow)"
            />
          )}

          {/* Central Lighthouse Mooring & Sonar Emitter */}
          <g transform={`translate(${CENTER_X}, ${CENTER_Y})`}>
            {(phase === "clue_sealed" || phase === "planning") && (
              <circle
                r="26"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="1.5"
                className="animate-sonar"
              />
            )}
            <circle
              r="26"
              fill="#0e2234"
              stroke="#d9a441"
              strokeWidth="1.6"
            />
            <circle r="21" fill="none" stroke="#d9a441" strokeOpacity="0.35" strokeWidth="1" />
            {/* Custom Mailboat Hull + Sail SVG */}
            <path
              d="M -10 5 L 10 5 L 7 10 L -7 10 Z"
              fill="#d9a441"
            />
            <path
              d="M -1 -11 L -1 4 L 9 4 Z"
              fill="#f3ede2"
            />
            <path
              d="M -3 -8 L -3 4 L -10 4 Z"
              fill="#38bdf8"
              fillOpacity="0.85"
            />
            <rect
              x="-54"
              y="29"
              width="108"
              height="15"
              rx="4"
              fill="#0a1826"
              fillOpacity="0.88"
            />
            <text
              y="40"
              textAnchor="middle"
              fill="#9db6cc"
              fontSize="9"
              fontFamily="JetBrains Mono, monospace"
              letterSpacing="1"
            >
              MAILBOAT MOORING
            </text>
          </g>

          {/* Four Interactive Harbor Docks */}
          {DOCKS.map((dock) => {
            const bags = mailbags[dock.index];
            const selectionIdx = selectedDocks.indexOf(dock.index);
            const isSelected = selectionIdx !== -1;
            const isInFogHalf = halfInfo ? halfInfo.foggedHalf.includes(dock.index) : false;
            const isInClearHalf = halfInfo ? halfInfo.clearHalf.includes(dock.index) : false;
            const isRevealedFog = phase === "revealed" && revealedFogDock === dock.index;
            const isDeliveredDock =
              phase === "revealed" && isSelected && !hitFog && !isRevealedFog;
            const isCollidedDock = phase === "revealed" && isSelected && isRevealedFog;

            let borderStroke = "#2b4a64";
            let fillBg = "#0f2234";
            if (isCollidedDock) {
              borderStroke = "#ef4444";
              fillBg = "#2b1218";
            } else if (isRevealedFog) {
              borderStroke = "#f97316";
              fillBg = "#271a14";
            } else if (isDeliveredDock) {
              borderStroke = "#34d399";
              fillBg = "#0f2b27";
            } else if (isSelected) {
              borderStroke = "#f2c96b";
              fillBg = "#1c2d3d";
            } else if (isInClearHalf && phase !== "revealed") {
              borderStroke = "#2dd4bf";
              fillBg = "#0d2533";
            } else if (isInFogHalf && phase !== "revealed") {
              borderStroke = "#94a3b8";
              fillBg = "#152331";
            }

            let statusTag = "SEALED";
            let statusColor = "#94a3b8";
            if (phase === "idle") {
              statusTag = "PUBLIC MANIFEST";
              statusColor = "#8fb3cf";
            } else if (phase === "clue_sealed") {
              statusTag = "FOG ENCRYPTED";
              statusColor = "#38bdf8";
            } else if (phase === "planning" || phase === "committed") {
              if (isSelected) {
                statusTag = `STOP #${selectionIdx + 1}`;
                statusColor = "#f2c96b";
              } else if (isInClearHalf) {
                statusTag = "CLEAR · 100% SAFE";
                statusColor = "#2dd4bf";
              } else if (isInFogHalf) {
                statusTag = "FOG HALF · 50% RISK";
                statusColor = "#cbd5e1";
              }
            } else if (phase === "revealed") {
              if (isCollidedDock) {
                statusTag = "FOG HIT · TURNBACK";
                statusColor = "#fca5a5";
              } else if (isRevealedFog) {
                statusTag = "FOG CLOSED (KMS)";
                statusColor = "#fdba74";
              } else if (isDeliveredDock) {
                statusTag = `DELIVERED +${bags}`;
                statusColor = "#6ee7b7";
              } else {
                statusTag = "CLEAR DOCK";
                statusColor = "#64748b";
              }
            }

            return (
              <g
                key={dock.code}
                transform={`translate(${dock.svgX}, ${dock.svgY})`}
                onClick={() => isInteractive && onToggleDock(dock.index)}
                className={isInteractive ? "cursor-pointer" : "cursor-default"}
                role={isInteractive ? "button" : undefined}
                tabIndex={isInteractive ? 0 : undefined}
                aria-label={`${dock.code} ${dock.name}, ${bags} mailbags, ${statusTag}`}
                onKeyDown={(e) => {
                  if (isInteractive && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onToggleDock(dock.index);
                  }
                }}
              >
                {/* Hover / Selected Halo */}
                {(isSelected || isRevealedFog) && (
                  <rect
                    x="-92"
                    y="-54"
                    width="184"
                    height="108"
                    rx="16"
                    fill="none"
                    stroke={borderStroke}
                    strokeOpacity="0.45"
                    strokeWidth="4"
                  />
                )}

                {/* Main Dock Pier Card */}
                <rect
                  x="-88"
                  y="-50"
                  width="176"
                  height="100"
                  rx="13"
                  fill={fillBg}
                  stroke={borderStroke}
                  strokeWidth={isSelected || isRevealedFog ? "2.4" : "1.5"}
                />

                {/* Top Status Pill */}
                <rect
                  x="-76"
                  y="-40"
                  width="152"
                  height="18"
                  rx="5"
                  fill="#08131d"
                  fillOpacity="0.72"
                />
                <text
                  x="0"
                  y="-28"
                  textAnchor="middle"
                  fill={statusColor}
                  fontSize="9"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="0.8"
                >
                  {statusTag}
                </text>

                {/* Dock Code & Name */}
                <text
                  x="-74"
                  y="2"
                  fill="#f5efe6"
                  fontSize="20"
                  fontWeight="700"
                  fontFamily="Fraunces, Georgia, serif"
                >
                  {dock.code}
                </text>
                <text
                  x="-74"
                  y="20"
                  fill="#a6bdd1"
                  fontSize="11"
                  fontWeight="500"
                >
                  {dock.name}
                </text>
                <text
                  x="-74"
                  y="35"
                  fill="#6e8ba4"
                  fontSize="9.5"
                >
                  {dock.subtitle}
                </text>

                {/* Mailbag Count Emblem */}
                <g transform="translate(46, 8)">
                  <rect
                    x="-28"
                    y="-22"
                    width="58"
                    height="50"
                    rx="10"
                    fill={bags >= 5 ? "#2e2413" : "#11283c"}
                    stroke={bags >= 5 ? "#d9a441" : "#2e4e69"}
                    strokeWidth="1.2"
                  />
                  {/* Envelope / Mailbag Icon */}
                  <path
                    d="M -11 -14 L 11 -14 L 11 -2 L -11 -2 Z M -11 -14 L 0 -6 L 11 -14"
                    fill="none"
                    stroke={bags >= 5 ? "#f2c96b" : "#7cc4fa"}
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                  <text
                    x="1"
                    y="19"
                    textAnchor="middle"
                    fill={bags >= 5 ? "#f8d882" : "#e2edf7"}
                    fontSize="20"
                    fontWeight="700"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    {bags}
                  </text>
                </g>

                {/* Revealed Fog Overlay Emblem */}
                {isRevealedFog && (
                  <g transform="translate(72, -40)">
                    <circle r="13" fill="#e05a47" stroke="#fef2f2" strokeWidth="1.5" />
                    <text
                      y="4"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      FOG
                    </text>
                  </g>
                )}

                {/* Stop Order Badge */}
                {isSelected && !isRevealedFog && (
                  <g transform="translate(74, -40)">
                    <circle
                      r="12"
                      fill={isDeliveredDock ? "#10b981" : "#d9a441"}
                      stroke="#08131d"
                      strokeWidth="2"
                    />
                    <text
                      y="4"
                      textAnchor="middle"
                      fill="#08131d"
                      fontSize="11"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {selectionIdx + 1}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
