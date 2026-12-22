<!-- src/components/Chessboard.vue -->
<template>
  <div class="chessboard-container">
    <!-- User Session & Authentication Header Bar -->
    <div class="user-session-bar">
      <div v-if="currentUser" class="logged-in-badge">
        👤 Logged in as: <strong>{{ currentUsername }}</strong> (ID: {{ currentUser }})
        <button type="button" class="action-btn secondary" @click="togglePatternAnalysis">
          {{ showPatternAnalysis ? 'Hide Patterns' : 'My Patterns' }}
        </button>
        <button type="button" class="logout-btn" @click="logout">Logout</button>
      </div>
      <div v-else class="guest-actions">
        <span class="guest-text">Playing as Guest (Moves not saved)</span>
        <div class="auth-buttons">
          <button type="button" class="action-btn secondary" @click="openLoginModal">Login</button>
          <button type="button" class="action-btn" @click="showRegisterModal = true">Register</button>
        </div>
      </div>
    </div>

    <!-- Game Mode Settings (applied when "New Game" is pressed) -->
    <div class="game-settings">
      <label class="setting">
        Mode
        <select v-model="setupForm.mode">
          <option value="local">2 Players</option>
          <option value="ai">1 vs Computer</option>
        </select>
      </label>
      <template v-if="setupForm.mode === 'ai'">
        <label class="setting">
          Play as
          <select v-model="setupForm.humanColor">
            <option :value="COLOR.WHITE">White</option>
            <option :value="COLOR.BLACK">Black</option>
          </select>
        </label>
        <label class="setting">
          Level
          <select v-model="setupForm.difficulty">
            <option v-for="level in DIFFICULTIES" :key="level.id" :value="level.id">
              {{ level.label }}
            </option>
          </select>
        </label>
      </template>
      <button type="button" class="action-btn" @click="startNewGame">New Game</button>
    </div>

    <!-- Active Turn Status Bar -->
    <div 
      class="status-bar" 
      :class="[
        board.activeColor === COLOR.WHITE ? 'white' : 'black',
        { 'check-status': isCheck, 'mate-status': isGameOver }
      ]"
    >
      <span v-if="isCheckmate">
        CHECKMATE! {{ winningPlayerName }} Wins!
      </span>
      <span v-else-if="isStalemate">
        STALEMATE! Game ends in a draw.
      </span>
      <span v-else-if="isCheck">
        Turn: <strong>{{ activePlayerName }}</strong>
        <span class="check-warning"> (CHECK)</span>
      </span>
      <span v-else>
        Turn: <strong>{{ activePlayerName }}</strong>
      </span>
    </div>

    <!-- Engine status / errors -->
    <div class="engine-note" role="status" aria-live="polite">
      <span v-if="isAiThinking">
        {{ engineStatus === 'loading' ? 'Loading Stockfish…' : 'Computer is thinking…' }}
      </span>
      <span v-else-if="isMoveBeingReviewed">
        Checking this move for major risks…
      </span>
    </div>
    <div v-if="engineError" class="engine-error">
      <span>{{ engineError }}</span>
      <button type="button" class="action-btn secondary" @click="requestAiMove">Retry</button>
    </div>

    <div class="board-layout">
      <div class="chessboard">
        <div
          v-for="(index, pos) in squareOrder"
          :key="index"
          class="square"
          :class="[
            isDark(index) ? 'dark' : 'light',
            {
              'selected': selectedSquare === index,
              'highlight': possibleMoves.includes(index),
              'in-check': index === checkedKingIndex
            }
          ]"
          @click="handleSquareClick(index)"
        >
          <!-- Move indicator dot for empty target squares -->
          <span
            v-if="possibleMoves.includes(index) && !getPiece(index)"
            class="move-dot"
          ></span>

          <!-- Chess piece icon -->
          <span
            v-if="getPiece(index)"
            class="piece"
            :class="getPiece(index).color === COLOR.WHITE ? 'white-piece' : 'black-piece'"
          >
            {{ getPiece(index).symbol }}
          </span>

          <!-- Rank labels (1-8) -->
          <span v-if="pos % 8 === 0" class="label rank-label">
            {{ getRankLabel(index) }}
          </span>

          <!-- File labels (A-H) -->
          <span v-if="Math.floor(pos / 8) === 7" class="label file-label">
            {{ getFileLabel(index) }}
          </span>
        </div>

        <!-- Pawn Promotion Selection Menu -->
        <div v-if="promotionMove" class="promotion-menu">
          <button
            v-for="option in promotionOptions"
            :key="option.type"
            type="button"
            class="promotion-option"
            :disabled="isMoveBeingReviewed"
            @click="completePromotion(option.type)"
          >
            {{ option.label }}
          </button>
        </div>

        <!-- Game Over Modal Overlay -->
        <div v-if="isGameOver" class="game-over-overlay">
          <div class="game-over-modal">
            <h2 v-if="isCheckmate">Checkmate!</h2>
            <h2 v-else>Stalemate</h2>
            <p v-if="isCheckmate">{{ winningPlayerName }} wins the game.</p>
            <p v-else>No legal moves remaining. The game is a draw.</p>
            <button type="button" class="restart-btn" @click="restartGame">Play Again</button>
          </div>
        </div>
      </div>

      <aside v-if="showMoveLog" class="move-log" aria-label="Move log">
        <div class="move-log-header">
          <h2>Move Log</h2>
          <button
            type="button"
            class="move-log-toggle"
            :aria-expanded="showMoveLog"
            @click="showMoveLog = false"
          >
            Hide
          </button>
        </div>
        <p v-if="moveLog.length === 0" class="move-log-empty">Moves will appear here.</p>
        <ol v-else class="move-log-list">
          <li v-for="move in moveLog" :key="move.number">
            <span class="move-log-number">{{ move.number }}.</span>
            <span>{{ move.white || '...' }}</span>
            <span>{{ move.black }}</span>
          </li>
        </ol>
      </aside>
      <button
        v-else
        type="button"
        class="move-log-toggle move-log-open"
        :aria-expanded="showMoveLog"
        @click="showMoveLog = true"
      >
        Show move log
      </button>
    </div>

    <section
      v-if="showPatternAnalysis"
      class="pattern-analysis"
      aria-labelledby="pattern-analysis-title"
      aria-live="polite"
    >
      <div class="pattern-analysis-header">
        <h2 id="pattern-analysis-title">Your Move Patterns</h2>
        <button
          type="button"
          class="move-log-toggle"
          :disabled="patternAnalysisLoading"
          @click="loadPatternAnalysis"
        >
          {{ patternAnalysisLoading ? 'Analyzing…' : 'Refresh' }}
        </button>
      </div>
      <p v-if="patternAnalysisLoading" class="pattern-analysis-message">
        Reviewing your saved games and recent moves with Stockfish…
      </p>
      <p v-else-if="patternAnalysisError" class="error-msg pattern-analysis-message">
        {{ patternAnalysisError }}
      </p>
      <template v-else-if="patternAnalysis">
        <p class="pattern-analysis-summary">
          Analyzed {{ patternAnalysis.gamesAnalyzed }} saved games and
          {{ patternAnalysis.totalUserMoves }} of your moves.
        </p>
        <p class="pattern-analysis-message">
          Fork and pin scan: {{ patternAnalysis.tacticalPositionsAnalyzed }} recent positions.
        </p>
        <div class="pattern-analysis-columns">
          <div>
            <h3>Common Openings</h3>
            <ul v-if="patternAnalysis.openings.length" class="pattern-analysis-list">
              <li v-for="opening in patternAnalysis.openings" :key="opening.name">
                <span>{{ opening.name }}</span><strong>{{ opening.count }} game(s)</strong>
              </li>
            </ul>
            <p v-else class="pattern-analysis-message">No saved games yet.</p>
          </div>
          <div>
            <h3>Tactical Patterns</h3>
            <ul v-if="patternAnalysis.tactics.length" class="pattern-analysis-list">
              <li v-for="tactic in patternAnalysis.tactics" :key="tactic.name">
                <span>{{ tactic.name }}</span><strong>{{ tactic.count }}</strong>
              </li>
            </ul>
            <p v-else class="pattern-analysis-message">No recognized tactics in saved moves yet.</p>
          </div>
        </div>
      </template>
    </section>

    <div class="mascot-widget">
      <section v-if="catHintHistoryOpen" class="cat-hint-history" aria-label="Cat hint history">
        <h2>Hints this game</h2>
        <p v-if="catHintHistory.length === 0" class="pattern-analysis-message">
          The cat has not shared any hints yet.
        </p>
        <ol v-else>
          <li v-for="entry in catHintHistory" :key="entry.id">{{ entry.message }}</li>
        </ol>
      </section>
      <div v-if="mascotMessage" class="speech-bubble" role="status" aria-live="polite">
        {{ mascotMessage }}
      </div>
      <div v-if="pendingCriticalMove" class="cat-move-actions" role="group" aria-label="Move warning choices">
        <button type="button" class="action-btn" @click="confirmCriticalMove">Play anyway</button>
        <button type="button" class="action-btn secondary" @click="cancelCriticalMove">
          Choose another move
        </button>
      </div>
      <button
        type="button"
        class="cat-history-toggle"
        :aria-expanded="catHintHistoryOpen"
        @click="catHintHistoryOpen = !catHintHistoryOpen"
      >
        Hint history ({{ catHintHistory.length }})
      </button>
      <div class="pirate-cat-wrap">
        <button
          type="button"
          class="pirate-cat"
          aria-label="Ask the pirate cat for a chess tip or a meow"
          :aria-expanded="Boolean(mascotMessage)"
          :disabled="isMoveBeingReviewed || Boolean(pendingCriticalMove)"
          @click="showMascotMessage"
        >
          <svg viewBox="0 0 128 128" aria-hidden="true">
            <path d="M18 45 13 14l29 18M110 45l5-31-29 18" fill="#38251f" stroke="#241713" stroke-width="4" stroke-linejoin="round" />
            <path d="m22 34 14 8-16 7m72-15-14 8 16 7" fill="#d77e72" />
            <path d="M18 54c0-22 19-36 46-36s46 14 46 36v20c0 27-21 43-46 43S18 101 18 74z" fill="#e9ad5b" stroke="#38251f" stroke-width="4" />
            <path d="M20 52c16-5 32-5 49 0m31 0c6-1 12-3 17-6" fill="none" stroke="#241713" stroke-width="6" stroke-linecap="round" />
            <path d="M34 59c7-8 19-8 26 0-7 9-19 9-26 0" fill="#fff4d6" stroke="#38251f" stroke-width="3" />
            <ellipse cx="47" cy="59" rx="3" ry="5" fill="#38251f" />
            <path d="M68 50c6-11 27-13 37-3l-5 20c-9 7-25 5-33-4z" fill="#241713" stroke="#38251f" stroke-width="3" />
            <path d="m64 78 7 5 7-5-7-5z" fill="#8f4036" stroke="#38251f" stroke-width="2" />
            <path d="M71 83c-1 8-8 11-14 8m14-8c1 8 8 11 14 8" fill="none" stroke="#38251f" stroke-width="3" stroke-linecap="round" />
            <path d="M25 92c11 9 23 14 39 15 16-1 28-6 39-15l-5 21c-11 8-22 12-34 12s-23-4-34-12z" fill="#b63f36" stroke="#38251f" stroke-width="3" stroke-linejoin="round" />
            <path d="m92 101 15 5-12 8" fill="#d95746" stroke="#38251f" stroke-width="3" stroke-linejoin="round" />
          </svg>
        </button>
        <button
          type="button"
          class="cat-mode-toggle"
          aria-label="Helper Cat mode"
          :aria-pressed="isHelperCat"
          :title="`Switch to ${isHelperCat ? 'Meowing Cat' : 'Helper Cat'} mode`"
          :disabled="isMoveBeingReviewed || Boolean(pendingCriticalMove)"
          @click="isHelperCat = !isHelperCat"
        >
          {{ isHelperCat ? 'HELPER CAT' : 'MEOWING' }}
        </button>
      </div>
    </div>

      <!-- Login Modal Overlay -->
      <div v-if="showLoginModal" class="game-over-overlay">
        <div class="game-over-modal auth-modal">
          <h2>Log In</h2>
          <p>Enter your credentials to access your account.</p>
          
          <form @submit.prevent="handleLogin" class="auth-form">
            <input type="email" v-model="loginForm.email" placeholder="Email" required />
            <input type="password" v-model="loginForm.password" placeholder="Password" required />
            
            <div class="forgot-link-row">
              <button type="button" class="text-link-btn" @click="openResetModal">
                Forgot password?
              </button>
            </div>

            <p v-if="loginError" class="error-msg">{{ loginError }}</p>
            <p v-if="loginSuccessMsg" class="success-msg">{{ loginSuccessMsg }}</p>

            <div class="modal-buttons">
              <button type="button" class="cancel-btn" @click="showLoginModal = false">Cancel</button>
              <button type="submit" class="submit-btn">Login</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Existing accounts set recovery questions after logging in -->
      <div v-if="showSecuritySetupModal" class="game-over-overlay">
        <div class="game-over-modal auth-modal">
          <h2>Set Up Password Recovery</h2>
          <p>Choose a question and answer so you can reset your password without email.</p>

          <form @submit.prevent="handleSaveSecurityQuestion" class="auth-form">
            <input
              type="password"
              v-model="securitySetupForm.currentPassword"
              placeholder="Current Password"
              required
            />
            <select v-model="securitySetupForm.securityQuestion" required>
              <option disabled value="">Choose a security question</option>
              <option
                v-for="question in securityQuestionOptions"
                :key="question.value"
                :value="question.value"
              >
                {{ question.label }}
              </option>
            </select>
            <input
              type="text"
              v-model="securitySetupForm.securityAnswer"
              placeholder="Your answer"
              autocomplete="off"
              required
            />

            <p v-if="securitySetupError" class="error-msg">{{ securitySetupError }}</p>

            <div class="modal-buttons">
              <button type="submit" class="submit-btn">Save Recovery Question</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Password Reset Modal Overlay -->
      <div v-if="showResetModal" class="game-over-overlay">
        <div class="game-over-modal auth-modal">
          <h2>Reset Password</h2>

          <!-- Step 1: Look up the account's security question -->
          <form v-if="resetStep === 1" @submit.prevent="handleRequestReset" class="auth-form">
            <p>Enter your registered email address to view your security question.</p>
            <input type="email" v-model="resetForm.email" placeholder="Registered Email" required />

            <p v-if="resetError" class="error-msg">{{ resetError }}</p>

            <div class="modal-buttons">
              <button type="button" class="cancel-btn" @click="backToLogin">Back to Login</button>
              <button type="submit" class="submit-btn">Show Question</button>
            </div>
          </form>

          <!-- Step 2: Answer the question and choose a new password -->
          <form v-else @submit.prevent="handleConfirmReset" class="auth-form">
            <p>Answer your security question and choose a new password.</p>
            <p class="security-question">{{ resetForm.securityQuestion }}</p>
            <input
              type="text"
              v-model="resetForm.securityAnswer"
              placeholder="Your answer"
              autocomplete="off"
              required
            />
            <input type="password" v-model="resetForm.newPassword" placeholder="New Password" required />
            <input type="password" v-model="resetForm.confirmPassword" placeholder="Confirm New Password" required />

            <p v-if="resetError" class="error-msg">{{ resetError }}</p>

            <div class="modal-buttons">
              <button type="button" class="cancel-btn" @click="resetStep = 1">Back</button>
              <button type="submit" class="submit-btn">Update Password</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Registration Modal Overlay -->
      <div v-if="showRegisterModal" class="game-over-overlay">
        <div class="game-over-modal auth-modal">
          <h2>Create an Account</h2>
          <p>Register to start saving your games and moves to the database.</p>
          
          <form @submit.prevent="handleRegister" class="auth-form">
            <input type="text" v-model="regForm.username" placeholder="Username" required />
            <input type="email" v-model="regForm.email" placeholder="Email" required />
            <input type="password" v-model="regForm.password" placeholder="Password" required />
            <select v-model="regForm.securityQuestion" required>
              <option disabled value="">Choose a security question</option>
              <option
                v-for="question in securityQuestionOptions"
                :key="question.value"
                :value="question.value"
              >
                {{ question.label }}
              </option>
            </select>
            <input
              type="text"
              v-model="regForm.securityAnswer"
              placeholder="Security answer (used for password recovery)"
              autocomplete="off"
              required
            />
            
            <p v-if="regError" class="error-msg">{{ regError }}</p>

            <div class="modal-buttons">
              <button type="button" class="cancel-btn" @click="showRegisterModal = false">Cancel</button>
              <button type="submit" class="submit-btn">Register & Login</button>
            </div>
          </form>
        </div>
      </div>
    </div>
