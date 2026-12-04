const SPLASH_DURATION_MS = 3000;
const STORAGE_KEY = "telapp_pacha_state_v1";
const btnSkipSplash = document.getElementById("btnSkipSplash");
let splashTimer = null;

function hideSplash() {
  if (splashTimer) {
    clearTimeout(splashTimer);
    splashTimer = null;
  }
  const el = document.getElementById("splashScreen");
  if (!el) return;
  el.classList.add("hidden");
  el.style.display = "none";
}

if (btnSkipSplash) {
  btnSkipSplash.addEventListener("click", hideSplash);
}

splashTimer = setTimeout(hideSplash, SPLASH_DURATION_MS);

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

const canvas = document.getElementById("gridCanvas");
const ctx = canvas?.getContext("2d");
const colNumbersCanvas = document.getElementById("colNumbersCanvas");
const colNumbersCtx = colNumbersCanvas?.getContext("2d");
const rowNumbersCanvas = document.getElementById("rowNumbersCanvas");
const rowNumbersCtx = rowNumbersCanvas?.getContext("2d");
const rulerTop = document.getElementById("rulerTop");
const rulerLeft = document.getElementById("rulerLeft");
const rulerTopCtx = rulerTop?.getContext("2d");
const rulerLeftCtx = rulerLeft?.getContext("2d");

const widthInput = document.getElementById("widthCm");
const heightInput = document.getElementById("heightCm");
const resizeOriginSelect = document.getElementById("resizeOrigin");
const cellInput = document.getElementById("cellCm");
const colorPicker = document.getElementById("colorPicker");

const symmetrySelect = document.getElementById("symmetryMode");
const brushBtn = document.getElementById("toolBrush");
const eraserBtn = document.getElementById("toolEraser");
const floatBrush = document.getElementById("floatBrush");
const floatEraser = document.getElementById("floatEraser");
const btnUndo = document.getElementById("btnUndo");
const btnRedo = document.getElementById("btnRedo");
const zoomRange = document.getElementById("zoomRange");
const zoomLabel = document.getElementById("zoomLabel");
const btnPdf = document.getElementById("btnPdf");
const btnShare = document.getElementById("btnShare");
const btnClear = document.getElementById("btnClear");
const btnAppInfo = document.getElementById("btnAppInfo");
const infoModal = document.getElementById("infoModal");
const btnCloseInfo = document.getElementById("btnCloseInfo");
const btnAcceptInfo = document.getElementById("btnAcceptInfo");
const statusMsg = document.getElementById("statusMsg");
const colorStats = document.getElementById("colorStats");
const viewport = document.getElementById("viewport");
const btnTogglePanel = document.getElementById("btnTogglePanel");
const panel = document.getElementById("panel");

const state = {
  widthCm: 6,
  heightCm: 6,
  cellCm: 0.1,
  resizeOrigin: "both",
  color: "#b91c1c",
  symmetry: "none",
  tool: "brush",
  scale: 6,
  cells: new Map()
};

const undoStack = [];
const redoStack = [];
const MAX_HISTORY = 50;

function createFullSnapshot() {
  return {
    widthCm: state.widthCm,
    heightCm: state.heightCm,
    cellCm: state.cellCm,
    cells: [...state.cells.entries()]
  };
}

function restoreSnapshot(snap) {
  if (!snap) return;
  state.widthCm = Math.max(0.1, Number(snap.widthCm) || 6);
  state.heightCm = Math.max(0.1, Number(snap.heightCm) || 6);
  state.cellCm = Math.max(0.03, Number(snap.cellCm) || 0.1);
  state.cells = new Map(Array.isArray(snap.cells) ? snap.cells : []);
  syncDimensionInputs();
}

function saveToStorage() {
  try {
    const payload = {
      widthCm: state.widthCm,
      heightCm: state.heightCm,
      cellCm: state.cellCm,
      resizeOrigin: state.resizeOrigin,
      color: state.color,
      symmetry: state.symmetry,
      tool: state.tool,
      scale: state.scale,
      cells: [...state.cells.entries()],
      undoStack: undoStack.slice(-25),
      redoStack: redoStack.slice(-25)
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar si el almacenamiento está lleno o restringido
  }
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return false;

    state.widthCm = Math.max(0.1, Number(saved.widthCm) || 6);
    state.heightCm = Math.max(0.1, Number(saved.heightCm) || 6);
    state.cellCm = Math.max(0.03, Number(saved.cellCm) || 0.1);
    state.resizeOrigin = ["both", "end", "start"].includes(saved.resizeOrigin)
      ? saved.resizeOrigin
      : "both";
    state.color = saved.color || "#b91c1c";
    state.symmetry = saved.symmetry || "none";
    state.tool = saved.tool === "eraser" ? "eraser" : "brush";
    state.scale = Math.min(25, Math.max(2, Number(saved.scale) || 6));
    state.cells = new Map(Array.isArray(saved.cells) ? saved.cells : []);

    undoStack.length = 0;
    redoStack.length = 0;
    if (Array.isArray(saved.undoStack)) {
      for (const item of saved.undoStack.slice(-MAX_HISTORY)) {
        undoStack.push(item);
      }
    }
    if (Array.isArray(saved.redoStack)) {
      for (const item of saved.redoStack.slice(-MAX_HISTORY)) {
        redoStack.push(item);
      }
    }
    return true;
  } catch {
    return false;
  }
}

