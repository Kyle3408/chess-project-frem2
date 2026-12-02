import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Board, DEFAULT_FEN } from '../../src/chess_core/board.js';
import { parseUciMove } from '../../src/chess_core/uci.js';
import { findBestMove, shutdownStockfish } from './stockfish.js';

describe('Stockfish engine', () => {
  it('returns a legal move for the current FEN', async () => {
    try {
      const uciMove = await findBestMove(DEFAULT_FEN, 'easy');
      const move = parseUciMove(uciMove);
      const board = new Board(DEFAULT_FEN);

      assert.equal(board.movePiece(move.fromIndex, move.toIndex, move.promotionType), true);
    } finally {
      shutdownStockfish();
    }
  });
});