</template>

<script setup>
import { shallowRef, ref, computed, onMounted, onBeforeUnmount, triggerRef } from 'vue';
import { Board } from '../chess_core/board.js';
import { COLOR, PIECE_TYPE } from '../chess_core/piece.js';
import { getMoveLossCentipawns, StockfishEngine, DIFFICULTIES } from '../chess_core/engine.js';
import { uciToMove, moveToUci, indexToSquareName, getAllLegalMoves } from '../chess_core/uci.js';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

const board = shallowRef(new Board());
const selectedSquare = ref(null);
const possibleMoves = ref([]);
const promotionMove = ref(null);
const showMoveLog = ref(false);
const mascotMessage = ref('');
const isMoveBeingReviewed = ref(false);
const isHelperCat = ref(true);
const pendingCriticalMove = ref(null);
const catHintHistory = ref([]);
const catHintHistoryOpen = ref(false);
let nextCatHintId = 0;
let nextMascotMessage = 0;
let hintEngine = null;
let catHintRequestId = 0;
const criticalMoveThresholdCp = 200;
const mascotMessages = [
  'Meow! Arrr you ready to play?',
  'Tip: Control the center with pawns and pieces.',
  'Mrrrow! Keep your king safe, matey.',
  'Tip: Develop your knights and bishops before launching an attack.',
  'Meow! A good nap is also a winning strategy.',
  'Tip: Before each move, check what your opponent is threatening.',
  'Arrr! Look for checks, captures, and threats.',
  'Tip: Castle early when it is safe to tuck your king away.'
];

