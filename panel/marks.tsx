import type { ReactNode } from "react";

/** Lucide icons (ISC license, see LICENSE.txt), and a ring in the style of leo1oel's Model usage (MIT). */
const PATHS = {
  laptop: (
    <>
      <rect x="4" y="5" width="16" height="11" rx="2" />
      <path d="M2 20h20" />
    </>
  ),
  desktop: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  server: (
    <>
      <rect x="2" y="3" width="20" height="7.5" rx="2" />
      <rect x="2" y="13.5" width="20" height="7.5" rx="2" />
      <path d="M6.5 6.75h.01M6.5 17.25h.01" />
    </>
  ),
  cpu: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
      <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
    </>
  ),
  memory: (
    <>
      <path d="M2 8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8H2z" />
      <path d="M7 10v2M12 10v2M17 10v2M5 16v3M9.7 16v3M14.3 16v3M19 16v3" />
    </>
  ),
  up: <path d="M12 19V5M5 12l7-7 7 7" />,
  tasks: <path d="M13 5.5h8M13 12h8M13 18.5h8M3 6l2 2 4-4M3 17.5l2 2 4-4" />,
} as const;

export type MarkName = keyof typeof PATHS;
export const KINDS = ["laptop", "desktop", "server"] as const;
export type Kind = (typeof KINDS)[number];

export function Mark({ name, size }: { name: MarkName; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={size > 14 ? 1.75 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

const SIZE = 30;
const STROKE = 3.5;
const RADIUS = (SIZE - STROKE) / 2 - 1;
const ROUND = 2 * Math.PI * RADIUS;
const MID = SIZE / 2;

export type Arc = { tone: "used" | "idle" | "over"; from: number; to: number };

/** Arcs from 0 to 1 around an icon, with a mark where the limit is. */
export function Ring({ arcs, limit, children }: { arcs: Arc[]; limit?: number; children: ReactNode }) {
  return (
    <span className="wl-ring">
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <circle className="wl-track" cx={MID} cy={MID} r={RADIUS} strokeWidth={STROKE} />
        {arcs
          .filter((arc) => arc.to > arc.from)
          .map((arc) => (
            <circle
              key={arc.tone}
              className="wl-arc"
              data-tone={arc.tone}
              cx={MID}
              cy={MID}
              r={RADIUS}
              strokeWidth={STROKE}
              strokeDasharray={`${(arc.to - arc.from) * ROUND} ${ROUND}`}
              transform={`rotate(${arc.from * 360 - 90} ${MID} ${MID})`}
            />
          ))}
        {limit !== undefined && (
          <line className="wl-limit" x1={MID} x2={MID} y1={0} y2={STROKE + 3} transform={`rotate(${limit * 360} ${MID} ${MID})`} />
        )}
      </svg>
      <span className="wl-ring-icon">{children}</span>
    </span>
  );
}
