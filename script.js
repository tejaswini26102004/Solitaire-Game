const SUITS  = ['spades','hearts','clubs','diamonds'];
const RANKS  = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const SUIT_SYMBOLS = { spades:'♠', hearts:'♥', clubs:'♣', diamonds:'♦' };

function suitColor(suit) {
  return (suit === 0 || suit === 2) ? 'dark-suit' : 'light-suit';
}

function oppositeColor(suitA, suitB) {
  const dark = s => s === 0 || s === 2;
  return dark(suitA) !== dark(suitB);
}

function buildDeck() {
  const deck = [];
  for (let s = 0; s < 4; s++) {
    for (let r = 0; r < 13; r++) {
      deck.push({ suit: s, rank: r, faceUp: false });
    }
  }
  return deck;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function dealWinnableHand() {
  let attempts = 0;
  while (attempts < 1000) {
    attempts++;
    const deck = shuffle(buildDeck());
    const testTableau = [[], [], [], [], [], [], []];
    let idx = 0;
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        const card = { ...deck[idx++] };
        card.faceUp = (row === col);
        testTableau[col].push(card);
      }
    }
    const testStock = deck.slice(idx).map(c => ({ ...c, faceUp: false }));
    if (hasOpeningMoves(testTableau, testStock)) {
      return deck;
    }
  }
  return shuffle(buildDeck());
}

function hasOpeningMoves(testTableau, testStock) {
  let validMoves = 0;
  const topCards = testTableau.map(pile => {
    if (pile.length === 0) return null;
    return pile[pile.length - 1];
  }).filter(Boolean);

  for (const card of topCards) {
    if (card.rank === 12) validMoves++;
    for (const other of topCards) {
      if (card === other) continue;
      const dark = s => s === 0 || s === 2;
      const oppColor = dark(card.suit) !== dark(other.suit);
      if (oppColor && card.rank === other.rank - 1) {
        validMoves++;
      }
    }
    if (card.rank === 0) validMoves += 2;
  }

  if (testStock.length > 0) {
    const stockTop = { ...testStock[testStock.length - 1], faceUp: true };
    if (stockTop.rank === 0) validMoves += 2;
    for (const other of topCards) {
      const dark = s => s === 0 || s === 2;
      const oppColor = dark(stockTop.suit) !== dark(other.suit);
      if (oppColor && stockTop.rank === other.rank - 1) validMoves++;
    }
  }

  return validMoves >= 3;
}

function cloneState() {
  return JSON.parse(JSON.stringify({
    stock, waste, foundations, tableau: tableauPiles,
    score, moves
  }));
}

let stock        = [];
let waste        = [];
let foundations  = [[],[],[],[]];
let tableauPiles = [[],[],[],[],[],[],[]];
let score        = 0;
let moves        = 0;
let selected     = null;
let history      = [];
let timerSecs    = 0;
let timerInterval= null;
let hintCardEl   = null;

function newGame() {
  hideOverlay();
  clearTimeout(hintCardEl);

  const deck = dealWinnableHand();

  tableauPiles = [[],[],[],[],[],[],[]];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck[idx++];
      card.faceUp = (row === col);
      tableauPiles[col].push(card);
    }
  }

  stock = deck.slice(idx).map(c => { c.faceUp = false; return c; });
  waste = [];
  foundations = [[],[],[],[]];
  score = 0;
  moves = 0;
  selected = null;
  history = [];

  clearInterval(timerInterval);
  timerSecs = 0;
  timerInterval = setInterval(() => {
    timerSecs++;
    document.getElementById('timer-display').textContent = formatTime(timerSecs);
  }, 1000);

  render();
  updateStats();
  document.getElementById('auto-btn').style.display = 'none';
}

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2,'0');
  const sec = (s % 60).toString().padStart(2,'0');
  return `${m}:${sec}`;
}

function render() {
  renderStock();
  renderWaste();
  renderFoundations();
  renderTableau();
  checkAutoComplete();
}

