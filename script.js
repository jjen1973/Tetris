const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;
const EMPTY = null;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const nextCanvas = document.getElementById("next-canvas");
const nextCtx = nextCanvas.getContext("2d");
const holdCanvas = document.getElementById("hold-canvas");
const holdCtx = holdCanvas.getContext("2d");
const scoreEl = document.getElementById("score");
const linesEl = document.getElementById("lines");
const levelEl = document.getElementById("level");
const startBtn = document.getElementById("start-btn");
const pauseBtn = document.getElementById("pause-btn");
const holdBtn = document.getElementById("hold-btn");

const COLORS = {
  I: "#38bdf8",
  O: "#facc15",
  T: "#a78bfa",
  S: "#4ade80",
  Z: "#f87171",
  J: "#60a5fa",
  L: "#fb923c",
};

const SHAPES = {
  I: [[1, 1, 1, 1]],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
  ],
};

let board;
let currentPiece;
let nextPiece;
let holdPieceType = null;
let canHold = true;
let score = 0;
let lines = 0;
let level = 1;
let isRunning = false;
let isPaused = false;
let dropInterval = 700;
let lastTime = 0;
let dropAccumulator = 0;
let animationFrameId = null;
let audioCtx = null;

function createBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY));
}

function cloneMatrix(matrix) {
  return matrix.map((row) => [...row]);
}

function randomType() {
  const types = Object.keys(SHAPES);
  return types[Math.floor(Math.random() * types.length)];
}

function createPiece(type) {
  const matrix = cloneMatrix(SHAPES[type]);
  return {
    type,
    matrix,
    x: Math.floor((COLS - matrix[0].length) / 2),
    y: -1,
    color: COLORS[type],
  };
}

function setAudioContext() {
  if (!audioCtx) {
    const AudioC = window.AudioContext || window.webkitAudioContext;
    if (AudioC) {
      audioCtx = new AudioC();
    }
  }
}

function playTone(frequency, duration = 0.08, type = "square", volume = 0.04) {
  if (!audioCtx) return;

  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();

  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gainNode.gain.value = volume;

  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);

  oscillator.start();
  gainNode.gain.exponentialRampToValueAtTime(
    0.0001,
    audioCtx.currentTime + duration,
  );
  oscillator.stop(audioCtx.currentTime + duration);
}

function playMoveSound() {
  setAudioContext();
  playTone(220, 0.06, "square", 0.03);
}

function playRotateSound() {
  setAudioContext();
  playTone(330, 0.08, "triangle", 0.03);
}

function playLineSound() {
  setAudioContext();
  playTone(520, 0.12, "sawtooth", 0.04);
}

function playGameOverSound() {
  setAudioContext();
  playTone(120, 0.18, "sawtooth", 0.05);
  setTimeout(() => playTone(90, 0.2, "sawtooth", 0.05), 120);
}

function resetGame() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  dropInterval = 700;
  lastTime = 0;
  dropAccumulator = 0;
  holdPieceType = null;
  canHold = true;
  scoreEl.textContent = score;
  linesEl.textContent = lines;
  levelEl.textContent = level;
  currentPiece = createPiece(randomType());
  nextPiece = createPiece(randomType());
  isPaused = false;
  isRunning = true;
  pauseBtn.textContent = "Pause";
  drawHoldPiece();
  drawNextPiece();
}

function startGame() {
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  resetGame();
  animationFrameId = requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (!isRunning) return;
  isPaused = !isPaused;
  pauseBtn.textContent = isPaused ? "Resume" : "Pause";
}

function spawnPiece() {
  currentPiece = nextPiece || createPiece(randomType());
  nextPiece = createPiece(randomType());
  currentPiece.x = Math.floor((COLS - currentPiece.matrix[0].length) / 2);
  currentPiece.y = -1;
  canHold = true;

  if (collides(currentPiece)) {
    endGame();
  }

  drawNextPiece();
  drawHoldPiece();
}