function syncDimensionInputs() {
  if (widthInput) widthInput.value = Number(state.widthCm.toFixed(3));
  if (heightInput) heightInput.value = Number(state.heightCm.toFixed(3));
  if (cellInput) cellInput.value = Number(state.cellCm.toFixed(3));
  if (resizeOriginSelect) resizeOriginSelect.value = state.resizeOrigin;
}

function syncHistoryButtons() {
  if (btnUndo) btnUndo.disabled = undoStack.length === 0;
  if (btnRedo) btnRedo.disabled = redoStack.length === 0;
}

function pushHistory() {
  undoStack.push(createFullSnapshot());
  if (undoStack.length > MAX_HISTORY) {
    undoStack.shift();
  }
  redoStack.length = 0;
  syncHistoryButtons();
  saveToStorage();
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(createFullSnapshot());
  const prev = undoStack.pop();
  restoreSnapshot(prev);
  render();
  syncHistoryButtons();
  saveToStorage();
  notify("Acción deshecha");
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(createFullSnapshot());
  const next = redoStack.pop();
  restoreSnapshot(next);
  render();
  syncHistoryButtons();
  saveToStorage();
  notify("Acción rehecha");
}

function notify(msg) {
  if (!statusMsg) return;
  statusMsg.textContent = msg;
  clearTimeout(notify._t);
  notify._t = setTimeout(() => {
    statusMsg.textContent = "";
  }, 2500);
}

function dims() {
  const cellMm = Math.max(0.3, (Number(state.cellCm) || 0.03) * 10);
  const wMm = Math.max(1, (Number(state.widthCm) || 0.1) * 10);
  const hMm = Math.max(1, (Number(state.heightCm) || 0.1) * 10);
  return {
    cols: Math.max(1, Math.round(wMm / cellMm)),
    rows: Math.max(1, Math.round(hMm / cellMm)),
    cellMm,
    widthMm: wMm,
    heightMm: hMm
  };
}

function resizeFromEdge(edge, delta, recordHistory = true) {
  const { cols: oldCols, rows: oldRows, cellMm } = dims();
  const cellCmExact = cellMm / 10;

  let deltaLeft = 0;
  let deltaRight = 0;
  let deltaTop = 0;
  let deltaBottom = 0;

  if (edge === "left") deltaLeft = delta;
  else if (edge === "right") deltaRight = delta;
  else if (edge === "top") deltaTop = delta;
  else if (edge === "bottom") deltaBottom = delta;

  const newCols = Math.max(1, oldCols + deltaLeft + deltaRight);
  const newRows = Math.max(1, oldRows + deltaTop + deltaBottom);

  const actualDeltaCols = newCols - oldCols;
  const actualDeltaRows = newRows - oldRows;

  if (actualDeltaCols === 0 && actualDeltaRows === 0) {
    return false;
  }

  if (recordHistory) {
    pushHistory();
  }

  const shiftCols = edge === "left" ? actualDeltaCols : 0;
  const shiftRows = edge === "top" ? actualDeltaRows : 0;

  const shiftedCells = new Map();
  for (const [key, color] of state.cells.entries()) {
    const [r, c] = key.split(",").map(Number);
    const nr = r + shiftRows;
    const nc = c + shiftCols;
    if (nr >= 0 && nr < newRows && nc >= 0 && nc < newCols) {
      shiftedCells.set(`${nr},${nc}`, color);
    }
  }

  state.cells = shiftedCells;
  state.widthCm = Number((newCols * cellCmExact).toFixed(4));
  state.heightCm = Number((newRows * cellCmExact).toFixed(4));

  syncDimensionInputs();
  render();
  saveToStorage();
  return true;
}

function resizeByCells(deltaCols, deltaRows, customOrigin = null) {
  const origin = customOrigin || state.resizeOrigin;
  const { cols: oldCols, rows: oldRows, cellMm } = dims();
  const cellCmExact = cellMm / 10;

  const newCols = Math.max(1, oldCols + deltaCols);
  const newRows = Math.max(1, oldRows + deltaRows);
  const actualDeltaCols = newCols - oldCols;
  const actualDeltaRows = newRows - oldRows;

  if (actualDeltaCols === 0 && actualDeltaRows === 0) {
    notify("Límite de tamaño alcanzado");
    return false;
  }

  pushHistory();

  let shiftCols = 0;
  let shiftRows = 0;

  if (origin === "start") {
    shiftCols = actualDeltaCols;
    shiftRows = actualDeltaRows;
  } else if (origin === "both") {
    shiftCols = Math.round(actualDeltaCols / 2);
    shiftRows = Math.round(actualDeltaRows / 2);
  }

  const shiftedCells = new Map();
  for (const [key, color] of state.cells.entries()) {
    const [r, c] = key.split(",").map(Number);
    const nr = r + shiftRows;
    const nc = c + shiftCols;
    if (nr >= 0 && nr < newRows && nc >= 0 && nc < newCols) {
      shiftedCells.set(`${nr},${nc}`, color);
    }
  }

  state.cells = shiftedCells;
  state.widthCm = Number((newCols * cellCmExact).toFixed(4));
  state.heightCm = Number((newRows * cellCmExact).toFixed(4));

  syncDimensionInputs();
  render();
  saveToStorage();
  return true;
}