function cardEl(card, extraClass = '') {
  const faceClass = card.faceUp
    ? ((card.suit === 0 || card.suit === 2) ? 'face-up dark-card' : 'face-up light-card')
    : 'face-down';
  const el = document.createElement('div');
  el.className = 'card ' + faceClass + ' ' + extraClass;

  if (card.faceUp) {
    const sym   = SUIT_SYMBOLS[SUITS[card.suit]];
    const rank  = RANKS[card.rank];
    const color = suitColor(card.suit);
    el.innerHTML = `
      <div class="corner-top ${color}">${rank}<br>${sym}</div>
      <div class="center-suit">${sym}</div>
      <div class="corner-bot ${color}">${rank}<br>${sym}</div>
    `;
  }
  return el;
}

function renderStock() {
  const slot = document.getElementById('stock-slot');
  const pile = document.getElementById('stock-pile');
  pile.innerHTML = '';
  slot.classList.toggle('empty', stock.length === 0);
  if (stock.length > 0) {
    const top = document.createElement('div');
    top.className = 'card face-down';
    pile.appendChild(top);
  }
}

function renderWaste() {
  const area = document.getElementById('waste-area');
  area.innerHTML = '';
  if (waste.length > 0) {
    const top = waste[waste.length - 1];
    const el = cardEl(top);
    if (selected && selected.source === 'waste') {
      el.classList.add('selected');
    }
    makeDraggable(el, 'waste', -1, waste.length - 1);
    area.appendChild(el);
  }
}

function renderFoundations() {
  for (let f = 0; f < 4; f++) {
    const slot = document.getElementById('f' + f);
    const prev = slot.querySelector('.card');
    if (prev) prev.remove();

    makeDropTarget(slot, (drag) => {
      selected = { source: drag.source, col: drag.col, cardIndex: drag.cardIndex };
      clickFoundation(f);
    });

    if (foundations[f].length > 0) {
      const top = foundations[f][foundations[f].length - 1];
      const el = cardEl(top);
      slot.appendChild(el);
    }
  }
}

for (let col = 0; col < 7; col++) {
  const colEl = document.getElementById('t' + col);
  if (tableauPiles[col].length === 0 && colEl.innerHTML === '') {
    const empty = document.createElement('div');
    empty.className = 'slot';
    colEl.appendChild(empty);
  }
}

function clickStock() {
  clearSelection();
  if (stock.length === 0) {
    if (waste.length === 0) return;
    saveHistory();
    stock = [...waste].reverse().map(c => { c.faceUp = false; return c; });
    waste = [];
  } else {
    saveHistory();
    const card = stock.pop();
    card.faceUp = true;
    waste.push(card);
    addScore(5);
    countMove();
  }
  render();
}

function clickWaste() {
  if (waste.length === 0) return;
  if (selected && selected.source === 'waste') {
    clearSelection();
    render();
    return;
  }
  selected = { source: 'waste', col: -1, cardIndex: waste.length - 1 };
  render();
}

function clickFoundation(f) {
  const card = getSelectedCard();
  if (!card) {
    if (foundations[f].length > 0) {
      selected = { source: 'foundation', col: f, cardIndex: foundations[f].length - 1 };
      render();
    }
    return;
  }
  if (canPlaceOnFoundation(card, f)) {
    saveHistory();
    moveToFoundation(card, f);
    clearSelection();
    render();
    checkWin();
  } else {
    toast('Cannot place there 🌸');
    clearSelection();
    render();
  }
}

function clickTableau(col) {
  const pile = tableauPiles[col];
  if (selected) {
    const card = getSelectedCard();
    if (!card) { clearSelection(); render(); return; }
    if (selected.source === 'tableau' && selected.col === col) {
      clearSelection(); render(); return;
    }
    if (canPlaceOnTableau(card, col)) {
      saveHistory();
      placeOnTableau(card, col);
      clearSelection();
      render();
      return;
    } else {
      const topIdx = pile.length - 1;
      if (topIdx >= 0 && pile[topIdx].faceUp) {
        clearSelection();
        selected = { source: 'tableau', col, cardIndex: topIdx };
        render();
        return;
      }
      toast('Cannot place there 🌸');
      clearSelection();
      render();
      return;
    }
  }
  if (pile.length === 0) return;
  const topFaceUpIdx = findTopmostFaceUp(col);
  if (topFaceUpIdx === -1) return;
  selected = { source: 'tableau', col, cardIndex: topFaceUpIdx };
  render();
}