const setMascotMessage = (message, { record = true } = {}) => {
  mascotMessage.value = message;
  if (record) catHintHistory.value.push({ id: ++nextCatHintId, message });
};

const showMascotMessage = () => {
  catHintRequestId += 1;
  hintEngine?.cancel();
  setMascotMessage(mascotMessages[nextMascotMessage]);
  nextMascotMessage = (nextMascotMessage + 1) % mascotMessages.length;
};

const getSanForUci = (fen, uci) => {
  const move = uciToMove(uci);
  if (!move) return '';
  const suggestionBoard = new Board(fen);
  if (!suggestionBoard.movePiece(move.from, move.to, move.promotion ?? undefined)) return '';
  const history = suggestionBoard.pgnHistory;
  return history[history.length - 1]?.san || '';
};

const reviewMoveBeforeApplying = async (fen, selectedIndex) => {
  const requestId = ++catHintRequestId;
  if (!hintEngine) hintEngine = new StockfishEngine();
  setMascotMessage('Let me check this position before you move, matey...', { record: false });

  try {
    const analysis = await hintEngine.analyzePosition(fen, { movetime: 100, skill: 20 });
    if (requestId !== catHintRequestId) return;
    if (!analysis?.bestMove) {
      setMascotMessage('I could not find a legal move in this position, matey!');
      return;
    }

    const suggestedMove = uciToMove(analysis.bestMove);
    const san = getSanForUci(fen, analysis.bestMove);
    if (!suggestedMove || !san) {
      setMascotMessage("I could not read the engine's suggestion just now, matey!");
      return;
    }

    const fromSquare = indexToSquareName(suggestedMove.from);
    const toSquare = indexToSquareName(suggestedMove.to);
    const castlingSide = san === 'O-O-O'
      ? 'queenside castling'
      : san === 'O-O'
        ? 'kingside castling'
        : null;
    const moveDescription = castlingSide
      ? `${castlingSide} (${san}): move your king from ${fromSquare} to ${toSquare}; the rook moves automatically.`
      : `${san}: move the piece on ${fromSquare} to ${toSquare}.`;
    const message = suggestedMove.from === selectedIndex
      ? `Arrr, this piece has a strong move: ${moveDescription} That is Stockfish's top choice in a quick check.`
      : `My top move is ${moveDescription} Select that piece before you move.`;
    setMascotMessage(message);
  } catch (error) {
    console.error('Obsolete cat position analysis failed:', error);
    if (requestId === catHintRequestId) {
      setMascotMessage('I could not check this position just now. Keep watching for threats, matey!');
    }
  }
};

