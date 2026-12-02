// src/chess_core/uci.js
// Pure helpers to translate between UCI move strings ("e2e4", "e7e8q")
// and this project's board indices (1..64, index 1 = a8, index 64 = h1).
import { PIECE_TYPE } from './piece.js';

const PROMOTION_FROM_CHAR = {
  q: PIECE_TYPE.QUEEN,
  r: PIECE_TYPE.ROOK,
  b: PIECE_TYPE.BISHOP,
  n: PIECE_TYPE.KNIGHT,
};

const PROMOTION_TO_CHAR = Object.fromEntries(
  Object.entries(PROMOTION_FROM_CHAR).map(([char, type]) => [type, char])
);

// "e2" -> 53
export function squareNameToIndex(name) {
  if (typeof name !== 'string' || !/^[a-h][1-8]$/.test(name)) return null;
  const col = name.charCodeAt(0) - 97;
  const row = 8 - parseInt(name[1], 10);
  return row * 8 + col + 1;
}

// 53 -> "e2"
export function indexToSquareName(index) {
  const row = Math.floor((index - 1) / 8);
  const col = (index - 1) % 8;
  return `${String.fromCharCode(97 + col)}${8 - row}`;
}

// "e7e8q" -> { from: 13, to: 5, promotion: 'QUEEN' }  (promotion is null if absent)
// Returns null for anything that is not a well-formed UCI move (including "(none)").
export function uciToMove(uci) {
  if (typeof uci !== 'string') return null;
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci.trim().toLowerCase());
  if (!match) return null;
  return {
    from: squareNameToIndex(match[1]),
    to: squareNameToIndex(match[2]),
    promotion: match[3] ? PROMOTION_FROM_CHAR[match[3]] : null,
  };
}

// (53, 37) -> "e2e4"; (13, 5, 'QUEEN') -> "e7e8q"
export function moveToUci(from, to, promotion = null) {
  return `${indexToSquareName(from)}${indexToSquareName(to)}${promotion ? PROMOTION_TO_CHAR[promotion] : ''}`;
}

// Every legal move for the side to move, as [{ from, to }].
// Used as a safety net if the engine ever returns something the board rejects.
export function getAllLegalMoves(board) {
  const moves = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board.grid[row][col];
      if (!piece || piece.color !== board.activeColor) continue;
      const from = board.toIndex(row, col);
      for (const to of board.getLegalMoves(row, col)) {
        moves.push({ from, to });
      }
    }
  }
  return moves;
}
