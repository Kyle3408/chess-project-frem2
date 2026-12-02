// src/chess_core/uci.test.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from './board.js';
import { PIECE_TYPE } from './piece.js';
import {
  squareNameToIndex,
  indexToSquareName,
  uciToMove,
  moveToUci,
  getAllLegalMoves,
} from './uci.js';

describe('UCI helpers', () => {
  it('maps square names to board indices and back', () => {
    assert.equal(squareNameToIndex('a8'), 1);
    assert.equal(squareNameToIndex('h1'), 64);
    assert.equal(squareNameToIndex('e2'), 53);
    assert.equal(indexToSquareName(53), 'e2');
    assert.equal(indexToSquareName(1), 'a8');
    assert.equal(indexToSquareName(64), 'h1');
  });

  it('rejects invalid square names', () => {
    assert.equal(squareNameToIndex('i2'), null);
    assert.equal(squareNameToIndex('e9'), null);
    assert.equal(squareNameToIndex(''), null);
  });

  it('parses plain and promotion UCI moves', () => {
    assert.deepEqual(uciToMove('e2e4'), { from: 53, to: 37, promotion: null });
    assert.deepEqual(uciToMove('e7e8q'), { from: 13, to: 5, promotion: PIECE_TYPE.QUEEN });
    assert.deepEqual(uciToMove('a2a1n'), { from: 49, to: 57, promotion: PIECE_TYPE.KNIGHT });
  });

  it('returns null for malformed moves and (none)', () => {
    assert.equal(uciToMove('(none)'), null);
    assert.equal(uciToMove('e2'), null);
    assert.equal(uciToMove(undefined), null);
  });

  it('round-trips moves', () => {
    assert.equal(moveToUci(53, 37), 'e2e4');
    assert.equal(moveToUci(13, 5, PIECE_TYPE.ROOK), 'e7e8r');
  });

  it('lists 20 legal moves from the start position', () => {
    assert.equal(getAllLegalMoves(new Board()).length, 20);
  });

  it('applies engine-style moves on the board, including castling and promotion', () => {
    const castle = new Board('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const c = uciToMove('e1g1');
    assert.ok(castle.movePiece(c.from, c.to));
    assert.equal(castle.grid[7][6].type, PIECE_TYPE.KING);
    assert.equal(castle.grid[7][5].type, PIECE_TYPE.ROOK);

    const promo = new Board('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const p = uciToMove('a7a8n');
    assert.ok(promo.movePiece(p.from, p.to, p.promotion));
    assert.equal(promo.grid[0][0].type, PIECE_TYPE.KNIGHT);
  });
});