const describeMove = (fen, uci) => {
  const move = uciToMove(uci);
  const san = getSanForUci(fen, uci);
  if (!move || !san) return '';

  const from = indexToSquareName(move.from);
  const to = indexToSquareName(move.to);
  if (['O-O', 'O-O-O'].includes(san.replace(/[+#]$/, ''))) {
    return `${san} (castling: move the king from ${from} to ${to}; the rook moves automatically)`;
  }
  return `${san} (${from} to ${to})`;
};

const applyHumanMove = (from, to, promotionType = null) => {
  const moved = board.value.movePiece(from, to, promotionType ?? undefined);
  if (!moved) {
    console.error('Could not apply the selected legal move.');
    setMascotMessage('I could not apply that move. Please choose another one.');
    return false;
  }

  pendingCriticalMove.value = null;
  saveMoveToDB(currentUser.value);
  selectedSquare.value = null;
  possibleMoves.value = [];
  promotionMove.value = null;
  triggerRef(board);
  requestAiMove();
  return true;
};

const reviewSelectedMove = async (from, to, promotionType = null) => {
  if (!isHelperCat.value) {
    applyHumanMove(from, to, promotionType);
    return;
  }

  const beforeFen = board.value.toFEN();
  const candidateBoard = new Board(beforeFen);
  if (!candidateBoard.movePiece(from, to, promotionType ?? undefined)) {
    console.error('The selected move was no longer legal during review.');
    setMascotMessage('I could not check that move. Please select it again.');
    return;
  }

  const requestId = ++catHintRequestId;
  if (!hintEngine) hintEngine = new StockfishEngine();
  isMoveBeingReviewed.value = true;
  mascotMessage.value = '';

  try {
    const analysis = await hintEngine.analyzePosition(beforeFen, { movetime: 150, skill: 20 });
    if (requestId !== catHintRequestId) return;
    if (!analysis?.bestMove || !Number.isFinite(analysis.scoreCp)) {
      throw new Error('Stockfish did not return a usable evaluation for the current position');
    }

    const afterAnalysis = await hintEngine.analyzePosition(candidateBoard.toFEN(), {
      movetime: 150,
      skill: 20,
    });
    if (requestId !== catHintRequestId) return;
    if (!afterAnalysis || !Number.isFinite(afterAnalysis.scoreCp)) {
      throw new Error('Stockfish did not return a usable evaluation after the selected move');
    }

    const lossCentipawns = getMoveLossCentipawns(analysis.scoreCp, afterAnalysis.scoreCp);
    const playedUci = moveToUci(from, to, promotionType);
    if (playedUci !== analysis.bestMove && lossCentipawns >= criticalMoveThresholdCp) {
      const consequence = lossCentipawns >= 10000
        ? 'could allow a forced checkmate'
        : 'could seriously worsen your position';
      const alternative = describeMove(beforeFen, analysis.bestMove);
      pendingCriticalMove.value = { from, to, promotionType };
      setMascotMessage(
        `Careful, matey! This move ${consequence}.${alternative ? ` Stockfish suggests ${alternative} instead.` : ''}`
      );
      return;
    }

    applyHumanMove(from, to, promotionType);
  } catch (error) {
    console.error('Move safety analysis failed:', error);
    if (requestId === catHintRequestId) {
      setMascotMessage('I could not check that move, so I will play it as you chose.');
      applyHumanMove(from, to, promotionType);
    }
  } finally {
    if (requestId === catHintRequestId) isMoveBeingReviewed.value = false;
  }
};

const confirmCriticalMove = () => {
  const move = pendingCriticalMove.value;
  if (!move) return;
  pendingCriticalMove.value = null;
  applyHumanMove(move.from, move.to, move.promotionType);
};

const cancelCriticalMove = () => {
  pendingCriticalMove.value = null;
  selectedSquare.value = null;
  possibleMoves.value = [];
  promotionMove.value = null;
};

const loadPatternAnalysis = async () => {
  if (!currentSessionToken.value) {
    patternAnalysisError.value = 'Please log in again to analyze your saved games.';
    return;
  }

  patternAnalysisLoading.value = true;
  patternAnalysisError.value = '';
  try {
    const response = await fetch('${API_URL}/api/analytics/patterns', {
      headers: { Authorization: `Bearer ${currentSessionToken.value}` }
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to analyze saved games');
    }
    patternAnalysis.value = data;
  } catch (err) {
    patternAnalysisError.value = err.message;
  } finally {
    patternAnalysisLoading.value = false;
  }
};

const togglePatternAnalysis = async () => {
  showPatternAnalysis.value = !showPatternAnalysis.value;
  if (showPatternAnalysis.value && !patternAnalysis.value) {
    await loadPatternAnalysis();
  }
};

// Game mode state. "setupForm" holds what the selects show; "gameConfig" is what the
// current game is actually using (it only changes when a new game starts).
const setupForm = ref({ mode: 'ai', humanColor: COLOR.WHITE, difficulty: 'medium' });
const gameConfig = ref({ ...setupForm.value });
const isAiThinking = ref(false);
const engineStatus = ref('idle'); // 'idle' | 'loading' | 'ready'
const engineError = ref('');
let engine = null;
let aiRequestId = 0; // bumped to invalidate any in-flight engine request

// User Session State
const currentUser = ref(null); // null = guest mode
const currentUsername = ref('');
const currentGameId = ref(null);
const currentSessionToken = ref('');
const showPatternAnalysis = ref(false);
const patternAnalysisLoading = ref(false);
const patternAnalysisError = ref('');
const patternAnalysis = ref(null);

// Login Form State
const showLoginModal = ref(false);
const loginForm = ref({ email: '', password: '' });
const loginError = ref('');
const loginSuccessMsg = ref('');

// Password Reset Form State
const showResetModal = ref(false);
const resetStep = ref(1);
const resetForm = ref({ email: '', securityQuestion: '', securityAnswer: '', newPassword: '', confirmPassword: '' });
const resetError = ref('');
const showSecuritySetupModal = ref(false);
const securitySetupForm = ref({ email: '', currentPassword: '', securityQuestion: '', securityAnswer: '' });
const securitySetupError = ref('');

// Registration Form State
const showRegisterModal = ref(false);
const regForm = ref({ username: '', email: '', password: '', securityQuestion: '', securityAnswer: '' });
const regError = ref('');

const securityQuestionOptions = [
  { value: 'first_pet', label: 'What was the name of your first pet?' },
  { value: 'first_school', label: 'What was the name of your first school?' },
  { value: 'birth_city', label: 'In what city were you born?' },
  { value: 'childhood_friend', label: 'What was the first name of a childhood friend?' }
];

const promotionOptions = [
  { type: PIECE_TYPE.QUEEN, label: 'Queen' },
  { type: PIECE_TYPE.ROOK, label: 'Rook' },
  { type: PIECE_TYPE.BISHOP, label: 'Bishop' },
  { type: PIECE_TYPE.KNIGHT, label: 'Knight' },
];

const getPiece = (index) => board.value.getPieceByIndex(index);
const getRow = (index) => Math.floor((index - 1) / 8);
const getCol = (index) => (index - 1) % 8;
const isDark = (index) => (getRow(index) + getCol(index)) % 2 === 1;
const getRankLabel = (index) => 8 - getRow(index);
const getFileLabel = (index) => String.fromCharCode(97 + getCol(index));

const checkedKingIndex = computed(() => board.value.getCheckedKingIndex());
const moveLog = computed(() => {
  const moves = new Map();
  for (const move of board.value.pgnHistory) {
    if (!moves.has(move.moveNumber)) {
      moves.set(move.moveNumber, { number: move.moveNumber, white: '', black: '' });
    }
    moves.get(move.moveNumber)[move.color === COLOR.WHITE ? 'white' : 'black'] = move.san;
  }
  return Array.from(moves.values());
});

// Game mode helpers
const isAiGame = computed(() => gameConfig.value.mode === 'ai');
const aiColor = computed(() =>
  gameConfig.value.humanColor === COLOR.WHITE ? COLOR.BLACK : COLOR.WHITE
);
const isHumanTurn = computed(() => !isAiGame.value || board.value.activeColor !== aiColor.value);

// When the human plays Black, the board is shown from Black's side.
const isFlipped = computed(() => isAiGame.value && gameConfig.value.humanColor === COLOR.BLACK);
const squareOrder = computed(() =>
  Array.from({ length: 64 }, (_, i) => (isFlipped.value ? 64 - i : i + 1))
);

const playerLabel = (color) => {
  const base = color === COLOR.WHITE ? 'White' : 'Black';
  if (!isAiGame.value) return base;
  return color === aiColor.value ? `${base} (Computer)` : `${base} (You)`;
};

// Game State Indicators
const activePlayerName = computed(() => playerLabel(board.value.activeColor));
const winningPlayerName = computed(() =>
  playerLabel(board.value.activeColor === COLOR.WHITE ? COLOR.BLACK : COLOR.WHITE)
);
const isCheck = computed(() => board.value.isInCheck());
const isCheckmate = computed(() => board.value.isCheckmate());
const isStalemate = computed(() => board.value.isStalemate());
const isGameOver = computed(() => isCheckmate.value || isStalemate.value);

// --- MODAL NAVIGATION HELPERS ---
const openLoginModal = () => {
  loginError.value = '';
  loginSuccessMsg.value = '';
  showLoginModal.value = true;
};

const openResetModal = () => {
  showLoginModal.value = false;
  resetStep.value = 1;
  resetError.value = '';
  resetForm.value = {
    email: loginForm.value.email || '',
    securityQuestion: '',
    securityAnswer: '',
    newPassword: '',
    confirmPassword: ''
  };
  showResetModal.value = true;
};

const backToLogin = () => {
  showResetModal.value = false;
  showLoginModal.value = true;
};

// --- AUTHENTICATION HANDLERS ---
const handleLogin = async () => {
  loginError.value = '';
  loginSuccessMsg.value = '';
  try {
    const response = await fetch(`${API_URL}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(loginForm.value)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to login');
    }

    currentUser.value = data.id;
    currentUsername.value = data.username;
    currentSessionToken.value = data.sessionToken || '';
    patternAnalysis.value = null;
    patternAnalysisError.value = '';
    showLoginModal.value = false;
    if (!data.hasSecurityQuestion) {
      securitySetupForm.value = {
        email: loginForm.value.email,
        currentPassword: '',
        securityQuestion: '',
        securityAnswer: ''
      };
      securitySetupError.value = '';
      showSecuritySetupModal.value = true;
    }
    loginForm.value = { email: '', password: '' };

    initializeGameInDB();
  } catch (err) {
    loginError.value = err.message;
  }
};

const handleRequestReset = async () => {
  resetError.value = '';
  try {
    const response = await fetch(`${API_URL}/api/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: resetForm.value.email })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to look up security question');
    }

    resetForm.value.securityQuestion = data.securityQuestion;
    resetStep.value = 2;
  } catch (err) {
    resetError.value = err.message;
  }
};

const handleSaveSecurityQuestion = async () => {
  securitySetupError.value = '';
  try {
    const response = await fetch(`${API_URL}/api/security-question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(securitySetupForm.value)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to save security question');
    }

    showSecuritySetupModal.value = false;
    securitySetupForm.value = {
      email: '',
      currentPassword: '',
      securityQuestion: '',
      securityAnswer: ''
    };
  } catch (err) {
    securitySetupError.value = err.message;
  }
};

const handleConfirmReset = async () => {
  resetError.value = '';

  if (resetForm.value.newPassword !== resetForm.value.confirmPassword) {
    resetError.value = 'Passwords do not match.';
    return;
  }

  try {
    const response = await fetch(`${API_URL}/api/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: resetForm.value.email,
        securityAnswer: resetForm.value.securityAnswer,
        newPassword: resetForm.value.newPassword
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to reset password');
    }

    // Return to login modal with pre-filled email and confirmation message
    showResetModal.value = false;
    loginForm.value.email = resetForm.value.email;
    loginForm.value.password = '';
    loginError.value = '';
    loginSuccessMsg.value = 'Password reset! Please log in with your new password.';
    showLoginModal.value = true;
  } catch (err) {
    resetError.value = err.message;
  }
};

const handleRegister = async () => {
  regError.value = '';
  try {
    const response = await fetch(`${API_URL}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(regForm.value)
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Failed to register');
    }

    currentUser.value = data.id;
    currentUsername.value = data.username;
    currentSessionToken.value = data.sessionToken || '';
    patternAnalysis.value = null;
    patternAnalysisError.value = '';
    showRegisterModal.value = false;
    regForm.value = { username: '', email: '', password: '', securityQuestion: '', securityAnswer: '' };

    initializeGameInDB();
  } catch (err) {
    regError.value = err.message;
  }
};

const logout = () => {
  currentUser.value = null;
  currentUsername.value = '';
  currentGameId.value = null;
  currentSessionToken.value = '';
  showPatternAnalysis.value = false;
  patternAnalysis.value = null;
  patternAnalysisError.value = '';
  resetGame(gameConfig.value);
};

// --- DATABASE INTEGRATION ---
const initializeGameInDB = async () => {
  if (!currentUser.value) return;

  try {
    // Against the computer, the logged-in user is whichever colour they chose;
    // the computer's side is stored as null.
    const humanIsBlack = isAiGame.value && gameConfig.value.humanColor === COLOR.BLACK;
    const response = await fetch(`${API_URL}/api/games`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        whitePlayerId: humanIsBlack ? null : currentUser.value,
        blackPlayerId: humanIsBlack ? currentUser.value : null
      })
    });
    const gameData = await response.json();
    currentGameId.value = gameData.id;
    console.log("Game created in PostgreSQL with ID:", currentGameId.value);
  } catch (err) {
    console.error("Error connecting to backend to create game:", err);
  }
};

// Saves the move that was just played (taken from the move log). Pass the
// user's id for human moves, or null for the computer's moves.
const saveMoveToDB = async (playerId) => {
  if (!currentUser.value || !currentGameId.value) return;

  try {
    const history = board.value.pgnHistory;
    const lastMove = history[history.length - 1];
    const currentFen = board.value.toFEN ? board.value.toFEN() : '';
    await fetch(`${API_URL}/api/moves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gameId: currentGameId.value,
        playerId,
        moveNumber: lastMove?.moveNumber || board.value.fullMoveNumber || 1,
        sanMove: lastMove?.san || 'move',
        fenAfterMove: currentFen
      })
    });
    console.log("Move saved to database.");
  } catch (err) {
    console.error("Error saving move to database:", err);
  }
};

