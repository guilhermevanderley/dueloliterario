const DIFFICULTY_POINTS = {
  "muito facil": 10,
  "muito fácil": 10,
  facil: 20,
  "fácil": 20,
  medio: 30,
  "médio": 30,
  dificil: 50,
  "difícil": 50,
  "muito dificil": 80,
  "muito difícil": 80
};

const EVENTS = [
  { id: "normal", label: "Rodada padrão", multiplier: 1, timeFactor: 1 },
  { id: "bonus", label: "Rodada bônus: pontuação dobrada", multiplier: 2, timeFactor: 1 },
  { id: "steal", label: "Roubo de pontos: acerto tira 10 do adversário", multiplier: 1, timeFactor: 1 },
  { id: "lightning", label: "Pergunta relâmpago: metade do tempo", multiplier: 1.5, timeFactor: 0.5 }
];

const DEFAULT_TEAMS = [
  { name: "Equipe Arcádia", color: "#4fb6ff", score: 0, combo: 0 },
  { name: "Equipe Aurora", color: "#f1c453", score: 0, combo: 0 }
];

const state = {
  teams: [],
  questions: [],
  themes: [],
  usedIds: new Set(),
  round: 0,
  pairStartIndex: 0,
  current: null,
  timer: null,
  introTimer: null,
  remaining: 30,
  duration: 30,
  event: EVENTS[0]
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const elements = {
  setup: $("#setupScreen"),
  game: $("#gameScreen"),
  final: $("#finalScreen"),
  duelOverlay: $("#duelOverlay"),
  duelTeamA: $("#duelTeamA"),
  duelTeamB: $("#duelTeamB"),
  questionBankModal: $("#questionBankModal"),
  configModal: $("#configModal"),
  teamForm: $("#teamForm"),
  scoreList: $("#scoreList"),
  roundNumber: $("#roundNumber"),
  questionCount: $("#questionCount"),
  jsonStatus: $("#jsonStatus"),
  eventBadge: $("#eventBadge"),
  timeInput: $("#timeInput")
};

function saveState() {
  localStorage.setItem("dueloLiterarioState", JSON.stringify({
    teams: state.teams,
    round: state.round,
    pairStartIndex: state.pairStartIndex,
    duration: Number(elements.timeInput.value) || 30
  }));
}

function loadSavedState() {
  const saved = JSON.parse(localStorage.getItem("dueloLiterarioState") || "null");
  state.teams = [2, 4, 6].includes(saved?.teams?.length) ? saved.teams : structuredClone(DEFAULT_TEAMS);
  state.round = saved?.round || 0;
  state.pairStartIndex = saved?.pairStartIndex % state.teams.length || 0;
  if (state.pairStartIndex % 2 !== 0) state.pairStartIndex = 0;
  elements.timeInput.value = saved?.duration || 30;
}

function normalizeLevel(level) {
  return String(level || "").trim().toLowerCase();
}

function pointsFor(question) {
  return DIFFICULTY_POINTS[normalizeLevel(question.nivel)] || 20;
}

function playSound(type) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const patterns = {
    start: [440, 660, 0.2],
    tick: [880, 880, 0.06],
    correct: [620, 980, 0.22],
    wrong: [180, 120, 0.28]
  };
  const [from, to, time] = patterns[type] || patterns.tick;
  osc.type = type === "wrong" ? "sawtooth" : "sine";
  osc.frequency.setValueAtTime(from, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + time);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + time);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + time + 0.02);
}

function renderTeamsForm() {
  elements.teamForm.innerHTML = "";
  state.teams.forEach((team, index) => {
    const row = document.createElement("div");
    row.className = "team-row";
    row.innerHTML = `
      <input type="text" value="${team.name}" aria-label="Nome da equipe ${index + 1}">
      <input type="color" value="${team.color}" aria-label="Cor da equipe ${index + 1}">
      <button type="button" title="Remover dupla">x</button>
    `;
    const [nameInput, colorInput, removeBtn] = row.children;
    nameInput.addEventListener("input", () => {
      team.name = nameInput.value || `Equipe ${index + 1}`;
      renderScoreboard();
      saveState();
    });
    colorInput.addEventListener("input", () => {
      team.color = colorInput.value;
      renderScoreboard();
      saveState();
    });
    removeBtn.addEventListener("click", () => {
      if (state.teams.length <= 2) return setStatus("Mantenha pelo menos 2 equipes.", false);
      const pairStart = index % 2 === 0 ? index : index - 1;
      state.teams.splice(pairStart, 2);
      state.pairStartIndex = 0;
      renderAll();
    });
    elements.teamForm.append(row);
  });
}

