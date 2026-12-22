// src/chess_core/engine.js
// Thin UCI wrapper around a Stockfish build running in a Web Worker.
// The engine files live in /public/stockfish/ (copied there by scripts/copy-stockfish.js).

export const ENGINE_WORKER_URL = '/stockfish/stockfish.js';

export const getMoveLossCentipawns = (scoreBefore, scoreAfter) =>
  Math.max(0, scoreBefore + scoreAfter);

// Difficulty presets: UCI "Skill Level" (0-20) plus a think-time limit in ms.
export const DIFFICULTIES = [
  { id: 'beginner', label: 'Beginner', skill: 0, movetime: 100 },
  { id: 'easy', label: 'Easy', skill: 5, movetime: 200 },
  { id: 'medium', label: 'Medium', skill: 10, movetime: 500 },
  { id: 'hard', label: 'Hard', skill: 15, movetime: 1000 },
  { id: 'expert', label: 'Expert', skill: 20, movetime: 1500 },
];

const parseScoreCp = (line) => {
  const centipawns = /\bscore cp (-?\d+)/.exec(line);
  if (centipawns) return Number(centipawns[1]);

  const mate = /\bscore mate (-?\d+)/.exec(line);
  if (!mate) return null;
  const distance = Number(mate[1]);
  return distance > 0 ? 100000 - distance : -100000 - distance;
};

export class StockfishEngine {
  constructor(workerUrl = ENGINE_WORKER_URL) {
    this.workerUrl = workerUrl;
    this.worker = null;
    this.listeners = new Set();
    this.readyPromise = null;
    this.searchId = 0;
    this.pendingSearch = null;
    this.pendingSearchCancel = null;
  }

  // Starts the worker and waits for the UCI handshake. Safe to call repeatedly.
  init(timeoutMs = 20000) {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve, reject) => {
      let settled = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        this.readyPromise = null;
        this.terminate();
        reject(error);
      };

      try {
        this.worker = new Worker(this.workerUrl);
      } catch (error) {
        fail(error);
        return;
      }

      this.worker.onerror = (event) =>
        fail(new Error(event?.message || `Could not load engine from ${this.workerUrl}`));
      this.worker.onmessage = (event) => this.handleLine(event);

      const timer = setTimeout(() => fail(new Error('Engine start timed out')), timeoutMs);

      const offUci = this.listen((line) => {
        if (line !== 'uciok') return;
        offUci();
        this.send('isready');
        const offReady = this.listen((readyLine) => {
          if (readyLine !== 'readyok' || settled) return;
          offReady();
          clearTimeout(timer);
          settled = true;
          resolve();
        });
      });

      this.send('uci');
    });

    return this.readyPromise;
  }

  handleLine(event) {
    const raw = typeof event === 'string' ? event : event?.data;
    if (typeof raw !== 'string') return;
    const line = raw.trim();
    for (const listener of [...this.listeners]) listener(line);
  }

  listen(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  send(command) {
    this.worker?.postMessage(command);
  }

  setSkillLevel(level) {
    const clamped = Math.max(0, Math.min(20, Math.round(level)));
    this.send(`setoption name Skill Level value ${clamped}`);
  }

  newGame() {
    this.send('ucinewgame');
  }

  // Resolves with a UCI move string like "e2e4" / "e7e8q", or null if the search
  // was cancelled, timed out, or the engine had no move.
  // Starting a new search cancels the previous one and waits for it to finish first,
  // so a stale "bestmove" can never be mistaken for the new search's answer.
  async getBestMove(fen, { movetime = 500, skill = 10 } = {}) {
    await this.init();

    while (this.pendingSearch) {
      this.cancel();
      await this.pendingSearch;
    }

    const myId = ++this.searchId;
    this.setSkillLevel(skill);
    this.send(`position fen ${fen}`);

    const search = new Promise((resolve) => {
      let timer = null;
      const finish = (value) => {
        off();
        clearTimeout(timer);
        resolve(value);
      };
      this.pendingSearchCancel = () => finish(null);
      const off = this.listen((line) => {
        if (!line.startsWith('bestmove')) return;
        if (myId !== this.searchId) {
          finish(null);
          return;
        }
        const move = line.split(/\s+/)[1];
        finish(!move || move === '(none)' ? null : move);
      });
      // Safety net so the UI can never hang if the engine stops responding.
      timer = setTimeout(() => {
        this.send('stop');
        finish(null);
      }, movetime + 10000);
      this.send(`go movetime ${movetime}`);
    });

    const tracked = search.then(() => {
      if (this.pendingSearch === tracked) {
        this.pendingSearch = null;
        this.pendingSearchCancel = null;
      }
    });
    this.pendingSearch = tracked;

    return search;
  }

  async analyzePosition(fen, { movetime = 100, skill = 20 } = {}) {
    if (typeof fen !== 'string' || /[\r\n]/.test(fen)) {
      throw new Error('Invalid FEN for Stockfish analysis');
    }
    if (!Number.isInteger(movetime) || movetime < 1 || movetime > 1000) {
      throw new Error('Invalid Stockfish analysis time');
    }

    await this.init();

    while (this.pendingSearch) {
      this.cancel();
      await this.pendingSearch;
    }

    const myId = ++this.searchId;
    let scoreCp = null;
    this.setSkillLevel(skill);
    this.send(`position fen ${fen}`);

    const search = new Promise((resolve) => {
      let timer = null;
      const finish = (value) => {
        off();
        clearTimeout(timer);
        resolve(value);
      };
      this.pendingSearchCancel = () => finish(null);
      const off = this.listen((line) => {
        if (line.startsWith('info ')) {
          const score = parseScoreCp(line);
          if (score !== null) scoreCp = score;
          return;
        }
        if (!line.startsWith('bestmove')) return;
        if (myId !== this.searchId) {
          finish(null);
          return;
        }
        const move = line.split(/\s+/)[1];
        finish({
          bestMove: !move || move === '(none)' ? null : move,
          scoreCp,
        });
      });
      timer = setTimeout(() => {
        this.send('stop');
        finish(null);
      }, movetime + 10000);
      this.send(`go movetime ${movetime}`);
    });

    const tracked = search.then(() => {
      if (this.pendingSearch === tracked) {
        this.pendingSearch = null;
        this.pendingSearchCancel = null;
      }
    });
    this.pendingSearch = tracked;

    return search;
  }

  // Aborts any running search; its promise resolves with null.
  cancel() {
    if (!this.pendingSearch) return;
    this.searchId += 1;
    this.send('stop');
  }

  terminate() {
    this.searchId += 1;
    this.pendingSearchCancel?.();
    this.pendingSearchCancel = null;
    this.listeners.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
    this.pendingSearch = null;
  }
}