onMounted(() => {
  initializeGameInDB();
});

onBeforeUnmount(() => {
  aiRequestId += 1;
  engine?.terminate();
  engine = null;
  catHintRequestId += 1;
  hintEngine?.terminate();
  hintEngine = null;
});

// --- COMPUTER OPPONENT (STOCKFISH) ---
const cancelAi = () => {
  aiRequestId += 1;
  isAiThinking.value = false;
  engine?.cancel();
};

const requestAiMove = async () => {
  if (!isAiGame.value || isGameOver.value || board.value.activeColor !== aiColor.value) return;

  const requestId = ++aiRequestId;
  const currentBoard = board.value;
  const level = DIFFICULTIES.find((d) => d.id === gameConfig.value.difficulty) || DIFFICULTIES[2];

  isAiThinking.value = true;
  engineError.value = '';
  selectedSquare.value = null;
  possibleMoves.value = [];

  try {
    if (!engine) engine = new StockfishEngine();
    if (engineStatus.value !== 'ready') {
      engineStatus.value = 'loading';
      await engine.init();
      engineStatus.value = 'ready';
    }
    if (requestId !== aiRequestId) return;

    const uci = await engine.getBestMove(currentBoard.toFEN(), {
      movetime: level.movetime,
      skill: level.skill
    });
    if (requestId !== aiRequestId || board.value !== currentBoard) return;

    // Apply the engine's move. If it is missing or the board rejects it, fall back to
    // a random legal move so the game can never get stuck.
    const parsed = uciToMove(uci);
    let applied = parsed
      ? currentBoard.movePiece(parsed.from, parsed.to, parsed.promotion ?? undefined)
      : false;

    if (!applied) {
      const legalMoves = getAllLegalMoves(currentBoard);
      if (legalMoves.length > 0) {
        const pick = legalMoves[Math.floor(Math.random() * legalMoves.length)];
        applied = currentBoard.movePiece(pick.from, pick.to);
      }
    }

    if (applied) {
      saveMoveToDB(null);
      triggerRef(board);
    }
  } catch (err) {
    if (requestId === aiRequestId) {
      console.error('Stockfish error:', err);
      engine?.terminate();
      engine = null;
      engineStatus.value = 'idle';
      engineError.value =
        'Could not start the Stockfish engine. Check that public/stockfish/ contains stockfish.js and stockfish.wasm.';
    }
  } finally {
    if (requestId === aiRequestId) isAiThinking.value = false;
  }
};