function findTopmostFaceUp(col) {
  const pile = tableauPiles[col];
  for (let i = 0; i < pile.length; i++) {
    if (pile[i].faceUp) return i;
  }
  return -1;
}

function canPlaceOnFoundation(card, f) {
  const found = foundations[f];
  if (found.length === 0) {
    return card.rank === 0;
  }
  const top = found[found.length - 1];
  return card.suit === top.suit && card.rank === top.rank + 1;
}

function canPlaceOnTableau(card, col) {
  const pile = tableauPiles[col];
  if (pile.length === 0) {
    return card.rank === 12;
  }
  const top = pile[pile.length - 1];
  if (!top.faceUp) return false;
  return oppositeColor(card.suit, top.suit) && card.rank === top.rank - 1;
}

function getSelectedCard() {
  if (!selected) return null;
  if (selected.source === 'waste') {
    return waste.length > 0 ? waste[waste.length - 1] : null;
  }
  if (selected.source === 'foundation') {
    const f = selected.col;
    return foundations[f].length > 0 ? foundations[f][foundations[f].length - 1] : null;
  }
  if (selected.source === 'tableau') {
    return tableauPiles[selected.col][selected.cardIndex] || null;
  }
  return null;
}

function placeOnTableau(card, destCol) {
  let cardsToMove = [];
  if (selected.source === 'waste') {
    cardsToMove = [waste.pop()];
    addScore(5);
  } else if (selected.source === 'foundation') {
    cardsToMove = [foundations[selected.col].pop()];
    addScore(-15);
  } else {
    const srcPile = tableauPiles[selected.col];
    cardsToMove = srcPile.splice(selected.cardIndex);
    if (srcPile.length > 0 && !srcPile[srcPile.length - 1].faceUp) {
      srcPile[srcPile.length - 1].faceUp = true;
      addScore(10);
    }
  }
  tableauPiles[destCol].push(...cardsToMove);
  countMove();
}

function moveToFoundation(card, f) {
  if (selected.source === 'waste') {
    waste.pop();
  } else if (selected.source === 'tableau') {
    const srcPile = tableauPiles[selected.col];
    srcPile.pop();
    if (srcPile.length > 0 && !srcPile[srcPile.length - 1].faceUp) {
      srcPile[srcPile.length - 1].faceUp = true;
      addScore(10);
    }
  } else if (selected.source === 'foundation') {
    foundations[selected.col].pop();
  }
  foundations[f].push(card);
  addScore(15);
  countMove();
}

function clearSelection() {
  selected = null;
  document.querySelectorAll('.possible-move').forEach(el => {
    el.classList.remove('possible-move');
  });
}

function highlightPossibleMoves(card) {
  document.querySelectorAll('.possible-move').forEach(el => {
    el.classList.remove('possible-move');
  });
  for (let col = 0; col < 7; col++) {
    if (canPlaceOnTableau(card, col)) {
      const colEl = document.getElementById('t' + col);
      const cards = colEl.querySelectorAll('.card');
      if (cards.length > 0) {
        cards[cards.length - 1].classList.add('possible-move');
      } else {
        const slot = colEl.querySelector('.slot');
        if (slot) slot.classList.add('possible-move');
      }
    }
  }
  for (let f = 0; f < 4; f++) {
    if (canPlaceOnFoundation(card, f)) {
      document.getElementById('f' + f).classList.add('possible-move');
    }
  }
}

function addScore(n) {
  score = Math.max(0, score + n);
  updateStats();
}

function countMove() {
  moves++;
  updateStats();
}

function updateStats() {
  document.getElementById('score-display').textContent = score;
  document.getElementById('moves-display').textContent = moves;
}

function saveHistory() {
  history.push(cloneState());
  if (history.length > 60) history.shift();
}