function updateStats() {
  if (!colorStats) return;
  const counts = new Map();
  const { cols, rows } = dims();

  for (const [key, color] of state.cells.entries()) {
    const [r, c] = key.split(",").map(Number);
    if (r >= 0 && r < rows && c >= 0 && c < cols) {
      counts.set(color, (counts.get(color) || 0) + 1);
    }
  }

  colorStats.innerHTML = "";
  if (counts.size === 0) {
    colorStats.innerHTML = "<li>Sin celdas pintadas</li>";
    return;
  }

  for (const [color, total] of counts.entries()) {
    const li = document.createElement("li");
    const left = document.createElement("span");
    const swatch = document.createElement("i");
    swatch.className = "swatch";
    swatch.style.background = color;
    left.appendChild(swatch);
    left.appendChild(document.createTextNode(color));

    const right = document.createElement("strong");
    right.textContent = `${total} pts`;

    li.appendChild(left);
    li.appendChild(right);
    colorStats.appendChild(li);
  }
}

/* Números de columnas y filas (unidades 1, 2, 3...) fuera del lienzo */
function renderUnitAxes(cols, rows, pxCell, canvasW, canvasH) {
  const axisSize = 22;

  let step = 1;
  if (pxCell < 7) step = 10;
  else if (pxCell < 14) step = 5;
  else if (pxCell < 20) step = 2;

  const fontSize = Math.max(8, Math.min(11, Math.floor(pxCell * 0.55)));

  if (colNumbersCanvas && colNumbersCtx) {
    colNumbersCanvas.width = canvasW;
    colNumbersCanvas.height = axisSize;
    colNumbersCanvas.style.width = `${canvasW}px`;
    colNumbersCanvas.style.height = `${axisSize}px`;

    colNumbersCtx.clearRect(0, 0, canvasW, axisSize);
    colNumbersCtx.fillStyle = "#f8fafc";
    colNumbersCtx.fillRect(0, 0, canvasW, axisSize);
    colNumbersCtx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
    colNumbersCtx.textAlign = "center";
    colNumbersCtx.textBaseline = "middle";

    for (let c = 1; c <= cols; c++) {
      const edgeX = Math.round(c * pxCell) + 0.5;
      const centerX = (c - 0.5) * pxCell;
      const isMajor = c % 10 === 0 || c === 1 || c === cols;

      colNumbersCtx.strokeStyle = isMajor ? "#64748b" : "#cbd5e1";
      colNumbersCtx.lineWidth = isMajor ? 1.1 : 0.8;
      colNumbersCtx.beginPath();
      colNumbersCtx.moveTo(edgeX, axisSize);
      colNumbersCtx.lineTo(edgeX, axisSize - (isMajor ? 6 : 4));
      colNumbersCtx.stroke();

      if (pxCell >= 4 && (c === 1 || c === cols || c % step === 0)) {
        colNumbersCtx.fillStyle = isMajor ? "#0f172a" : "#334155";
        colNumbersCtx.fillText(`${c}`, centerX, axisSize * 0.45);
      }
    }
  }

  if (rowNumbersCanvas && rowNumbersCtx) {
    rowNumbersCanvas.width = axisSize;
    rowNumbersCanvas.height = canvasH;
    rowNumbersCanvas.style.width = `${axisSize}px`;
    rowNumbersCanvas.style.height = `${canvasH}px`;

    rowNumbersCtx.clearRect(0, 0, axisSize, canvasH);
    rowNumbersCtx.fillStyle = "#f8fafc";
    rowNumbersCtx.fillRect(0, 0, axisSize, canvasH);
    rowNumbersCtx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
    rowNumbersCtx.textAlign = "center";
    rowNumbersCtx.textBaseline = "middle";

    for (let r = 1; r <= rows; r++) {
      const edgeY = Math.round(r * pxCell) + 0.5;
      const centerY = (r - 0.5) * pxCell;
      const isMajor = r % 10 === 0 || r === 1 || r === rows;

      rowNumbersCtx.strokeStyle = isMajor ? "#64748b" : "#cbd5e1";
      rowNumbersCtx.lineWidth = isMajor ? 1.1 : 0.8;
      rowNumbersCtx.beginPath();
      rowNumbersCtx.moveTo(axisSize, edgeY);
      rowNumbersCtx.lineTo(axisSize - (isMajor ? 6 : 4), edgeY);
      rowNumbersCtx.stroke();

      if (pxCell >= 4 && (r === 1 || r === rows || r % step === 0)) {
        rowNumbersCtx.fillStyle = isMajor ? "#0f172a" : "#334155";
        rowNumbersCtx.fillText(`${r}`, axisSize * 0.46, centerY);
      }
    }
  }
}