const isPromotionMove = (fromIndex, toIndex) => {
  const piece = getPiece(fromIndex);
  const destinationRow = getRow(toIndex);
  return piece?.type === PIECE_TYPE.PAWN && (destinationRow === 0 || destinationRow === 7);
};

const completePromotion = (promotionType) => {
  if (!promotionMove.value || isMoveBeingReviewed.value || pendingCriticalMove.value) return;

  const { from, to } = promotionMove.value;
  promotionMove.value = null;
  reviewSelectedMove(from, to, promotionType);
};

/**
 * TURN MANAGEMENT CLICK HANDLER
 */
const handleSquareClick = (index) => {
  // Ignore clicks while the game is over, a promotion is pending,
  // or it is the computer's turn.
  if (
    isGameOver.value ||
    promotionMove.value ||
    isMoveBeingReviewed.value ||
    pendingCriticalMove.value ||
    isAiThinking.value ||
    !isHumanTurn.value
  ) return;

  const clickedPiece = getPiece(index);

  // 1. Move piece if clicking an available move square
  if (selectedSquare.value !== null && possibleMoves.value.includes(index)) {
    if (isPromotionMove(selectedSquare.value, index)) {
      promotionMove.value = { from: selectedSquare.value, to: index };
      return;
    }

    const from = selectedSquare.value;
    reviewSelectedMove(from, index);
    return;
  }

  // 2. Deselect if clicking the same selected piece again
  if (selectedSquare.value === index) {
    selectedSquare.value = null;
    possibleMoves.value = [];
    mascotMessage.value = '';
    return;
  }

  // 3. TURN ENFORCEMENT: Only select if piece belongs to the active turn player
  if (clickedPiece && clickedPiece.color === board.value.activeColor) {
    selectedSquare.value = index;
    possibleMoves.value = board.value.getValidMovesByIndex(index);
    mascotMessage.value = '';
    return;
  }

  // 4. Reset selection when clicking empty/invalid squares
  selectedSquare.value = null;
  possibleMoves.value = [];
};