function undoMove() {
  if (history.length === 0) { toast('Nothing to undo 🌸'); return; }
  const prev = history.pop();
  stock        = prev.stock;
  waste        = prev.waste;
  foundations  = prev.foundations;
  tableauPiles = prev.tableau;
  score        = prev.score;
  moves        = prev.moves;
  clearSelection();
  render();
  updateStats();
}

function showHint() {
  const move = findHintMove();
  if (!move) { toast('No obvious moves found 🤔 Try recycling stock!'); return; }

  let srcEl = null;
  if (move.source === 'waste') {
    srcEl = document.querySelector('#waste-area .card');
  } else if (move.source === 'tableau') {
    const colEl = document.getElementById('t' + move.col);
    const cards = colEl.querySelectorAll('.card');
    srcEl = cards[move.cardIndex] || null;
  }

  if (srcEl) {
    srcEl.classList.add('hint-glow');
    hintCardEl = setTimeout(() => srcEl.classList.remove('hint-glow'), 2200);
  }
  toast('💡 Hint: ' + move.description);
}

function findHintMove() {
  for (let col = 0; col < 7; col++) {
    const pile = tableauPiles[col];
    if (pile.length === 0) continue;
    const top = pile[pile.length - 1];
    if (!top.faceUp) continue;
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(top, f)) {
        return {
          source: 'tableau', col,
          cardIndex: pile.length - 1,
          description: `Move ${RANKS[top.rank]}${SUIT_SYMBOLS[SUITS[top.suit]]} to foundation`
        };
      }
    }
  }

  if (waste.length > 0) {
    const top = waste[waste.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(top, f)) {
        return {
          source: 'waste', col: -1,
          description: `Move ${RANKS[top.rank]}${SUIT_SYMBOLS[SUITS[top.suit]]} from waste to foundation`
        };
      }
    }
  }

  if (waste.length > 0) {
    const top = waste[waste.length - 1];
    for (let col = 0; col < 7; col++) {
      if (canPlaceOnTableau(top, col)) {
        return {
          source: 'waste', col: -1,
          description: `Move ${RANKS[top.rank]}${SUIT_SYMBOLS[SUITS[top.suit]]} from waste to column ${col+1}`
        };
      }
    }
  }

  for (let srcCol = 0; srcCol < 7; srcCol++) {
    const srcPile = tableauPiles[srcCol];
    const firstFaceUp = findTopmostFaceUp(srcCol);
    if (firstFaceUp === -1) continue;
    const card = srcPile[firstFaceUp];
    for (let dstCol = 0; dstCol < 7; dstCol++) {
      if (dstCol === srcCol) continue;
      if (canPlaceOnTableau(card, dstCol)) {
        return {
          source: 'tableau', col: srcCol,
          cardIndex: firstFaceUp,
          description: `Move ${RANKS[card.rank]}${SUIT_SYMBOLS[SUITS[card.suit]]} to column ${dstCol+1}`
        };
      }
    }
  }

  if (stock.length > 0) {
    return {
      source: 'stock',
      col: -1,
      description: 'Draw a card from the stock pile (top left)'
    };
  }

  if (waste.length > 0) {
    return {
      source: 'stock',
      col: -1,
      description: 'Click the empty stock pile to recycle waste cards'
    };
  }

  return null;
}

function checkAutoComplete() {
  let allFaceUp = true;
  for (let col = 0; col < 7; col++) {
    for (const card of tableauPiles[col]) {
      if (!card.faceUp) { allFaceUp = false; break; }
    }
    if (!allFaceUp) break;
  }
  if (allFaceUp && stock.length === 0) {
    document.getElementById('auto-btn').style.display = 'inline-block';
  } else {
    document.getElementById('auto-btn').style.display = 'none';
  }
}

function autoComplete() {
  let moved = true;
  let steps = 0;

  function step() {
    moved = false;
    if (waste.length > 0) {
      const top = waste[waste.length - 1];
      for (let f = 0; f < 4; f++) {
        if (canPlaceOnFoundation(top, f)) {
          foundations[f].push(waste.pop());
          addScore(15);
          moved = true;
        }
      }
    }
    for (let col = 0; col < 7; col++) {
      const pile = tableauPiles[col];
      if (pile.length === 0) continue;
      const top = pile[pile.length - 1];
      if (!top.faceUp) continue;
      for (let f = 0; f < 4; f++) {
        if (canPlaceOnFoundation(top, f)) {
          foundations[f].push(pile.pop());
          addScore(15);
          moved = true;
        }
      }
    }
    render();
    steps++;
    if (moved && steps < 200) {
      setTimeout(step, 60);
    } else {
      checkWin();
    }
  }

  step();
}

