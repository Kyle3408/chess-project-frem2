import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMoveLossCentipawns, StockfishEngine } from './engine.js';

class MockWorker {
  constructor() {
    this.onmessage = null;
    this.onerror = null;
  }

  postMessage(command) {
    if (command === 'uci') {
      setTimeout(() => this.onmessage?.({ data: 'uciok' }), 0);
    } else if (command === 'isready') {
      setTimeout(() => this.onmessage?.({ data: 'readyok' }), 0);
    } else if (command.startsWith('go ')) {
      setTimeout(() => {
        this.onmessage?.({ data: 'info depth 1 score cp 42' });
        this.onmessage?.({ data: 'bestmove e2e4' });
      }, 0);
    }
  }

  terminate() {}
}

class HangingWorker extends MockWorker {
  postMessage(command) {
    if (command.startsWith('go ')) return;
    super.postMessage(command);
  }
}

describe('Stockfish position analysis', () => {
  it('measures a move loss across the side-to-move perspective change', () => {
    assert.equal(getMoveLossCentipawns(100, 150), 250);
    assert.equal(getMoveLossCentipawns(100, -150), 0);
  });

  it('returns a best move and evaluation from UCI output', async () => {
    const originalWorker = globalThis.Worker;
    globalThis.Worker = MockWorker;
    const engine = new StockfishEngine('/mock-stockfish.js');

    try {
      const result = await engine.analyzePosition(
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        { movetime: 50 }
      );
      assert.deepEqual(result, { bestMove: 'e2e4', scoreCp: 42 });
      await assert.rejects(engine.analyzePosition('invalid\nposition'));
    } finally {
      engine.terminate();
      if (originalWorker === undefined) delete globalThis.Worker;
      else globalThis.Worker = originalWorker;
    }
  });

  it('resolves an in-flight analysis when terminated', async () => {
    const originalWorker = globalThis.Worker;
    globalThis.Worker = HangingWorker;
    const engine = new StockfishEngine('/mock-stockfish.js');

    try {
      const analysis = engine.analyzePosition(
        'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        { movetime: 50 }
      );
      await new Promise((resolve) => setTimeout(resolve, 10));
      engine.terminate();
      assert.equal(await analysis, null);
    } finally {
      engine.terminate();
      if (originalWorker === undefined) delete globalThis.Worker;
      else globalThis.Worker = originalWorker;
    }
  });
});