function renderScoreboard() {
  elements.scoreList.innerHTML = "";
  const pairIndices = state.current ? [state.current.A.teamIndex, state.current.B.teamIndex] : [];
  state.teams.forEach((team, index) => {
    const card = document.createElement("div");
    card.className = `score-card ${pairIndices.includes(index) ? "active" : ""}`;
    card.style.setProperty("--team-color", team.color);
    card.innerHTML = `<strong>${team.name}</strong><span>${team.score} pts | combo x${comboMultiplier(team).toFixed(1)}</span>`;
    elements.scoreList.append(card);
  });
  elements.roundNumber.textContent = state.round;
}

function renderAll() {
  renderTeamsForm();
  renderScoreboard();
  saveState();
}

function setStatus(message, ok = true) {
  elements.jsonStatus.textContent = message;
  elements.jsonStatus.style.color = ok ? "#9ee6b7" : "#ffb4b6";
}

function validateQuestionData(data) {
  if (!data || !Array.isArray(data.perguntas)) throw new Error("O JSON precisa conter um array chamado perguntas.");
  const required = ["id", "tema", "nivel", "pergunta", "alternativas", "resposta_correta", "explicacao"];
  data.perguntas.forEach((question, index) => {
    required.forEach((field) => {
      if (!(field in question)) throw new Error(`Pergunta ${index + 1}: campo ausente "${field}".`);
    });
    if (!Array.isArray(question.alternativas) || question.alternativas.length < 2) {
      throw new Error(`Pergunta ${index + 1}: alternativas deve ter pelo menos 2 opções.`);
    }
    if (!Number.isInteger(question.resposta_correta) || question.resposta_correta < 0 || question.resposta_correta >= question.alternativas.length) {
      throw new Error(`Pergunta ${index + 1}: resposta_correta inválida.`);
    }
  });
  return data;
}

// Mantem o banco editavel fora do codigo principal, como pedido no projeto.
async function loadDefaultQuestions() {
  try {
    const response = await fetch("questions.json");
    const data = validateQuestionData(await response.json());
    applyQuestionData(data, "Banco inicial carregado.");
  } catch (error) {
    setStatus(`Falha ao carregar questions.json: ${error.message}`, false);
  }
}

function applyQuestionData(data, message) {
  state.questions = data.perguntas;
  state.themes = data.temas || [...new Set(data.perguntas.map((item) => item.tema))];
  state.usedIds.clear();
  elements.questionCount.textContent = `${state.questions.length} perguntas`;
  setStatus(message);
}

function addTeam() {
  if (state.teams.length >= 6) return setStatus("Limite de 6 equipes atingido.", false);
  const colors = ["#43d17b", "#ff5f63", "#b98cff", "#f28d52"];
  const firstIndex = state.teams.length + 1;
  state.teams.push(
    { name: `Equipe ${firstIndex}`, color: colors[state.teams.length - 2] || "#4fb6ff", score: 0, combo: 0 },
    { name: `Equipe ${firstIndex + 1}`, color: colors[state.teams.length - 1] || "#f1c453", score: 0, combo: 0 }
  );
  renderAll();
}

function startGame() {
  if (![2, 4, 6].includes(state.teams.length)) return setStatus("Cadastre exatamente 2, 4 ou 6 equipes.", false);
  if (state.questions.length < 2) return setStatus("Carregue pelo menos 2 perguntas.", false);
  elements.setup.classList.add("hidden");
  elements.final.classList.add("hidden");
  elements.game.classList.remove("hidden");
  renderScoreboard();
}

function chooseEvent() {
  const roll = Math.random();
  if (roll < 0.12) return EVENTS[1];
  if (roll < 0.22) return EVENTS[2];
  if (roll < 0.34) return EVENTS[3];
  return EVENTS[0];
}

function availableQuestionsByLevel(level) {
  return shuffle(state.questions.filter((q) => normalizeLevel(q.nivel) === level && !state.usedIds.has(q.id)));
}

// Garante duas perguntas distintas com o mesmo nivel de dificuldade.
function pickQuestions() {
  const levels = shuffle([...new Set(state.questions.map((q) => normalizeLevel(q.nivel)))]);
  for (const level of levels) {
    const pool = availableQuestionsByLevel(level);
    if (pool.length >= 2) return [pool[0], pool[1]];
  }
  return null;
}