function checkWin() {
  const total = foundations.reduce((sum, f) => sum + f.length, 0);
  if (total === 52) {
    clearInterval(timerInterval);
    addScore(500);
    launchConfetti();
    setTimeout(() => {
      showOverlay(
        '🌸 You Won!',
        `Score: ${score}  •  Time: ${formatTime(timerSecs)}  •  Moves: ${moves}`
      );
    }, 800);
  }
}

function showOverlay(title, msg) {
  document.getElementById('overlay-title').textContent = title;
  document.getElementById('overlay-msg').textContent   = msg;
  document.getElementById('overlay').classList.add('show');
}

function hideOverlay() {
  document.getElementById('overlay').classList.remove('show');
}

function confirmRestart() {
  if (confirm('Restart this game? 🌸')) newGame();
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function launchConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');
  const pieces = [];
  const colors = ['#F0BCD4','#D1345B','#EEF1BD','#D33F49','#fff0f8','#a03070'];

  for (let i = 0; i < 160; i++) {
    pieces.push({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      w: Math.random() * 10 + 5,
      h: Math.random() * 6 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      vx: (Math.random() - .5) * 3,
      vy: Math.random() * 3 + 2,
      vr: (Math.random() - .5) * 6
    });
  }

  let frame = 0;
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
      ctx.restore();
      p.x += p.vx;  p.y += p.vy;  p.rot += p.vr;
    }
    frame++;
    if (frame < 180) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  draw();
}

let dragData = null;

function makeDraggable(el, source, col, cardIndex) {
  el.setAttribute('draggable', true);
  el.addEventListener('dragstart', function(e) {
    dragData = { source, col, cardIndex };
    setTimeout(() => el.classList.add('dragging'), 0);
    e.dataTransfer.effectAllowed = 'move';
  });
  el.addEventListener('dragend', function() {
    el.classList.remove('dragging');
    document.querySelectorAll('.drag-over').forEach(x => x.classList.remove('drag-over'));
  });
}

function makeDropTarget(el, onDrop) {
  el.addEventListener('dragover', function(e) {
    e.preventDefault();
    el.classList.add('drag-over');
  });
  el.addEventListener('dragleave', function() {
    el.classList.remove('drag-over');
  });
  el.addEventListener('drop', function(e) {
    e.preventDefault();
    el.classList.remove('drag-over');
    if (!dragData) return;
    onDrop(dragData);
    dragData = null;
    clearSelection();
    render();
  });
}

document.getElementById('tableau').addEventListener('click', function(e) {
  const cardEl = e.target.closest('.card');
  const colEl  = e.target.closest('.tableau-col');
  if (!colEl) return;

  const col = parseInt(colEl.id.replace('t',''));

  if (!cardEl) {
    clickTableau(col);
    return;
  }

  const allCards = Array.from(colEl.querySelectorAll('.card'));
  const idx = allCards.indexOf(cardEl);

  const pile = tableauPiles[col];
  if (idx < 0 || idx >= pile.length) { clickTableau(col); return; }
  const card = pile[idx];

  if (!card.faceUp) return;

  if (selected) {
    const selCard = getSelectedCard();
    if (!selCard) { clearSelection(); render(); return; }
    if (selected.source === 'tableau' && selected.col === col && selected.cardIndex === idx) {
      clearSelection(); render(); return;
    }
    if (canPlaceOnTableau(selCard, col)) {
      saveHistory();
      placeOnTableau(selCard, col);
      clearSelection();
      render();
      return;
    } else {
      clearSelection();
      selected = { source: 'tableau', col, cardIndex: idx };
      render();
      return;
    }
  }

  selected = { source: 'tableau', col, cardIndex: idx };
  render();
  highlightPossibleMoves(card);
  e.stopPropagation();
}, true);

