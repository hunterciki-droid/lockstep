// P1 Forge board builder (SPEC §2.6 POST /api/forge, §2.7 ForgeEditor).
// 7x7 click grid: toggle blocks, place each piece's start and pad. Local
// validation mirrors the server (K=2 or 3, unique starts/pads, no token on a
// block, no start on a pad); par is previewed locally with the shared solver
// (no bank import, no solution leak) before submit. The server still enforces
// today's-daily-solved + 1/day quota + par 6-30.
import { useState } from 'react';
import { navigateTo, showToast } from '@devvit/web/client';
import type { PieceId } from '../../shared/engine/rules.ts';
import { PIECE_IDS } from '../../shared/engine/rules.ts';
import { computeDist, distOf, UNREACHABLE } from '../../shared/engine/solver.ts';
import type { ForgeRequest, ForgeResponse } from '../../shared/types/api.ts';
import { ApiRequestError, apiPost } from '../lib/api.ts';

const PIECE_COLOR: Record<PieceId, string> = {
  A: '#FF3D7F',
  B: '#2556F5',
  C: '#FFB800',
};

const PIECE_FG: Record<PieceId, string> = {
  A: '#FFFFFF',
  B: '#FFFFFF',
  C: '#16161D',
};

type TokenDraft = {
  id: PieceId;
  start: number | null;
  pad: number | null;
};

type Tool = 'block' | 'start' | 'pad';

function emptyTokens(k: number): TokenDraft[] {
  return PIECE_IDS.slice(0, k).map((id) => ({ id, start: null, pad: null }));
}