/* Reglas exteriores en centímetros (cm) */
function renderRulers() {
  if (!rulerTop || !rulerTopCtx || !rulerLeft || !rulerLeftCtx || !viewport || !canvas) return;

  const topRect = rulerTop.getBoundingClientRect();
  const leftRect = rulerLeft.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  const topW = Math.max(1, Math.round(topRect.width));
  const topH = Math.max(1, Math.round(topRect.height));
  if (rulerTop.width !== topW * dpr || rulerTop.height !== topH * dpr) {
    rulerTop.width = topW * dpr;
    rulerTop.height = topH * dpr;
  }

  const leftW = Math.max(1, Math.round(leftRect.width));
  const leftH = Math.max(1, Math.round(leftRect.height));
  if (rulerLeft.width !== leftW * dpr || rulerLeft.height !== leftH * dpr) {
    rulerLeft.width = leftW * dpr;
    rulerLeft.height = leftH * dpr;
  }

  const pxPerMm = state.scale;
  const pxPerCm = pxPerMm * 10;

  const canvasRect = canvas.getBoundingClientRect();
  const originXInTop = canvasRect.left - topRect.left;
  const originYInLeft = canvasRect.top - leftRect.top;

  rulerTopCtx.save();
  rulerTopCtx.scale(dpr, dpr);
  rulerTopCtx.clearRect(0, 0, topW, topH);
  rulerTopCtx.fillStyle = "#f8fafc";
  rulerTopCtx.fillRect(0, 0, topW, topH);
  rulerTopCtx.font = "10px system-ui, -apple-system, sans-serif";
  rulerTopCtx.fillStyle = "#111827";
  rulerTopCtx.strokeStyle = "#374151";
  rulerTopCtx.textAlign = "left";
  rulerTopCtx.textBaseline = "top";

  const totalCmW = Number(state.widthCm) || 0;
  const stepCm = pxPerCm >= 45 ? 0.5 : 1;

  for (let cm = 0; cm <= totalCmW + 0.0001; cm += stepCm) {
    const roundedCm = Number(cm.toFixed(2));
    const x = originXInTop + roundedCm * pxPerCm;
    if (x < -30 || x > topW + 30) continue;

    const isWholeCm = Math.abs(roundedCm - Math.round(roundedCm)) < 0.001;
    const tickH = isWholeCm ? 12 : 7;
    rulerTopCtx.lineWidth = isWholeCm ? 1.2 : 0.8;
    rulerTopCtx.beginPath();
    rulerTopCtx.moveTo(Math.round(x) + 0.5, topH);
    rulerTopCtx.lineTo(Math.round(x) + 0.5, topH - tickH);
    rulerTopCtx.stroke();

    if (isWholeCm) {
      rulerTopCtx.fillText(`${Math.round(roundedCm)}`, Math.round(x) + 3, 3);
    }
  }
  rulerTopCtx.restore();

  rulerLeftCtx.save();
  rulerLeftCtx.scale(dpr, dpr);
  rulerLeftCtx.clearRect(0, 0, leftW, leftH);
  rulerLeftCtx.fillStyle = "#f8fafc";
  rulerLeftCtx.fillRect(0, 0, leftW, leftH);
  rulerLeftCtx.font = "10px system-ui, -apple-system, sans-serif";
  rulerLeftCtx.fillStyle = "#111827";
  rulerLeftCtx.strokeStyle = "#374151";
  rulerLeftCtx.textAlign = "left";
  rulerLeftCtx.textBaseline = "middle";

  const totalCmH = Number(state.heightCm) || 0;
  for (let cm = 0; cm <= totalCmH + 0.0001; cm += stepCm) {
    const roundedCm = Number(cm.toFixed(2));
    const y = originYInLeft + roundedCm * pxPerCm;
    if (y < -20 || y > leftH + 20) continue;

    const isWholeCm = Math.abs(roundedCm - Math.round(roundedCm)) < 0.001;
    const tickW = isWholeCm ? 12 : 7;
    rulerLeftCtx.lineWidth = isWholeCm ? 1.2 : 0.8;
    rulerLeftCtx.beginPath();
    rulerLeftCtx.moveTo(leftW, Math.round(y) + 0.5);
    rulerLeftCtx.lineTo(leftW - tickW, Math.round(y) + 0.5);
    rulerLeftCtx.stroke();

    if (isWholeCm && roundedCm > 0) {
      rulerLeftCtx.fillText(`${Math.round(roundedCm)}`, 3, Math.round(y));
    }
  }
  rulerLeftCtx.restore();
}