function startRound() {
  try {
    clearInterval(state.timer);
    clearTimeout(state.introTimer);
    if (![2, 4, 6].includes(state.teams.length)) throw new Error("O jogo precisa de 2, 4 ou 6 equipes.");
    const pickedQuestions = pickQuestions();
    if (!pickedQuestions) {
      showQuestionBankModal();
      return;
    }
    state.round += 1;
    state.event = chooseEvent();
    const [questionA, questionB] = pickedQuestions;
    state.usedIds.add(questionA.id);
    state.usedIds.add(questionB.id);
    const [teamAIndex, teamBIndex] = nextPairIndices();
    state.current = {
      A: { question: questionA, teamIndex: teamAIndex, selectedIndex: null, validated: false },
      B: { question: questionB, teamIndex: teamBIndex, selectedIndex: null, validated: false }
    };
    elements.eventBadge.textContent = state.event.label;
    const configuredDuration = Number(elements.timeInput.value) || 30;
    state.duration = Math.max(5, Math.round(configuredDuration * state.event.timeFactor));
    state.remaining = state.duration;
    renderQuestion("A");
    renderQuestion("B");
    renderScoreboard();
    playSound("start");
    showDuelIntro();
    state.pairStartIndex = (state.pairStartIndex + 2) % state.teams.length;
    saveState();
  } catch (error) {
    setStatus(error.message, false);
  }
}

function showQuestionBankModal() {
  clearInterval(state.timer);
  clearTimeout(state.introTimer);
  elements.duelOverlay.classList.add("hidden");
  elements.questionBankModal.classList.remove("hidden");
  setStatus("Banco de perguntas esgotado.", false);
}

function restartQuestionsAndContinue() {
  state.usedIds.clear();
  elements.questionBankModal.classList.add("hidden");
  setStatus("Perguntas reiniciadas. Você pode iniciar a próxima rodada.");
  saveState();
}

function showDuelIntro() {
  const teamA = state.teams[state.current.A.teamIndex];
  const teamB = state.teams[state.current.B.teamIndex];
  elements.duelTeamA.textContent = teamA.name;
  elements.duelTeamB.textContent = teamB.name;
  elements.duelOverlay.style.setProperty("--team-a", teamA.color);
  elements.duelOverlay.style.setProperty("--team-b", teamB.color);
  elements.duelOverlay.classList.remove("hidden");
  state.introTimer = setTimeout(() => {
    elements.duelOverlay.classList.add("hidden");
    startTimer();
  }, 2700);
}

function nextPairIndices() {
  if (state.pairStartIndex >= state.teams.length) state.pairStartIndex = 0;
  return [state.pairStartIndex, state.pairStartIndex + 1];
}

function renderQuestion(side) {
  const entry = state.current[side];
  const team = state.teams[entry.teamIndex];
  const question = entry.question;
  const card = $(`#card${side}`);
  card.className = "question-card";
  card.style.setProperty("--team-color", team.color);
  $(`#team${side}`).textContent = team.name;
  $(`#theme${side}`).textContent = question.tema;
  $(`#level${side}`).textContent = `${question.nivel} | ${pointsFor(question)} pts`;
  $(`#question${side}`).textContent = question.pergunta;
  $(`#answers${side}`).innerHTML = question.alternativas
    .map((answer, index) => `<li data-side="${side}" data-answer-index="${index}">${String.fromCharCode(97 + index)}) ${answer}</li>`)
    .join("");
  $(`#explain${side}`).textContent = "";
  $(`#explain${side}`).classList.remove("visible");
  $(`#timer${side}`).style.transform = "scaleX(1)";
}

function startTimer() {
  clearInterval(state.timer);
  updateTimerBars();
  state.timer = setInterval(() => {
    state.remaining -= 1;
    if (state.remaining <= 5 && state.remaining > 0) playSound("tick");
    updateTimerBars();
    if (state.remaining <= 0) {
      clearInterval(state.timer);
      finalizeRoundAnswers();
    }
  }, 1000);
}

function updateTimerBars() {
  const ratio = Math.max(0, state.remaining / state.duration);
  $("#timerA").style.transform = `scaleX(${ratio})`;
  $("#timerB").style.transform = `scaleX(${ratio})`;
}

function selectAnswer(side, answerIndex) {
  if (!state.current) return;
  const entry = state.current[side];
  if (entry.validated) return;
  entry.selectedIndex = answerIndex;
  $$(`#answers${side} li`).forEach((item) => {
    item.classList.toggle("selected", Number(item.dataset.answerIndex) === answerIndex);
  });
  $(`#card${side}`).classList.add("waiting");
  if (state.current.A.selectedIndex !== null && state.current.B.selectedIndex !== null) {
    clearInterval(state.timer);
    state.remaining = 0;
    updateTimerBars();
    finalizeRoundAnswers();
  }
  saveState();
}

function revealAnswer(side) {
  if (!state.current) return;
  const question = state.current[side].question;
  const answers = $$(`#answers${side} li`);
  answers[question.resposta_correta]?.classList.add("revealed");
  const selectedIndex = state.current[side].selectedIndex;
  if (selectedIndex !== null && selectedIndex !== question.resposta_correta) {
    answers[selectedIndex]?.classList.add("missed");
  }
  showExplanation(side);
}

function showExplanation(side) {
  const explanation = $(`#explain${side}`);
  explanation.textContent = state.current[side].question.explicacao;
  explanation.classList.add("visible");
}