export function ForgeEditor() {
  const [k, setK] = useState<2 | 3>(2);
  const [blocks, setBlocks] = useState<boolean[]>(() => Array<boolean>(49).fill(false));
  const [tokens, setTokens] = useState<TokenDraft[]>(() => emptyTokens(2));
  const [tool, setTool] = useState<Tool>('block');
  const [piece, setPiece] = useState<PieceId>('A');
  const [par, setPar] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [postUrl, setPostUrl] = useState<string | null>(null);

  const blocksString = blocks.map((b) => (b ? '#' : '.')).join('');

  function tokenAt(cell: number): TokenDraft | null {
    return tokens.find((t) => t.start === cell || t.pad === cell) ?? null;
  }

  function validate(draft: TokenDraft[], board: boolean[]): string | null {
    for (const t of draft) {
      if (t.start === null || t.pad === null) {
        return `Place a start and a pad for piece ${t.id} first.`;
      }
    }
    const starts = new Set<number>();
    const pads = new Set<number>();
    for (const t of draft) {
      if (starts.has(t.start!)) return 'Two pieces share a start cell.';
      if (pads.has(t.pad!)) return 'Two pieces share a pad cell.';
      starts.add(t.start!);
      pads.add(t.pad!);
    }
    for (const t of draft) {
      if (pads.has(t.start!)) return 'A piece starts on a pad cell.';
      if (board[t.start!] || board[t.pad!]) return 'A piece or pad sits on a block.';
    }
    return null;
  }

  function onCellClick(i: number): void {
    setError(null);
    setPar(null);
    if (tool === 'block') {
      if (tokenAt(i)) {
        setError('That cell has a piece or pad — move it first.');
        return;
      }
      setBlocks((prev) => {
        const next = [...prev];
        next[i] = !next[i]!;
        return next;
      });
      return;
    }
    if (blocks[i]) {
      setError('That cell is a block.');
      return;
    }
    const other = tokens.find(
      (t) => t.id !== piece && (t.start === i || t.pad === i),
    );
    if (other) {
      setError(`That cell is already used by piece ${other.id}.`);
      return;
    }
    const mine = tokens.find((t) => t.id === piece);
    if (!mine) return;
    if (tool === 'start' && mine.pad === i) {
      setError('Start and pad must be different cells.');
      return;
    }
    if (tool === 'pad' && mine.start === i) {
      setError('Start and pad must be different cells.');
      return;
    }
    setTokens((prev) =>
      prev.map((t) =>
        t.id === piece ? { ...t, [tool]: i } : t,
      ),
    );
  }

  function onPiecesChange(nextK: 2 | 3): void {
    setK(nextK);
    setTokens((prev) =>
      nextK === 3
        ? [...prev, { id: 'C', start: null, pad: null }]
        : prev.filter((t) => t.id !== 'C'),
    );
    if (nextK === 2 && piece === 'C') setPiece('A');
    setPar(null);
    setError(null);
  }

  function clearBoard(): void {
    setBlocks(Array<boolean>(49).fill(false));
    setTokens(emptyTokens(k));
    setPar(null);
    setError(null);
  }

  function checkPar(): void {
    const err = validate(tokens, blocks);
    if (err) {
      setError(err);
      setPar(null);
      return;
    }
    const starts = tokens.map((t) => t.start!);
    const pads = tokens.map((t) => t.pad!);
    const table = computeDist(blocksString, pads, tokens.length);
    const d = distOf(table, starts);
    if (d === UNREACHABLE) {
      setPar(null);
      setError('No route — the pieces can’t all reach their pads.');
      return;
    }
    setPar(d);
    setError(
      d < 6 || d > 30
        ? `Par ${d} is outside the 6–30 range the server accepts.`
        : null,
    );
  }

  async function submit(): Promise<void> {
    const err = validate(tokens, blocks);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body: ForgeRequest = {
        blocks: blocksString,
        tokens: tokens.map((t) => ({ id: t.id, start: t.start!, pad: t.pad! })),
      };
      const res = await apiPost<ForgeResponse>('/api/forge', body);
      setPostUrl(res.postUrl);
      showToast('Forge post created');
    } catch (e) {
      if (e instanceof ApiRequestError) {
        setError(e.message);
      } else {
        setError('Could not submit — try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  const toolBtn = (t: Tool, label: string) => (
    <button
      key={t}
      className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-bold ${
        tool === t ? 'bg-ink text-paper dark:bg-cream dark:text-ink' : 'border border-ink/20 dark:border-white/20'
      }`}
      onClick={() => setTool(t)}
    >
      {label}
    </button>
  );

  return (
    <div className="flex w-full flex-col items-center gap-3 rounded-xl border border-ink/10 bg-paper p-4 dark:border-white/10 dark:bg-night">
      <h3 className="text-lg font-bold">Forge a board</h3>
      <p className="text-center text-sm text-ink/70 dark:text-cream/70">
        Build your own Lockstep board. The server checks it is solvable with par
        6–30, then posts it as a Forge puzzle. 1 Forge post per day.
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-bold ${
            k === 2 ? 'bg-ink text-paper dark:bg-cream dark:text-ink' : 'border border-ink/20 dark:border-white/20'
          }`}
          onClick={() => onPiecesChange(2)}
        >
          2 pieces
        </button>
        <button
          className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-bold ${
            k === 3 ? 'bg-ink text-paper dark:bg-cream dark:text-ink' : 'border border-ink/20 dark:border-white/20'
          }`}
          onClick={() => onPiecesChange(3)}
        >
          3 pieces
        </button>
        <button
          className="cursor-pointer rounded-full border border-ink/20 px-3 py-1.5 text-sm font-bold dark:border-white/20"
          onClick={clearBoard}
        >
          Clear
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {toolBtn('block', '⬛ Block')}
        {toolBtn('start', '● Start')}
        {toolBtn('pad', '◎ Pad')}
        {(tool === 'start' || tool === 'pad') && (
          <span className="flex gap-1">
            {PIECE_IDS.slice(0, k).map((id) => (
              <button
                key={id}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm font-bold ${
                  piece === id ? 'ring-2 ring-ink dark:ring-cream' : 'opacity-60'
                }`}
                style={{ backgroundColor: PIECE_COLOR[id], color: PIECE_FG[id] }}
                onClick={() => setPiece(id)}
                aria-label={`Piece ${id}`}
              >
                {id}
              </button>
            ))}
          </span>
        )}
      </div>
      <p className="text-center text-xs text-ink/50 dark:text-cream/50">
        Tap a cell to {tool === 'block' ? 'toggle a block' : `place piece ${piece}’s ${tool}`}.
        {' '}
        {tokens.map((t) => `${t.id}: ${t.start ?? '?'} → ${t.pad ?? '?'}`).join(' · ')}
      </p>

      <div className="grid w-full max-w-[420px] grid-cols-7 gap-[3px] rounded-xl border border-ink/10 bg-paper p-[6px] dark:border-white/10 dark:bg-night">
        {Array.from({ length: 49 }, (_, i) => {
          const token = tokenAt(i);
          const isStart = token?.start === i;
          const color = token ? PIECE_COLOR[token.id] : null;
          return (
            <button
              key={i}
              className={`relative flex aspect-square cursor-pointer items-center justify-center rounded-[4px] ${
                blocks[i] ? 'bg-ink/80 dark:bg-white/15' : 'bg-ink/5 dark:bg-white/5'
              }`}
              onClick={() => onCellClick(i)}
              aria-label={`Cell ${i}`}
            >
              {token && isStart && (
                <span
                  className="flex h-[86%] w-[86%] items-center justify-center rounded-full text-sm font-bold"
                  style={{ backgroundColor: color ?? undefined, color: token ? PIECE_FG[token.id] : undefined }}
                >
                  {token.id}
                </span>
              )}
              {token && !isStart && (
                <span
                  className="flex h-[62%] w-[62%] items-center justify-center rounded-full border-2 text-[11px] font-bold"
                  style={{ borderColor: color ?? undefined, color: color ?? undefined }}
                >
                  {token.id}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {par !== null && (
        <p className="text-center text-sm font-bold">
          Par {par}
          {par >= 6 && par <= 30 ? ' ✓ — ready to submit' : ''}
        </p>
      )}
      {error && (
        <p className="w-full rounded-lg bg-brand/10 p-2 text-center text-sm">{error}</p>
      )}

      {postUrl ? (
        <>
          <p className="text-center text-sm font-bold text-royal dark:text-sun">
            Forge post created ✓
          </p>
          <button
            className="cursor-pointer rounded-full bg-brand px-5 py-2 text-sm font-bold text-white"
            onClick={() => navigateTo(postUrl)}
          >
            Open your Forge post →
          </button>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            className="cursor-pointer rounded-full border border-ink/20 px-4 py-2 text-sm font-bold disabled:opacity-40 dark:border-white/20"
            onClick={checkPar}
            disabled={busy}
          >
            Check par
          </button>
          <button
            className="cursor-pointer rounded-full bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            onClick={() => void submit()}
            disabled={busy}
          >
            {busy ? 'Posting…' : 'Submit board'}
          </button>
        </div>
      )}
    </div>
  );
}