function render() {
  if (!canvas || !ctx) return;
  const { cols, rows, cellMm } = dims();
  const pxCell = cellMm * state.scale;
  canvas.width = Math.max(1, Math.round(cols * pxCell));
  canvas.height = Math.max(1, Math.round(rows * pxCell));

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const pad = pxCell >= 6 ? 0.8 : 0;

  for (const [key, color] of state.cells.entries()) {
    const [r, c] = key.split(",").map(Number);
    if (r >= 0 && r < rows && c >= 0 && c < cols) {
      ctx.fillStyle = color;
      ctx.fillRect(
        c * pxCell + pad,
        r * pxCell + pad,
        Math.max(1, pxCell - pad * 2),
        Math.max(1, pxCell - pad * 2)
      );
    }
  }

  for (let c = 0; c <= cols; c++) {
    const isMajor10 = c % 10 === 0;
    const isMajor5 = c % 5 === 0;
    ctx.lineWidth = isMajor10 ? 2.2 : isMajor5 ? 1.5 : 1.1;
    ctx.strokeStyle = "#000000";

    const x = Math.round(c * pxCell) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }

  for (let r = 0; r <= rows; r++) {
    const isMajor10 = r % 10 === 0;
    const isMajor5 = r % 5 === 0;
    ctx.lineWidth = isMajor10 ? 2.2 : isMajor5 ? 1.5 : 1.1;
    ctx.strokeStyle = "#000000";

    const y = Math.round(r * pxCell) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(37, 99, 235, 0.85)";
  if (state.symmetry === "h" || state.symmetry === "quad") {
    const midX = (cols / 2) * pxCell;
    ctx.beginPath();
    ctx.moveTo(midX, 0);
    ctx.lineTo(midX, canvas.height);
    ctx.stroke();
  }
  if (state.symmetry === "v" || state.symmetry === "quad") {
    const midY = (rows / 2) * pxCell;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(canvas.width, midY);
    ctx.stroke();
  }
  ctx.restore();

  renderUnitAxes(cols, rows, pxCell, canvas.width, canvas.height);
  updateStats();
  requestAnimationFrame(renderRulers);
}

viewport?.addEventListener("scroll", () => {
  requestAnimationFrame(renderRulers);
});

window.addEventListener("resize", () => {
  requestAnimationFrame(renderRulers);
});

document.querySelectorAll(".edge-handle").forEach((handle) => {
  let dragEdge = null;
  let startX = 0;
  let startY = 0;
  let appliedSteps = 0;
  let historyRecorded = false;

  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragEdge = handle.dataset.edge;
    startX = e.clientX;
    startY = e.clientY;
    appliedSteps = 0;
    historyRecorded = false;
    handle.classList.add("dragging");
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar si no admite captura
    }
  });

  handle.addEventListener("pointermove", (e) => {
    if (!dragEdge) return;
    e.preventDefault();
    e.stopPropagation();

    const { cellMm } = dims();
    const pxStep = Math.max(8, cellMm * state.scale);

    let rawDeltaPx = 0;
    if (dragEdge === "right") rawDeltaPx = e.clientX - startX;
    else if (dragEdge === "left") rawDeltaPx = startX - e.clientX;
    else if (dragEdge === "bottom") rawDeltaPx = e.clientY - startY;
    else if (dragEdge === "top") rawDeltaPx = startY - e.clientY;

    const targetSteps = Math.trunc(rawDeltaPx / pxStep);
    const diff = targetSteps - appliedSteps;
    if (diff === 0) return;

    if (!historyRecorded) {
      pushHistory();
      historyRecorded = true;
    }

    if (resizeFromEdge(dragEdge, diff, false)) {
      appliedSteps = targetSteps;
      notify(`Tamaño: ${state.widthCm} × ${state.heightCm} cm`);
    }
  });

  function endEdgeDrag(e) {
    if (!dragEdge) return;
    if (handle.hasPointerCapture?.(e.pointerId)) {
      try {
        handle.releasePointerCapture(e.pointerId);
      } catch {
        // Ignorar
      }
    }
    handle.classList.remove("dragging");
    dragEdge = null;
  }

  handle.addEventListener("pointerup", endEdgeDrag);
  handle.addEventListener("pointercancel", endEdgeDrag);
});

const LONG_PRESS_MS = 400;
const MOVE_CANCEL_PX = 6;

let drawing = false;
let strokeChanged = false;
let paintedBeforePinch = false;

let longPressTimer = null;
let panModeActive = false;
let panStartClient = null;
let panLastClient = null;
let pendingCell = null;

const activePointers = new Map();
let gesture = null;

function clearLongPressTimer() {
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

function startDrawingAt(r, c) {
  drawing = true;
  strokeChanged = false;
  paintedBeforePinch = false;
  applyToolAt(r, c);
}

function getCentroid(p1, p2) {
  return {
    x: (p1.clientX + p2.clientX) / 2,
    y: (p1.clientY + p2.clientY) / 2
  };
}

function getDistance(p1, p2) {
  return Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY);
}

function beginTwoFingerGesture() {
  clearLongPressTimer();
  panModeActive = false;
  panStartClient = null;
  panLastClient = null;
  pendingCell = null;

  const pts = [...activePointers.values()];
  if (pts.length < 2) return;

  if (drawing && paintedBeforePinch && undoStack.length > 0) {
    const prev = undoStack.pop();
    restoreSnapshot(prev);
    redoStack.length = 0;
    syncHistoryButtons();
    render();
  }

  drawing = false;
  strokeChanged = false;
  paintedBeforePinch = false;

  const mid = getCentroid(pts[0], pts[1]);
  const dist = Math.max(10, getDistance(pts[0], pts[1]));

  gesture = {
    startDist: dist,
    startScale: state.scale,
    lastMidX: mid.x,
    lastMidY: mid.y
  };
}

function applyToolAt(r, c) {
  const { cols, rows } = dims();
  const targets = [[r, c]];

  if (state.symmetry === "h" || state.symmetry === "quad") {
    targets.push([r, cols - 1 - c]);
  }
  if (state.symmetry === "v" || state.symmetry === "quad") {
    targets.push([rows - 1 - r, c]);
  }
  if (state.symmetry === "quad") {
    targets.push([rows - 1 - r, cols - 1 - c]);
  }

  let modified = false;
  for (const [tr, tc] of targets) {
    if (tr >= 0 && tr < rows && tc >= 0 && tc < cols) {
      const key = `${tr},${tc}`;
      if (state.tool === "eraser") {
        if (state.cells.has(key)) {
          if (!modified) {
            pushHistory();
            modified = true;
          }
          state.cells.delete(key);
        }
      } else if (state.cells.get(key) !== state.color) {
        if (!modified) {
          pushHistory();
          modified = true;
        }
        state.cells.set(key, state.color);
      }
    }
  }

  if (modified) {
    strokeChanged = true;
    paintedBeforePinch = true;
    render();
    saveToStorage();
  }
}

function getCellCoordsFromClient(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const { cols, rows } = dims();
  const c = Math.floor(((clientX - rect.left) / rect.width) * cols);
  const r = Math.floor(((clientY - rect.top) / rect.height) * rows);
  return { r, c };
}