// Starts a fresh game using the given mode settings.
const resetGame = (config) => {
  cancelAi();
  catHintRequestId += 1;
  hintEngine?.cancel();
  isMoveBeingReviewed.value = false;
  pendingCriticalMove.value = null;
  mascotMessage.value = '';
  catHintHistory.value = [];
  catHintHistoryOpen.value = false;
  gameConfig.value = { ...config };
  engineError.value = '';
  board.value = new Board();
  selectedSquare.value = null;
  possibleMoves.value = [];
  promotionMove.value = null;
  engine?.newGame();
  initializeGameInDB();
  triggerRef(board);
  requestAiMove(); // does nothing unless the computer plays White
};

// "New Game" button: applies the settings currently chosen in the selects.
const startNewGame = () => resetGame(setupForm.value);

// "Play Again" in the game-over dialog: keeps the current game's settings.
const restartGame = () => resetGame(gameConfig.value);
</script>

<style scoped>
.chessboard-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  font-family: sans-serif;
}

.user-session-bar {
  width: min(700px, calc(100vw - 32px));
  box-sizing: border-box;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #f4f4f4;
  padding: 6px 12px;
  border-radius: 4px;
  border: 1px solid #ccc;
  font-size: 14px;
}

.logged-in-badge {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pattern-analysis {
  width: min(700px, calc(100vw - 32px));
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: #f4f4f4;
  color: #222;
}

.pattern-analysis-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid #ccc;
}

.pattern-analysis-header h2,
.pattern-analysis-columns h3 {
  margin: 0;
  font-size: 18px;
}

.pattern-analysis-summary,
.pattern-analysis-message {
  margin: 10px 0;
  color: #555;
  font-size: 13px;
}

.pattern-analysis-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 12px;
}

.pattern-analysis-columns h3 {
  margin-bottom: 8px;
  font-size: 15px;
}

.pattern-analysis-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
}

.pattern-analysis-list li {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.pattern-analysis-list strong {
  flex: 0 0 auto;
}

.pattern-analysis-header button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.guest-text {
  color: #666;
}

.guest-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
}

.auth-buttons {
  display: flex;
  gap: 6px;
}

.action-btn, .submit-btn {
  padding: 6px 12px;
  background: #2e7d32;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-weight: bold;
  cursor: pointer;
}

.action-btn.secondary {
  background: #1976d2;
}

.action-btn:hover, .submit-btn:hover {
  background: #1b5e20;
}

.action-btn.secondary:hover {
  background: #115293;
}

.logout-btn {
  padding: 4px 8px;
  background: #d32f2f;
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  margin-left: 8px;
}

.logout-btn:hover {
  background: #c62828;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
}

.auth-form input,
.auth-form select {
  padding: 8px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
}

.security-question {
  margin: 0;
  padding: 10px;
  background: #f4f4f4;
  border-radius: 4px;
  font-weight: bold;
}

.forgot-link-row {
  display: flex;
  justify-content: flex-end;
  margin-top: -4px;
}

.text-link-btn {
  background: none;
  border: none;
  color: #1976d2;
  font-size: 12px;
  cursor: pointer;
  padding: 0;
  text-decoration: underline;
}

.text-link-btn:hover {
  color: #0d47a1;
}

.error-msg {
  color: #d32f2f;
  font-size: 13px;
  margin: 0;
}

.success-msg {
  color: #2e7d32;
  font-size: 13px;
  margin: 0;
  font-weight: bold;
}