function toggleFullscreen() {
  const btn = document.getElementById('fs-btn');
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen();
    btn.textContent = '⊡ Windowed';
  } else {
    document.exitFullscreen();
    btn.textContent = '⛶ Fullscreen';
  }
}

document.addEventListener('keydown', e => {
  if (e.key === 'z' || e.key === 'Z') undoMove();
  if (e.key === 'h' || e.key === 'H') showHint();
  if (e.key === 'n' || e.key === 'N') newGame();
  if (e.key === ' ')  { e.preventDefault(); clickStock(); }
  if (e.key === 'Escape') clearSelection(), render();

  if (e.key >= '1' && e.key <= '7') {
    const col = parseInt(e.key) - 1;
    if (selected && selected.source === 'tableau' && selected.col === col) {
      clearSelection(); render();
    } else if (selected) {
      clickTableau(col);
    } else {
      const topIdx = findTopmostFaceUp(col);
      if (topIdx !== -1) {
        selected = { source: 'tableau', col, cardIndex: topIdx };
        render();
      }
    }
  }
});

function renderTableau() {
  for (let col = 0; col < 7; col++) {
    const colEl = document.getElementById('t' + col);
    colEl.innerHTML = '';

    const pile = tableauPiles[col];

    if (pile.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'slot';
      makeDropTarget(empty, (drag) => {
        selected = { source: drag.source, col: drag.col, cardIndex: drag.cardIndex };
        clickTableau(col);
      });
      colEl.appendChild(empty);
      continue;
    }

    for (let i = 0; i < pile.length; i++) {
      const card = pile[i];
      const isSelected = selected
        && selected.source === 'tableau'
        && selected.col === col
        && selected.cardIndex <= i;

      const el = cardEl(card, isSelected ? 'selected' : '');
      if (card.faceUp) {
        makeDraggable(el, 'tableau', col, i);
      }
      makeDropTarget(el, (drag) => {
        selected = { source: drag.source, col: drag.col, cardIndex: drag.cardIndex };
        clickTableau(col);
      });
      colEl.appendChild(el);
    }
  }
}

const cursorEl = document.getElementById('custom-cursor');

document.addEventListener('mousemove', function(e) {
  cursorEl.style.left = e.clientX + 'px';
  cursorEl.style.top  = e.clientY + 'px';
});

document.addEventListener('mousedown', function() {
  cursorEl.style.transform = 'translate(-50%, -50%) scale(0.75)';
});

document.addEventListener('mouseup', function() {
  cursorEl.style.transform = 'translate(-50%, -50%) scale(1)';
});

document.addEventListener('mouseleave', function() {
  cursorEl.style.opacity = '0';
});

document.addEventListener('mouseenter', function() {
  cursorEl.style.opacity = '1';
});

let stats = JSON.parse(localStorage.getItem('blossomStats') || '{"played":0,"won":0,"bestScore":null,"fewestMoves":null}');

function saveStats() {
  localStorage.setItem('blossomStats', JSON.stringify(stats));
}

function startGame() {
  document.getElementById('front-page').classList.add('hidden');
  newGame();
}

function showStats() {
  document.getElementById('stat-played').textContent = stats.played;
  document.getElementById('stat-won').textContent    = stats.won;
  document.getElementById('stat-best').textContent   = stats.bestScore ?? '--';
  document.getElementById('stat-moves').textContent  = stats.fewestMoves ?? '--';
  document.getElementById('stats-overlay').classList.add('show');
}

function hideStats() {
  document.getElementById('stats-overlay').classList.remove('show');
}

const _origCheckWin = checkWin;
checkWin = function() {
  const total = foundations.reduce((sum, f) => sum + f.length, 0);
  if (total === 52) {
    stats.played++;
    stats.won++;
    if (!stats.bestScore || score > stats.bestScore) stats.bestScore = score;
    if (!stats.fewestMoves || moves < stats.fewestMoves) stats.fewestMoves = moves;
    saveStats();
  }
  _origCheckWin();
};

const _origNewGame = newGame;
newGame = function() {
  _origNewGame();
};