function collides(piece, offsetX = 0, offsetY = 0, testMatrix = piece.matrix) {
  for (let y = 0; y < testMatrix.length; y += 1) {
    for (let x = 0; x < testMatrix[y].length; x += 1) {
      if (!testMatrix[y][x]) continue;

      const newX = piece.x + x + offsetX;
      const newY = piece.y + y + offsetY;

      if (newX < 0 || newX >= COLS || newY >= ROWS) {
        return true;
      }

      if (newY >= 0 && board[newY][newX]) {
        return true;
      }
    }
  }

  return false;
}

function mergePiece(piece) {
  piece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value) return;
      const boardY = piece.y + y;
      const boardX = piece.x + x;
      if (boardY >= 0) {
        board[boardY][boardX] = piece.color;
      }
    });
  });

  const cleared = clearCompletedRows();
  if (cleared > 0) {
    playLineSound();
  }
  spawnPiece();
}

function clearCompletedRows() {
  let cleared = 0;

  for (let y = ROWS - 1; y >= 0; y -= 1) {
    if (board[y].every(Boolean)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(EMPTY));
      cleared += 1;
      y += 1;
    }
  }

  if (cleared > 0) {
    lines += cleared;
    score += [0, 100, 300, 500, 800][cleared] * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(110, 700 - (level - 1) * 60);
    scoreEl.textContent = score;
    linesEl.textContent = lines;
    levelEl.textContent = level;
  }

  return cleared;
}

function movePiece(dx) {
  if (!isRunning || isPaused || !currentPiece) return;
  if (!collides(currentPiece, dx, 0)) {
    currentPiece.x += dx;
    playMoveSound();
  }
}

function rotatePiece() {
  if (!isRunning || isPaused || !currentPiece) return;

  const rotated = currentPiece.matrix[0].map((_, index) =>
    currentPiece.matrix.map((row) => row[index]).reverse(),
  );

  const kicks = [0, -1, 1, -2, 2];
  for (const offset of kicks) {
    if (!collides(currentPiece, offset, 0, rotated)) {
      currentPiece.matrix = rotated;
      currentPiece.x += offset;
      playRotateSound();
      return;
    }
  }
}

function hardDrop() {
  if (!isRunning || isPaused || !currentPiece) return;

  while (!collides(currentPiece, 0, 1)) {
    currentPiece.y += 1;
    score += 2;
  }

  scoreEl.textContent = score;
  mergePiece(currentPiece);
}

function stepDown() {
  if (!isRunning || isPaused || !currentPiece) return;

  if (!collides(currentPiece, 0, 1)) {
    currentPiece.y += 1;
    return;
  }

  mergePiece(currentPiece);
}

function getGhostY() {
  if (!currentPiece) return 0;
  let ghostY = currentPiece.y;
  while (!collides(currentPiece, 0, ghostY - currentPiece.y + 1)) {
    ghostY += 1;
  }
  return ghostY;
}

function drawMatrix(matrix, x, y, color, context, cellSize) {
  matrix.forEach((row, rowIndex) => {
    row.forEach((value, colIndex) => {
      if (!value) return;
      const drawX = x + colIndex;
      const drawY = y + rowIndex;
      if (drawY >= 0) {
        context.fillStyle = color;
        context.fillRect(
          drawX * cellSize,
          drawY * cellSize,
          cellSize,
          cellSize,
        );
        context.strokeStyle = "rgba(15, 23, 42, 0.45)";
        context.strokeRect(
          drawX * cellSize + 0.5,
          drawY * cellSize + 0.5,
          cellSize - 1,
          cellSize - 1,
        );
      }
    });
  });
}

function drawGhostPiece() {
  if (!currentPiece) return;

  const ghostY = getGhostY();
  const ghostColor = currentPiece.color;

  currentPiece.matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value) return;
      const drawX = currentPiece.x + x;
      const drawY = ghostY + y;
      if (drawY >= 0) {
        ctx.fillStyle = ghostColor;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(
          drawX * BLOCK_SIZE,
          drawY * BLOCK_SIZE,
          BLOCK_SIZE,
          BLOCK_SIZE,
        );
        ctx.globalAlpha = 1;
      }
    });
  });
}

function renderBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const color = board[y][x] || "#020817";
      ctx.fillStyle = color;
      ctx.fillRect(x * BLOCK_SIZE, y * BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.strokeRect(
        x * BLOCK_SIZE + 0.5,
        y * BLOCK_SIZE + 0.5,
        BLOCK_SIZE - 1,
        BLOCK_SIZE - 1,
      );
    }
  }

  drawGhostPiece();

  if (currentPiece) {
    drawMatrix(
      currentPiece.matrix,
      currentPiece.x,
      currentPiece.y,
      currentPiece.color,
      ctx,
      BLOCK_SIZE,
    );
  }
}

function drawMiniPiece(context, canvas, type) {
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!type) return;

  const matrix = SHAPES[type];
  const offsetX = Math.floor((4 - matrix[0].length) / 2);
  const offsetY = Math.floor((4 - matrix.length) / 2);

  matrix.forEach((row, y) => {
    row.forEach((value, x) => {
      if (!value) return;
      const px = (x + offsetX) * 24;
      const py = (y + offsetY) * 24;
      context.fillStyle = COLORS[type];
      context.fillRect(px, py, 24, 24);
      context.strokeStyle = "rgba(15, 23, 42, 0.45)";
      context.strokeRect(px + 0.5, py + 0.5, 23, 23);
    });
  });
}

function drawNextPiece() {
  drawMiniPiece(nextCtx, nextCanvas, nextPiece ? nextPiece.type : null);
}

function drawHoldPiece() {
  drawMiniPiece(holdCtx, holdCanvas, holdPieceType);
}

function holdCurrentPiece() {
  if (!isRunning || isPaused || !currentPiece || !canHold) return;

  if (!holdPieceType) {
    holdPieceType = currentPiece.type;
    spawnPiece();
  } else {
    const currentType = currentPiece.type;
    currentPiece = createPiece(holdPieceType);
    holdPieceType = currentType;
    currentPiece.x = Math.floor((COLS - currentPiece.matrix[0].length) / 2);
    currentPiece.y = -1;
    if (collides(currentPiece)) {
      endGame();
      return;
    }
  }

  canHold = false;
  playRotateSound();
  drawHoldPiece();
}

function gameLoop(timestamp) {
  if (!isRunning) return;

  if (!isPaused) {
    if (!lastTime) lastTime = timestamp;
    const delta = timestamp - lastTime;
    lastTime = timestamp;
    dropAccumulator += delta;

    if (dropAccumulator >= dropInterval) {
      stepDown();
      dropAccumulator = 0;
    }
  }

  renderBoard();
  animationFrameId = requestAnimationFrame(gameLoop);
}

function endGame() {
  isRunning = false;
  pauseBtn.textContent = "Pause";
  playGameOverSound();
  ctx.fillStyle = "rgba(2, 8, 23, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 30px Arial";
  ctx.textAlign = "center";
  ctx.fillText("Game Over", canvas.width / 2, canvas.height / 2 - 10);
  ctx.font = "18px Arial";
  ctx.fillText(
    "Press Start to play again",
    canvas.width / 2,
    canvas.height / 2 + 25,
  );
}

window.addEventListener("keydown", (event) => {
  if (!isRunning) return;

  const key = event.key.toLowerCase();

  if (key === "arrowleft") {
    movePiece(-1);
  } else if (key === "arrowright") {
    movePiece(1);
  } else if (key === "arrowdown") {
    stepDown();
    score += 1;
    scoreEl.textContent = score;
  } else if (key === "arrowup") {
    rotatePiece();
  } else if (key === " ") {
    event.preventDefault();
    hardDrop();
  } else if (key === "c") {
    holdCurrentPiece();
  } else if (key === "p") {
    togglePause();
  }
});

startBtn.addEventListener("click", startGame);
pauseBtn.addEventListener("click", togglePause);
holdBtn.addEventListener("click", holdCurrentPiece);

resetGame();
renderBoard();
drawNextPiece();
drawHoldPiece();
