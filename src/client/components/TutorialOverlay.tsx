// First-visit tutorial + help sheet (same content, reused).
export type TutorialOverlayProps = {
  open: boolean;
  onClose: () => void;
};

export function TutorialOverlay({ open, onClose }: TutorialOverlayProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-paper p-5 text-ink dark:bg-night dark:text-cream">
        <h2 className="mb-3 text-xl font-bold">How to play Lockstep</h2>
        <ol className="flex flex-col gap-2 text-sm leading-relaxed">
          <li>
            <b>1. One swipe moves every piece.</b> Swipe (or use arrow keys / WASD) — all
            pieces slide one cell in that direction. Pieces blocked by a wall, a block, or
            another piece stay put.
          </li>
          <li>
            <b>2. Park each piece on its matching pad.</b> A is pink, B is blue, C is yellow.
            The pad rings match the piece colors.
          </li>
          <li>
            <b>3. Fewer moves, more stars.</b> Score = moves + 2 per hint. Beat par for ★★★.
            A new puzzle drops every day at 07:00 WIB.
          </li>
        </ol>
        <div className="mt-3 rounded-lg bg-ink/5 p-3 text-sm dark:bg-white/5">
          <p>
            <b>Z</b> undo · <b>X</b> reset · <b>H</b> hint (max 3, +2 score each)
          </p>
          <p className="mt-1">
            Give up unlocks after 20 moves or 3 hints. Your first finish each day counts for
            the leaderboard and your streak.
          </p>
        </div>
        <button
          className="mt-4 w-full cursor-pointer rounded-full bg-brand py-2.5 font-bold text-white"
          onClick={onClose}
        >
          Got it — play
        </button>
      </div>
    </div>
  );
}
