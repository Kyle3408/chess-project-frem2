import { Board } from '../src/chess_core/board.js';
import { COLOR, PIECE_TYPE } from '../src/chess_core/piece.js';

const openingPatterns = [
  { name: 'Italian Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { name: 'Ruy Lopez', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { name: 'Scotch Game', moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
  { name: "King's Indian Defense", moves: ['d4', 'Nf6', 'c4', 'g6'] },
  { name: "Queen's Gambit", moves: ['d4', 'd5', 'c4'] },
  { name: 'London System', moves: ['d4', 'd5', 'Bf4'] },
  { name: 'Sicilian Defense', moves: ['e4', 'c5'] },
  { name: 'French Defense', moves: ['e4', 'e6'] },
  { name: 'Caro-Kann Defense', moves: ['e4', 'c6'] },
  { name: 'Open Game', moves: ['e4', 'e5'] },
  { name: "Queen's Pawn Game", moves: ['d4'] },
  { name: 'English Opening', moves: ['c4'] },
  { name: 'Reti Opening', moves: ['Nf3'] },
  { name: "King's Pawn Game", moves: ['e4'] },
];

const majorPieceTypes = new Set([PIECE_TYPE.QUEEN, PIECE_TYPE.ROOK]);
const orthogonalDirections = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const diagonalDirections = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const maxTacticalPositions = 500;

const normalizeSan = (san) =>
  String(san || '')
    .replace(/[+#?!]+$/g, '')
    .replace(/^0-0-0$/, 'O-O-O')
    .replace(/^0-0$/, 'O-O');

export const identifyOpening = (sans) => {
  const moves = sans.map(normalizeSan);
  const match = openingPatterns.find(({ moves: pattern }) =>
    pattern.length <= moves.length && pattern.every((move, index) => moves[index] === move)
  );
  return match?.name || 'Other';
};

const hasFork = (board, attackerColor) => {
  const targetColor = attackerColor === COLOR.WHITE ? COLOR.BLACK : COLOR.WHITE;
  board.activeColor = attackerColor;

  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board.grid[row][col];
      if (!piece || piece.color !== attackerColor) continue;

      const targets = new Set();
      for (const toIndex of board.getLegalMoves(row, col)) {
        const target = board.getPieceByIndex(toIndex);
        if (target?.color === targetColor && majorPieceTypes.has(target.type)) {
          targets.add(toIndex);
        }
      }
      if (targets.size >= 2) return true;
    }
  }
  return false;
};

const hasPin = (board, attackerColor) => {
  const defenderColor = attackerColor === COLOR.WHITE ? COLOR.BLACK : COLOR.WHITE;
  const king = board.findKing(defenderColor);
  if (!king) return false;

  for (const directions of [orthogonalDirections, diagonalDirections]) {
    for (const [rowStep, colStep] of directions) {
      let row = king.row + rowStep;
      let col = king.col + colStep;
      let pinnedPieceFound = false;

      while (board.isInBounds(row, col)) {
        const piece = board.grid[row][col];
        if (piece) {
          if (!pinnedPieceFound) {
            if (piece.color !== defenderColor) break;
            pinnedPieceFound = true;
          } else {
            const canPin =
              piece.color === attackerColor &&
              (piece.type === PIECE_TYPE.QUEEN ||
                (directions === orthogonalDirections && piece.type === PIECE_TYPE.ROOK) ||
                (directions === diagonalDirections && piece.type === PIECE_TYPE.BISHOP));
            if (canPin) return true;
            break;
          }
        }
        row += rowStep;
        col += colStep;
      }
    }
  }
  return false;
};

const increment = (counts, name) => counts.set(name, (counts.get(name) || 0) + 1);

export const summarizePatterns = (games, userId) => {
  const openings = new Map();
  const tactics = new Map();
  const userPositions = [];
  let analyzedGames = 0;
  let totalUserMoves = 0;

  for (const game of games) {
    const moves = game.moves || [];
    if (moves.length === 0) continue;
    analyzedGames += 1;

    const openingName = identifyOpening(moves.map((move) => move.sanMove));
    increment(openings, openingName);
    const userColor =
      String(game.whitePlayerId) === String(userId) ? COLOR.WHITE : COLOR.BLACK;

    const gameUserPositions = [];
    for (let index = 0; index < moves.length; index += 1) {
      const move = moves[index];
      if (String(move.playerId) !== String(userId)) continue;

      totalUserMoves += 1;
      const san = String(move.sanMove || '');
      const activeColorAfter = move.fenAfterMove?.trim().split(/\s+/)[1];
      const moveColor =
        activeColorAfter === 'b'
          ? COLOR.WHITE
          : activeColorAfter === 'w'
            ? COLOR.BLACK
            : userColor;
      if (/[+#]/.test(san)) increment(tactics, san.includes('#') ? 'Checkmates' : 'Checks');
      if (san.includes('x')) increment(tactics, 'Captures');
      if (/=[QRBN]/i.test(san)) increment(tactics, 'Promotions');

      gameUserPositions.push({
        afterFen: move.fenAfterMove,
        moveColor,
      });
    }
    userPositions.push(...gameUserPositions.reverse());
  }

  const tacticalPositions = userPositions.filter((move) => move.afterFen).slice(0, maxTacticalPositions);
  for (const move of tacticalPositions) {
    const board = new Board(move.afterFen);
    if (hasFork(board, move.moveColor)) increment(tactics, 'Forks');
    if (hasPin(board, move.moveColor)) increment(tactics, 'Pins');
  }

  return {
    gamesAnalyzed: analyzedGames,
    totalUserMoves,
    tacticalPositionsAnalyzed: tacticalPositions.length,
    openings: [...openings]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    tactics: [...tactics]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
};
