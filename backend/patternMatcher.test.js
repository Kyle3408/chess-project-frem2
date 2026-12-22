import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/chess_core/board.js';
import { identifyOpening, summarizePatterns } from './patternMatcher.js';

describe('pattern matcher', () => {
  it('identifies the most specific known opening from SAN history', () => {
    assert.equal(
      identifyOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5+']),
      'Ruy Lopez'
    );
    assert.equal(identifyOpening(['e4', 'c5']), 'Sicilian Defense');
    assert.equal(identifyOpening(['h4']), 'Other');
  });

  it("summarizes only the requesting user's moves and scans their positions", () => {
    const board = new Board();
    assert.equal(board.movePiece(53, 37), true);
    const afterWhite = board.toFEN();
    assert.equal(board.movePiece(13, 29), true);

    const summary = summarizePatterns(
      [{
        id: 12,
        whitePlayerId: 7,
        blackPlayerId: null,
        moves: [
          { id: 1, moveNumber: 1, playerId: 7, sanMove: 'e4', fenAfterMove: afterWhite },
          { id: 2, moveNumber: 1, playerId: null, sanMove: 'e5', fenAfterMove: board.toFEN() },
        ],
      }],
      '7'
    );

    assert.equal(summary.gamesAnalyzed, 1);
    assert.equal(summary.totalUserMoves, 1);
    assert.equal(summary.openings[0].name, 'Open Game');
    assert.equal(summary.tacticalPositionsAnalyzed, 1);
  });

  it('detects forks and absolute pins in saved post-move positions', () => {
    const userId = 'user-1';
    const summary = summarizePatterns([
      {
        id: 1,
        whitePlayerId: userId,
        moves: [{
          id: 1,
          moveNumber: 1,
          playerId: userId,
          sanMove: 'Nd4',
          fenAfterMove: '7k/8/2r1q3/8/3N4/8/8/K7 b - - 0 1',
        }],
      },
      {
        id: 2,
        whitePlayerId: userId,
        moves: [{
          id: 2,
          moveNumber: 1,
          playerId: userId,
          sanMove: 'Re1',
          fenAfterMove: '4k3/4b3/8/8/8/8/8/K3R3 b - - 0 1',
        }],
      },
    ], userId);

    assert.equal(summary.tactics.find(({ name }) => name === 'Forks')?.count, 1);
    assert.equal(summary.tactics.find(({ name }) => name === 'Pins')?.count, 1);
  });
});
