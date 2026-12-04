// The 7x7 board: blocks, pads, and pieces. Pieces are colored discs with
// their letter; pads are rings in the matching color.
import type { Dir, PieceId, PuzzlePublic } from '../../shared/engine/rules.ts';
import type { SwipeHandlers } from '../hooks/useSwipe.ts';

const PIECE_STYLE: Record<PieceId, { bg: string; fg: string }> = {
  A: { bg: '#FF3D7F', fg: '#FFFFFF' },
  B: { bg: '#2556F5', fg: '#FFFFFF' },
  C: { bg: '#FFB800', fg: '#16161D' },
};

const HINT_ARROW: Record<Dir, string> = { U: '↑', R: '→', D: '↓', L: '←' };

export type BoardProps = {
  puzzle: PuzzlePublic;
  positions: number[];
  hintDir: Dir | null;
  shake: boolean;
  interactive: boolean;
  swipeHandlers?: SwipeHandlers;
};

export function Board({
  puzzle,
  positions,
  hintDir,
  shake,
  interactive,
  swipeHandlers,
}: BoardProps) {
  const pieceAt = new Map<number, PieceId>();
  positions.forEach((pos, i) => {
    const token = puzzle.tokens[i];
    if (token) pieceAt.set(pos, token.id);
  });
  const padOf = new Map<number, PieceId>();
  for (const token of puzzle.tokens) padOf.set(token.pad, token.id);

  const cells = [];
  for (let i = 0; i < 49; i++) {
    const isBlock = puzzle.blocks[i] === '#';
    const piece = pieceAt.get(i);
    const pad = padOf.get(i);
    const style = piece ? PIECE_STYLE[piece] : pad ? PIECE_STYLE[pad] : null;
    cells.push(
      <div
        key={i}
        className={`relative flex aspect-square items-center justify-center rounded-[4px] ${
          isBlock ? 'bg-ink/80 dark:bg-white/15' : 'bg-ink/5 dark:bg-white/5'
        }`}
      >
        {!isBlock && pad && !piece && (
          <div
            className="flex h-[62%] w-[62%] items-center justify-center rounded-full border-2"
            style={{ borderColor: style?.bg }}
          >
            <span className="text-[11px] font-bold" style={{ color: style?.bg }}>
              {pad}
            </span>
          </div>
        )}
        {piece && (
          <div
            className="flex h-[86%] w-[86%] items-center justify-center rounded-full shadow-sm"
            style={{ backgroundColor: style?.bg, color: style?.fg }}
          >
            <span className="text-sm font-bold">{piece}</span>
          </div>
        )}
      </div>,
    );
  }

  return (
    <div className="relative">
      <div
        className={`board-touch grid w-full grid-cols-7 gap-[3px] rounded-xl border border-ink/10 bg-paper p-[6px] dark:border-white/10 dark:bg-night ${
          shake ? 'shake' : ''
        } ${interactive ? '' : 'opacity-90'}`}
        {...(swipeHandlers ?? {})}
      >
        {cells}
      </div>
      {hintDir && (
        <div className="pointer-events-none absolute -top-3 -right-2 flex h-10 w-10 items-center justify-center rounded-full bg-sun text-xl font-bold text-ink shadow-md">
          {HINT_ARROW[hintDir]}
        </div>
      )}
    </div>
  );
}