function comboMultiplier(team) {
  if (team.combo >= 3) return 1.5;
  if (team.combo === 2) return 1.25;
  return 1;
}

function scoreAnswer(side) {
  if (!state.current || state.current[side].validated) return;
  const entry = state.current[side];
  const team = state.teams[entry.teamIndex];
  const opponent = state.teams[side === "A" ? state.current.B.teamIndex : state.current.A.teamIndex];
  const basePoints = pointsFor(entry.question);
  const isCorrect = entry.selectedIndex === entry.question.resposta_correta;
  entry.validated = true;
  revealAnswer(side);
  $(`#card${side}`).classList.remove("waiting");
  if (isCorrect) {
    const gained = Math.round(basePoints * comboMultiplier(team) * state.event.multiplier);
    team.score += gained;
    team.combo += 1;
    if (state.event.id === "steal") opponent.score = Math.max(0, opponent.score - 10);
    $(`#card${side}`).classList.add("correct");
    playSound("correct");
  } else {
    team.combo = 0;
    $(`#card${side}`).classList.add("wrong");
    playSound("wrong");
  }
  renderScoreboard();
  saveState();
}

function finalizeRoundAnswers() {
  if (!state.current) return;
  clearInterval(state.timer);
  scoreAnswer("A");
  scoreAnswer("B");
}

function finishGame() {
  clearInterval(state.timer);
  clearTimeout(state.introTimer);
  elements.duelOverlay.classList.add("hidden");
  elements.questionBankModal.classList.add("hidden");
  elements.setup.classList.add("hidden");
  elements.game.classList.add("hidden");
  elements.final.classList.remove("hidden");
  const ranking = [...state.teams].sort((a, b) => b.score - a.score);
  const topScore = ranking[0]?.score ?? 0;
  const leaders = ranking.filter((team) => team.score === topScore);
  $("#winnerTitle").textContent = leaders.length > 1
    ? `Empate entre ${leaders.map((team) => team.name).join(" e ")}!`
    : `${ranking[0].name} venceu!`;
  $("#rankingList").innerHTML = ranking.map((team, index) => `
    <div class="rank-row" style="--team-color:${team.color}">
      <strong>${ranking.findIndex((ranked) => ranked.score === team.score) + 1}º</strong>
      <span>${team.name}</span>
      <strong>${team.score} pts</strong>
    </div>
  `).join("");
}

function resetGame() {
  clearInterval(state.timer);
  clearTimeout(state.introTimer);
  elements.duelOverlay.classList.add("hidden");
  elements.questionBankModal.classList.add("hidden");
  localStorage.removeItem("dueloLiterarioState");
  state.teams = structuredClone(DEFAULT_TEAMS);
  state.round = 0;
  state.pairStartIndex = 0;
  state.usedIds.clear();
  state.current = null;
  elements.setup.classList.remove("hidden");
  elements.game.classList.add("hidden");
  elements.final.classList.add("hidden");
  renderAll();
}

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function bindEvents() {
  $("#addTeamBtn").addEventListener("click", addTeam);
  $("#startGameBtn").addEventListener("click", startGame);
  $("#newRoundBtn").addEventListener("click", startRound);
  $("#skipBtn").addEventListener("click", startRound);
  $("#finishBtn").addEventListener("click", finishGame);
  $("#restartBtn").addEventListener("click", resetGame);
  $("#resetBtn").addEventListener("click", resetGame);
  $("#fullscreenBtn").addEventListener("click", () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
  $("#finishFromBankBtn").addEventListener("click", finishGame);
  $("#restartQuestionsBtn").addEventListener("click", restartQuestionsAndContinue);
  $("#openConfigBtn").addEventListener("click", () => elements.configModal.classList.remove("hidden"));
  $("#closeConfigBtn").addEventListener("click", () => elements.configModal.classList.add("hidden"));
  elements.configModal.addEventListener("click", (event) => {
    if (event.target === elements.configModal) elements.configModal.classList.add("hidden");
  });
  elements.timeInput.addEventListener("input", saveState);
  document.body.addEventListener("click", (event) => {
    const answer = event.target.closest("[data-side][data-answer-index]");
    if (!answer) return;
    selectAnswer(answer.dataset.side, Number(answer.dataset.answerIndex));
  });
  $("#jsonUpload").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const data = validateQuestionData(JSON.parse(await file.text()));
      applyQuestionData(data, `${file.name} carregado com sucesso.`);
    } catch (error) {
      setStatus(error.message, false);
    }
  });
  window.addEventListener("keydown", (event) => {
    if (event.target.matches("input")) return;
    const keyMap = { n: startRound, f: finishGame, r: resetGame };
    keyMap[event.key.toLowerCase()]?.();
  });
}

loadSavedState();
bindEvents();
renderAll();
loadDefaultQuestions();
