// Static SVG mini board for the splash (inline feed) — no engine imports.
import type { Token } from '../../shared/engine/rules.ts';

const PIECE_FILL: Record<string, string> = {
  A: '#FF3D7F',
  B: '#2556F5',
  C: '#FFB800',
};

export type MiniBoardProps = {
  blocks: string;
  tokens: Token[];
  size?: number;
};

export function MiniBoard({ blocks, tokens, size = 180 }: MiniBoardProps) {
  const cell = 10;
  const pieceAt = new Map<number, string>();
  tokens.forEach((t) => pieceAt.set(t.start, t.id));
  const padOf = new Map<number, string>();
  for (const t of tokens) padOf.set(t.pad, t.id);

  const rects = [];
  const marks = [];
  for (let i = 0; i < 49; i++) {
    const x = (i % 7) * cell;
    const y = Math.floor(i / 7) * cell;
    if (blocks[i] === '#') {
      rects.push(<rect key={`b${i}`} x={x + 0.5} y={y + 0.5} width={9} height={9} rx={1.5} fill="#16161D" opacity={0.85} />);
    }
    const piece = pieceAt.get(i);
    const pad = padOf.get(i);
    if (piece) {
      marks.push(
        <g key={`p${i}`}>
          <circle cx={x + 5} cy={y + 5} r={4.2} fill={PIECE_FILL[piece] ?? '#888'} />
          <text x={x + 5} y={y + 6.8} fontSize={5.5} fontWeight={700} fill="#fff" textAnchor="middle">
            {piece}
          </text>
        </g>,
      );
    } else if (pad) {
      marks.push(
        <circle
          key={`d${i}`}
          cx={x + 5}
          cy={y + 5}
          r={3.4}
          fill="none"
          stroke={PIECE_FILL[pad] ?? '#888'}
          strokeWidth={1.4}
        />,
      );
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 70 70"
      role="img"
      aria-label="Lockstep board preview"
    >
      <rect x={0} y={0} width={70} height={70} rx={4} fill="#F5F0E6" />
      {rects}
      {marks}
    </svg>
  );
}