canvas?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Ignorar si el puntero no admite captura
  }

  activePointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

  if (activePointers.size >= 2) {
    beginTwoFingerGesture();
    return;
  }

  const coords = getCellCoordsFromClient(e.clientX, e.clientY);

  if (e.pointerType === "mouse" && e.button === 0) {
    clearLongPressTimer();
    panModeActive = false;
    panStartClient = { x: e.clientX, y: e.clientY };
    panLastClient = { x: e.clientX, y: e.clientY };
    pendingCell = coords;

    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      if (activePointers.size === 1 && !drawing) {
        panModeActive = true;
        pendingCell = null;
        if (canvas) canvas.style.cursor = "grabbing";
        notify("Modo deslizar activo (arrastra el mouse)");
      }
    }, LONG_PRESS_MS);
    return;
  }

  startDrawingAt(coords.r, coords.c);
});

canvas?.addEventListener("pointermove", (e) => {
  if (!activePointers.has(e.pointerId)) return;
  e.preventDefault();

  activePointers.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

  if (activePointers.size >= 2) {
    if (!gesture) {
      beginTwoFingerGesture();
      return;
    }

    const pts = [...activePointers.values()];
    const mid = getCentroid(pts[0], pts[1]);
    const dist = Math.max(10, getDistance(pts[0], pts[1]));

    if (viewport) {
      const dx = mid.x - gesture.lastMidX;
      const dy = mid.y - gesture.lastMidY;
      viewport.scrollLeft -= dx;
      viewport.scrollTop -= dy;
    }
    gesture.lastMidX = mid.x;
    gesture.lastMidY = mid.y;

    const zoomFactor = dist / gesture.startDist;
    const roundedScale = Math.min(25, Math.max(2, Math.round(gesture.startScale * zoomFactor)));

    if (roundedScale !== state.scale && viewport) {
      const vpRect = viewport.getBoundingClientRect();
      const anchorXInContent = viewport.scrollLeft + (mid.x - vpRect.left);
      const anchorYInContent = viewport.scrollTop + (mid.y - vpRect.top);
      const ratio = roundedScale / state.scale;

      setZoom(roundedScale);

      viewport.scrollLeft = anchorXInContent * ratio - (mid.x - vpRect.left);
      viewport.scrollTop = anchorYInContent * ratio - (mid.y - vpRect.top);
    }
    return;
  }

  if (panModeActive && panLastClient && viewport) {
    const dx = e.clientX - panLastClient.x;
    const dy = e.clientY - panLastClient.y;
    viewport.scrollLeft -= dx;
    viewport.scrollTop -= dy;
    panLastClient = { x: e.clientX, y: e.clientY };
    return;
  }

  if (longPressTimer && panStartClient && pendingCell) {
    const moved = Math.hypot(e.clientX - panStartClient.x, e.clientY - panStartClient.y);
    if (moved > MOVE_CANCEL_PX) {
      clearLongPressTimer();
      const startCoords = pendingCell;
      pendingCell = null;
      startDrawingAt(startCoords.r, startCoords.c);
      const currentCoords = getCellCoordsFromClient(e.clientX, e.clientY);
      applyToolAt(currentCoords.r, currentCoords.c);
      return;
    }
  }

  if (!drawing) return;
  const { r, c } = getCellCoordsFromClient(e.clientX, e.clientY);
  applyToolAt(r, c);
});

function stopDrawing(e) {
  if (e && e.pointerId !== undefined) {
    if (canvas?.hasPointerCapture?.(e.pointerId)) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignorar si ya fue liberado
      }
    }
    activePointers.delete(e.pointerId);
  }

  if (activePointers.size < 2) {
    gesture = null;
  }

  if (activePointers.size === 0) {
    if (longPressTimer) {
      clearLongPressTimer();
      if (pendingCell && !panModeActive && !drawing) {
        startDrawingAt(pendingCell.r, pendingCell.c);
      }
    }

    if (drawing && strokeChanged) {
      syncHistoryButtons();
      saveToStorage();
    }

    panModeActive = false;
    panStartClient = null;
    panLastClient = null;
    pendingCell = null;
    drawing = false;
    strokeChanged = false;
    paintedBeforePinch = false;
    if (canvas) canvas.style.cursor = "crosshair";
  }
}

canvas?.addEventListener("pointerup", stopDrawing);
canvas?.addEventListener("pointercancel", stopDrawing);

if (btnTogglePanel && panel) {
  btnTogglePanel.addEventListener("click", () => {
    const collapsed = panel.classList.toggle("collapsed");
    btnTogglePanel.setAttribute("aria-expanded", String(!collapsed));
    btnTogglePanel.textContent = collapsed
      ? "Mostrar controles ▲"
      : "Ocultar controles ▼";
    requestAnimationFrame(renderRulers);
  });
}

function setInfoModalOpen(open) {
  if (!infoModal) return;
  infoModal.classList.toggle("hidden", !open);
}

btnAppInfo?.addEventListener("click", () => setInfoModalOpen(true));
btnCloseInfo?.addEventListener("click", () => setInfoModalOpen(false));
btnAcceptInfo?.addEventListener("click", () => setInfoModalOpen(false));
infoModal?.addEventListener("click", (e) => {
  if (e.target === infoModal) setInfoModalOpen(false);
});