.modal-buttons {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.cancel-btn {
  padding: 6px 12px;
  background: #9e9e9e;
  color: #fff;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

.cancel-btn:hover {
  background: #757575;
}

.game-settings {
  width: min(700px, calc(100vw - 32px));
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: #f4f4f4;
  color: #222;
  padding: 6px 12px;
  border-radius: 4px;
  border: 1px solid #ccc;
  font-size: 14px;
}

.game-settings .setting {
  display: flex;
  align-items: center;
  gap: 6px;
}

.game-settings select {
  padding: 4px 6px;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
}

.engine-note {
  height: 20px;
  font-size: 14px;
  color: #555;
  line-height: 20px;
  text-align: center;
}

.engine-error {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 448px;
  box-sizing: border-box;
  padding: 6px 12px;
  border: 1px solid #d32f2f;
  border-radius: 4px;
  background: #fdecea;
  color: #b71c1c;
  font-size: 13px;
}

.status-bar {
  font-size: 16px;
  padding: 8px 16px;
  border-radius: 4px;
  border: 1px solid #ccc;
  background: #f4f4f4;
  width: min(700px, calc(100vw - 32px));
  box-sizing: border-box;
  text-align: center;
  transition: all 0.2s ease;
}

.status-bar.white {
  background: #ffffff;
  color: #222;
}

.status-bar.black {
  background: #222222;
  color: #fff;
  border-color: #444;
}

.status-bar.check-status {
  border-color: #e53935;
}

.status-bar.mate-status {
  background: #111;
  color: #fff;
  border-color: #000;
}

.check-warning {
  color: #e53935;
  font-weight: bold;
}

.chessboard {
  position: relative;
  display: grid;
  grid-template-columns: repeat(8, 60px);
  grid-template-rows: repeat(8, 60px);
  width: 480px;
  border: 4px solid #333;
  user-select: none;
}

.board-layout {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.move-log {
  width: 200px;
  height: min(360px, calc(100vh - 180px));
  box-sizing: border-box;
  overflow-y: auto;
  padding: 12px;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: #f4f4f4;
  color: #222;
  text-align: left;
}

.mascot-widget {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  max-width: calc(100vw - 32px);
}

.speech-bubble {
  position: relative;
  max-width: 260px;
  padding: 10px 14px;
  border: 2px solid #38251f;
  border-radius: 16px;
  background: #fffdf6;
  color: #241713;
  font-size: 14px;
  line-height: 1.4;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.2);
}

.speech-bubble::after {
  position: absolute;
  right: 28px;
  bottom: -9px;
  width: 14px;
  height: 14px;
  border-right: 2px solid #38251f;
  border-bottom: 2px solid #38251f;
  background: #fffdf6;
  content: "";
  transform: rotate(45deg);
}

.cat-hint-history {
  box-sizing: border-box;
  width: min(320px, calc(100vw - 32px));
  max-height: 220px;
  overflow-y: auto;
  padding: 10px 12px;
  border: 1px solid #38251f;
  border-radius: 12px;
  background: #fffdf6;
  color: #241713;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.2);
}

.cat-hint-history h2 {
  margin: 0 0 8px;
  font-size: 15px;
}

.cat-hint-history ol {
  margin: 0;
  padding-left: 22px;
}

.cat-hint-history li {
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.35;
}

.cat-history-toggle {
  padding: 5px 9px;
  border: 1px solid #38251f;
  border-radius: 12px;
  background: #fffdf6;
  color: #241713;
  cursor: pointer;
  font-size: 12px;
}

.cat-move-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  max-width: min(320px, calc(100vw - 32px));
}

.cat-move-actions .action-btn {
  padding: 6px 9px;
  font-size: 12px;
}

.pirate-cat {
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  filter: drop-shadow(0 3px 4px rgba(0, 0, 0, 0.3));
}

.pirate-cat svg {
  display: block;
  width: 100%;
  height: auto;
}

.pirate-cat-wrap {
  position: relative;
  width: clamp(76px, 10vw, 112px);
}

.cat-mode-toggle {
  position: absolute;
  top: 84%;
  left: 50%;
  width: 70%;
  padding: 2px 0;
  border: 1px solid #6f281f;
  border-radius: 8px;
  background: #fff0c8;
  color: #38251f;
  cursor: pointer;
  font-size: clamp(7px, 0.8vw, 9px);
  font-weight: 700;
  line-height: 1.2;
  transform: translate(-50%, -50%);
}

.cat-mode-toggle:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.cat-mode-toggle:focus-visible {
  outline: 2px solid #1976d2;
  outline-offset: 2px;
}

.pirate-cat:focus-visible {
  border-radius: 50%;
  outline: 3px solid #1976d2;
  outline-offset: 3px;
}

.move-log-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid #ccc;
}

.move-log-header h2 {
  margin: 0;
  font-size: 18px;
}

.move-log-toggle {
  padding: 6px 10px;
  border: 1px solid #999;
  border-radius: 4px;
  background: #fff;
  color: #222;
  font: inherit;
  cursor: pointer;
}

.move-log-toggle:hover {
  background: #eee;
}

.move-log-open {
  align-self: flex-start;
}

.move-log-empty {
  padding-top: 12px;
  color: #666;
  font-size: 14px;
}

.move-log-list {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 12px 0 0;
  list-style: none;
  font-family: monospace;
  font-size: 14px;
}

.move-log-list li {
  display: grid;
  grid-template-columns: 32px 1fr 1fr;
  gap: 6px;
}

.move-log-number {
  color: #666;
}

@media (max-width: 720px) {
  .board-layout {
    flex-direction: column;
    align-items: center;
  }

  .pattern-analysis-columns {
    grid-template-columns: 1fr;
  }

  .guest-actions {
    flex-wrap: wrap;
  }

  .move-log {
    width: 480px;
    height: min(180px, calc(100vh - 180px));
  }

  .move-log-open {
    align-self: center;
  }
}

.promotion-menu {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  gap: 6px;
  padding: 8px;
  background: #fff;
  border: 2px solid #333;
  transform: translate(-50%, -50%);
  z-index: 10;
  box-shadow: 0 4px 10px rgba(0,0,0,0.3);
}

.promotion-option {
  padding: 8px 12px;
  border: 1px solid #999;
  background: #f0d9b5;
  font-weight: bold;
  cursor: pointer;
}

.game-over-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 15;
}

.game-over-modal {
  background: #fff;
  padding: 20px 30px;
  border-radius: 8px;
  text-align: center;
  box-shadow: 0 4px 12px rgba(0,0,0,0.4);
}

.auth-modal {
  width: 320px;
  text-align: left;
}

.game-over-modal h2 {
  margin: 0 0 8px 0;
  color: #111;
}

.game-over-modal p {
  margin: 0 0 16px 0;
  color: #555;
  font-size: 14px;
}

.restart-btn {
  padding: 8px 16px;
  background: #2e7d32;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-weight: bold;
  cursor: pointer;
}

.restart-btn:hover {
  background: #1b5e20;
}

.square {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.light {
  background-color: #f0d9b5;
  color: #b58863;
}

.dark {
  background-color: #b58863;
  color: #f0d9b5;
}

.square.selected {
  background-color: #baca44 !important;
}

.square.highlight {
  cursor: pointer;
}

.square.highlight:has(.piece) {
  background-color: rgba(225, 0, 0, 0.55) !important;
}

.square.in-check {
  background-color: #ff5252 !important;
}

.move-dot {
  width: 18px;
  height: 18px;
  background-color: rgba(0, 0, 0, 0.25);
  border-radius: 50%;
  position: absolute;
  pointer-events: none;
}

.piece {
  font-size: 38px;
  line-height: 1;
  cursor: pointer;
  z-index: 1;
}

.white-piece {
  color: #fff;
  text-shadow: 0 0 2px #111;
}

.black-piece {
  color: #111;
}

.label {
  position: absolute;
  font-size: 11px;
  font-weight: bold;
  pointer-events: none;
}

.rank-label {
  top: 3px;
  left: 4px;
}

.file-label {
  bottom: 2px;
  right: 4px;
}
</style>