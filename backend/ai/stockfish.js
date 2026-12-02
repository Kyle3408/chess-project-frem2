import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const createEngine = require('stockfish');
const difficultySettings = {
  easy: { skillLevel: 1, moveTime: 500 },
  medium: { skillLevel: 8, moveTime: 800 },
  hard: { skillLevel: 18, moveTime: 1200 },
};
const waiters = new Set();

let engine = null;
let initialization = null;
let requestQueue = Promise.resolve();

const handleEngineOutput = (line) => {
  for (const waiter of waiters) {
    if (waiter.matches(line)) {
      waiters.delete(waiter);
      waiter.resolve(line);
    }
  }
};

const waitForLine = (matches) => new Promise((resolve, reject) => {
  const waiter = {
    matches,
    resolve: (line) => {
      clearTimeout(timeout);
      resolve(line);
    },
    reject: (error) => {
      clearTimeout(timeout);
      reject(error);
    },
  };
  const timeout = setTimeout(() => {
    waiters.delete(waiter);
    reject(new Error('Stockfish timed out while responding'));
  }, 20000);
  waiters.add(waiter);
});

const sendAndWait = (command, matches) => {
  const response = waitForLine(matches);
  engine.processCommand(command);
  return response;
};

const stopEngine = () => {
  if (engine) {
    engine.terminate();
    engine = null;
  }
  initialization = null;
};

const initializeEngine = async () => {
  if (!initialization) {
    engine = createEngine('lite-single', handleEngineOutput);
    initialization = sendAndWait('uci', (line) => line === 'uciok').catch((error) => {
      stopEngine();
      throw error;
    });
  }
  await initialization;
};

const getBestMove = async (fen, difficulty) => {
  const settings = difficultySettings[difficulty];
  if (!settings) {
    throw new Error(`Unsupported Stockfish difficulty: ${difficulty}`);
  }

  await initializeEngine();
  try {
    engine.processCommand(`setoption name Skill Level value ${settings.skillLevel}`);
    await sendAndWait('isready', (line) => line === 'readyok');

    const responsePromise = waitForLine((line) => /^bestmove\s+\S+/.test(line));
    engine.processCommand(`position fen ${fen}`);
    engine.processCommand(`go movetime ${settings.moveTime}`);
    const response = await responsePromise;
    const match = /^bestmove\s+(\S+)/.exec(response);

    if (!match) {
      throw new Error(`Unexpected Stockfish response: ${response}`);
    }

    return match[1];
  } catch (error) {
    stopEngine();
    throw error;
  }
};

export const findBestMove = (fen, difficulty) => {
  const result = requestQueue.then(() => getBestMove(fen, difficulty));
  requestQueue = result.catch((error) => {
    console.error('Stockfish request failed:', error.message);
  });
  return result;
};

export const shutdownStockfish = () => {
  stopEngine();
};

process.once('exit', shutdownStockfish);