function setTool(nextTool) {
  state.tool = nextTool === "eraser" ? "eraser" : "brush";
  const isEraser = state.tool === "eraser";

  brushBtn?.classList.toggle("active", !isEraser);
  eraserBtn?.classList.toggle("active", isEraser);
  floatBrush?.classList.toggle("active", !isEraser);
  floatEraser?.classList.toggle("active", isEraser);

  saveToStorage();
}

brushBtn?.addEventListener("click", () => setTool("brush"));
eraserBtn?.addEventListener("click", () => setTool("eraser"));
floatBrush?.addEventListener("click", () => setTool("brush"));
floatEraser?.addEventListener("click", () => setTool("eraser"));

btnUndo?.addEventListener("click", undo);
btnRedo?.addEventListener("click", redo);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && infoModal && !infoModal.classList.contains("hidden")) {
    setInfoModalOpen(false);
    return;
  }

  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

  const isMod = e.ctrlKey || e.metaKey;
  if (isMod && e.key.toLowerCase() === "z" && !e.shiftKey) {
    e.preventDefault();
    undo();
    return;
  }
  if ((isMod && e.key.toLowerCase() === "y") || (isMod && e.key.toLowerCase() === "z" && e.shiftKey)) {
    e.preventDefault();
    redo();
    return;
  }

  if (!isMod && !e.altKey && e.key === "Enter") {
    e.preventDefault();
    if (e.shiftKey) {
      if (resizeFromEdge("bottom", 1)) {
        notify(`+1 fila (${state.heightCm} cm alto)`);
      }
    } else if (resizeFromEdge("right", 1)) {
      notify(`+1 columna (${state.widthCm} cm ancho)`);
    }
    return;
  }

  if (!isMod && !e.altKey && (e.key === "Delete" || e.key === "Backspace")) {
    e.preventDefault();
    if (e.shiftKey) {
      if (resizeFromEdge("bottom", -1)) {
        notify(`-1 fila (${state.heightCm} cm alto)`);
      }
    } else if (resizeFromEdge("right", -1)) {
      notify(`-1 columna (${state.widthCm} cm ancho)`);
    }
  }
});

function setZoom(val) {
  state.scale = Math.min(25, Math.max(2, Number(val) || 6));
  if (zoomRange) zoomRange.value = state.scale;
  if (zoomLabel) zoomLabel.textContent = `${state.scale}x`;
  render();
  saveToStorage();
}

zoomRange?.addEventListener("input", (e) => setZoom(e.target.value));

viewport?.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    if (!viewport) return;

    const delta = e.deltaY < 0 ? 1 : -1;
    const nextScale = Math.min(25, Math.max(2, state.scale + delta));
    if (nextScale === state.scale) return;

    const vpRect = viewport.getBoundingClientRect();
    const cursorXInVp = e.clientX - vpRect.left;
    const cursorYInVp = e.clientY - vpRect.top;
    const anchorX = viewport.scrollLeft + cursorXInVp;
    const anchorY = viewport.scrollTop + cursorYInVp;
    const ratio = nextScale / state.scale;

    setZoom(nextScale);

    viewport.scrollLeft = anchorX * ratio - cursorXInVp;
    viewport.scrollTop = anchorY * ratio - cursorYInVp;
  },
  { passive: false }
);

widthInput?.addEventListener("change", (e) => {
  const nextWidth = Math.max(0.1, Number(e.target.value) || 0.1);
  if (Math.abs(nextWidth - state.widthCm) < 0.0001) return;
  const { cellMm } = dims();
  const targetCols = Math.max(1, Math.round((nextWidth * 10) / cellMm));
  const { cols: curCols } = dims();
  resizeByCells(targetCols - curCols, 0);
});

heightInput?.addEventListener("change", (e) => {
  const nextHeight = Math.max(0.1, Number(e.target.value) || 0.1);
  if (Math.abs(nextHeight - state.heightCm) < 0.0001) return;
  const { cellMm } = dims();
  const targetRows = Math.max(1, Math.round((nextHeight * 10) / cellMm));
  const { rows: curRows } = dims();
  resizeByCells(0, targetRows - curRows);
});

resizeOriginSelect?.addEventListener("change", (e) => {
  state.resizeOrigin = e.target.value;
  saveToStorage();
});

cellInput?.addEventListener("input", (e) => {
  const raw = Number(e.target.value);
  state.cellCm = Number.isFinite(raw) ? Math.max(0.03, raw) : 0.03;
  render();
  saveToStorage();
});

cellInput?.addEventListener("blur", () => {
  if (cellInput) cellInput.value = Number(state.cellCm.toFixed(3));
});

colorPicker?.addEventListener("input", (e) => {
  state.color = e.target.value;
  saveToStorage();
});

symmetrySelect?.addEventListener("change", (e) => {
  state.symmetry = e.target.value;
  render();
  saveToStorage();
});

