// LOCKSTEP shared constants — see SPEC-LOCKSTEP.md §2.3
export const BOARD_SIZE = 7;
export const CELL_COUNT = 49;
export const GEN_VERSION = 'v1';
export const EPOCH_DATE_KEY = '2026-12-01';
export const BANK_START_DATE_KEY = '2026-12-01';
export const BANK_END_DATE_KEY = '2027-06-30';
export const MAX_MOVES = 150;
export const MAX_HINTS = 3;
export const MAX_LOG_LENGTH = 300;
export const GIVEUP_MIN_MOVES = 20;
export const MAX_UNDO = 150;

export type DayLabel = 'Easy' | 'Medium' | 'Hard' | 'Expert';

export type DayConfig = {
  k: number;
  blocksMin: number;
  blocksMax: number;
  parMin: number;
  parMax: number;
  label: DayLabel;
};

export const MONDAY_CONFIG: DayConfig = {
  k: 2,
  blocksMin: 8,
  blocksMax: 11,
  parMin: 6,
  parMax: 8,
  label: 'Easy',
};

/** dow: UTC day of week, 0 = Sunday. */
export function dayConfigForDow(dow: number): DayConfig {
  switch (dow) {
    case 1:
      return MONDAY_CONFIG;
    case 2:
      return { k: 2, blocksMin: 9, blocksMax: 12, parMin: 8, parMax: 10, label: 'Easy' };
    case 3:
      return { k: 2, blocksMin: 10, blocksMax: 13, parMin: 10, parMax: 13, label: 'Medium' };
    case 4:
      return { k: 3, blocksMin: 7, blocksMax: 9, parMin: 7, parMax: 9, label: 'Medium' };
    case 5:
      return { k: 3, blocksMin: 8, blocksMax: 11, parMin: 9, parMax: 12, label: 'Hard' };
    case 6:
      return { k: 3, blocksMin: 9, blocksMax: 12, parMin: 12, parMax: 15, label: 'Hard' };
    case 0:
      return { k: 3, blocksMin: 10, blocksMax: 13, parMin: 14, parMax: 18, label: 'Expert' };
    default:
      return MONDAY_CONFIG;
  }
}