function getLogoPngDataUrl() {
  const logoEl = document.querySelector(".brand-logo") || document.querySelector(".splash-logo");
  if (!logoEl || !logoEl.complete || logoEl.naturalWidth === 0) return null;

  try {
    const size = 128;
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = size;
    tempCanvas.height = size;
    const tctx = tempCanvas.getContext("2d");
    const ratio = Math.min(size / logoEl.naturalWidth, size / logoEl.naturalHeight);
    const w = logoEl.naturalWidth * ratio;
    const h = logoEl.naturalHeight * ratio;
    tctx.drawImage(logoEl, (size - w) / 2, (size - h) / 2, w, h);
    return tempCanvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/* Combina las cabeceras de unidades (fila/columna) + el lienzo para exportar al PDF */
function getExportCanvasDataUrl() {
  const axisSize = 22;
  const combined = document.createElement("canvas");
  combined.width = axisSize + canvas.width;
  combined.height = axisSize + canvas.height;
  const cctx = combined.getContext("2d");

  cctx.fillStyle = "#f1f5f9";
  cctx.fillRect(0, 0, axisSize, axisSize);
  cctx.strokeStyle = "#cbd5e1";
  cctx.strokeRect(0.5, 0.5, axisSize - 1, axisSize - 1);

  if (colNumbersCanvas) cctx.drawImage(colNumbersCanvas, axisSize, 0);
  if (rowNumbersCanvas) cctx.drawImage(rowNumbersCanvas, 0, axisSize);
  cctx.drawImage(canvas, axisSize, axisSize);

  return combined.toDataURL("image/png");
}

btnPdf?.addEventListener("click", () => {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    notify("No se pudo cargar jsPDF (revisa conexión)");
    return;
  }
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const { cols, rows, widthMm, heightMm } = dims();

  let textX = 15;
  const logoData = getLogoPngDataUrl();
  if (logoData) {
    pdf.addImage(logoData, "PNG", 15, 10, 14, 14);
    textX = 32;
  }

  pdf.setFontSize(12);
  pdf.text("Telapp — Patrón de Telar (by Pacha)", textX, 15);
  pdf.setFontSize(9.5);
  pdf.text(
    `Medidas: ${state.widthCm} x ${state.heightCm} cm | Cuadrícula: ${state.cellCm} cm (${cols}x${rows} pts)`,
    textX,
    21
  );

  const startY = 30;
  const maxWidth = 180;
  const maxHeight = 240;
  const ratio = Math.min(maxWidth / widthMm, maxHeight / heightMm, 1);
  const drawW = widthMm * ratio;
  const drawH = heightMm * ratio;

  pdf.addImage(getExportCanvasDataUrl(), "PNG", 15, startY, drawW, drawH);

  let y = startY + drawH + 10;
  const counts = new Map();
  for (const [key, color] of state.cells.entries()) {
    const [r, c] = key.split(",").map(Number);
    if (r >= 0 && r < rows && c >= 0 && c < cols) {
      counts.set(color, (counts.get(color) || 0) + 1);
    }
  }
  if (counts.size > 0 && y < 280) {
    pdf.setFontSize(10);
    pdf.text("Conteo por color:", 15, y);
    y += 6;
    for (const [color, total] of counts.entries()) {
      if (y > 285) break;
      pdf.text(`• ${color}: ${total} puntos`, 18, y);
      y += 5;
    }
  }

  pdf.save("patron-telapp.pdf");
  notify("PDF descargado");
});

btnShare?.addEventListener("click", async () => {
  const serialized = JSON.stringify({
    widthCm: state.widthCm,
    heightCm: state.heightCm,
    cellCm: state.cellCm,
    symmetry: state.symmetry,
    scale: state.scale,
    cells: [...state.cells.entries()]
  });
  const encoded = toBase64(serialized);
  location.hash = encoded;

  try {
    await navigator.clipboard.writeText(location.href);
    notify("Enlace copiado al portapapeles");
  } catch {
    notify("Enlace actualizado en la barra de direcciones");
  }
});

btnClear?.addEventListener("click", () => {
  if (state.cells.size === 0) {
    notify("El lienzo ya está vacío");
    return;
  }
  if (!window.confirm("¿Seguro que quieres borrar todo el patrón?")) return;

  pushHistory();
  state.cells.clear();
  if (location.hash.length > 1) {
    history.replaceState(null, "", location.pathname + location.search);
  }
  render();
  saveToStorage();
  notify("Patrón borrado (puedes usar Deshacer)");
});

function applyUiFromState() {
  syncDimensionInputs();
  if (colorPicker) colorPicker.value = state.color;
  if (symmetrySelect) symmetrySelect.value = state.symmetry;
  if (zoomRange) zoomRange.value = state.scale;
  if (zoomLabel) zoomLabel.textContent = `${state.scale}x`;
  setTool(state.tool);
}

loadFromStorage();

if (location.hash.length > 1) {
  try {
    const decoded = fromBase64(location.hash.slice(1));
    const saved = JSON.parse(decoded);
    state.widthCm =
      saved.widthCm !== undefined
        ? Math.max(0.1, Number(saved.widthCm) || 6)
        : Math.max(0.1, (Number(saved.widthMm) || 60) / 10);
    state.heightCm =
      saved.heightCm !== undefined
        ? Math.max(0.1, Number(saved.heightCm) || 6)
        : Math.max(0.1, (Number(saved.heightMm) || 60) / 10);
    state.cellCm =
      saved.cellCm !== undefined
        ? Math.max(0.03, Number(saved.cellCm) || 0.1)
        : Math.max(0.03, (Number(saved.cellMm) || 1) / 10);
    state.symmetry = saved.symmetry || "none";
    state.scale = Math.min(25, Math.max(2, Number(saved.scale) || 6));
    state.cells = new Map(Array.isArray(saved.cells) ? saved.cells : []);
    saveToStorage();
  } catch {
    // Si el hash no es válido, conserva el estado cargado
  }
}

try {
  applyUiFromState();
  syncHistoryButtons();
  render();
} catch (err) {
  console.error("Error al iniciar:", err);
}
