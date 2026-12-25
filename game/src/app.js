// BotArena main application controller (offline ES modules, zero external requests).
import { getAllBots, getBotById, getBotsMap, registerCustomBot } from './bots.js';
import { runDuel } from './engine.js';
import { exportDuelLogJson, importDuelLogJson } from './duelLog.js';
import { compareBotVersions, DEFAULT_COMPARE_SEEDS, DEFAULT_TOURNAMENT_SEEDS, runRoundRobinLeaderboard } from './tournament.js';
import { parseShotParams } from './shots.js';
import {
  renderArenaScreen,
  renderCompareScreen,
  renderDeveloperScreen,
  renderLeaderboardScreen,
  renderReplayScreen,
} from './ui.js';

const DEFAULT_SEED = 'BA-2026-07';

const initialShot = parseShotParams(window.location.search);

const state = {
  tab: initialShot.tab,
  botAId: initialShot.botAId ?? 'taktik',
  botBId: initialShot.botBId ?? 'marge',
  seed: initialShot.seed ?? DEFAULT_SEED,
  legIndex: initialShot.legIndex ?? 0,
  stepIndex: initialShot.stepIndex ?? 10,
  playing: false,
  playTimer: null,
  duelLog: null,
  leaderboard: null,
  cmpXId: 'taktik',
  cmpYId: 'taktik-v2',
  cmpOpponents: ['sprint', 'marge', 'zufall-fix'],
  comparison: null,
  importDraft: '',
  lastImportResult: null,
};

function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
}

function recomputeDuel() {
  const a = getBotById(state.botAId) ?? getAllBots()[0];
  const b = getBotById(state.botBId) ?? getAllBots()[1];
  state.botAId = a.id;
  state.botBId = b.id;
  state.duelLog = runDuel(a, b, state.seed);
  state.seed = state.duelLog.seed;
}

function recomputeLeaderboard() {
  state.leaderboard = runRoundRobinLeaderboard(getAllBots(), DEFAULT_TOURNAMENT_SEEDS);
}

function recomputeComparison() {
  const x = getBotById(state.cmpXId) ?? getBotById('taktik');
  const y = getBotById(state.cmpYId) ?? getBotById('taktik-v2');
  const opps = state.cmpOpponents.map((id) => getBotById(id)).filter(Boolean);
  state.comparison = compareBotVersions(x, y, opps, DEFAULT_COMPARE_SEEDS);
}

function stopPlayback() {
  state.playing = false;
  if (state.playTimer !== null) {
    clearInterval(state.playTimer);
    state.playTimer = null;
  }
}

function togglePlayback() {
  if (state.playing) {
    stopPlayback();
    render();
    return;
  }
  state.playing = true;
  state.playTimer = setInterval(() => {
    if (state.stepIndex < 29) {
      state.stepIndex++;
    } else if (state.legIndex === 0) {
      state.legIndex = 1;
      state.stepIndex = 0;
    } else {
      stopPlayback();
    }
    render();
  }, 550);
  render();
}

function downloadJsonFile() {
  const json = exportDuelLogJson(state.duelLog);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `botarena-${state.duelLog.seed}-${state.duelLog.shortHash}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(`Exported ${state.duelLog.seed} (#${state.duelLog.shortHash})`);
}

function handleImportText(text) {
  state.importDraft = text;
  const res = importDuelLogJson(text, getBotsMap());
  state.lastImportResult = res;
  if (res.ok && res.log) {
    state.duelLog = res.log;
    state.seed = res.log.seed;
    state.botAId = res.log.botA?.id ?? state.botAId;
    state.botBId = res.log.botB?.id ?? state.botBId;
    state.legIndex = 0;
    state.stepIndex = 0;
    showToast(`Imported & verified #${res.log.shortHash}`);
  } else {
    showToast(`Import failed: ${res.errors[0] ?? 'Invalid log'}`);
  }
  render();
}

function jumpToInterestingOrder() {
  const leg = state.duelLog.legs[state.legIndex];
  const tieIdx = leg.steps.findIndex((s, i) => i > state.stepIndex && s.reasonCode === 'TIE_SEAT_A');
  const firstTie = tieIdx >= 0 ? tieIdx : leg.steps.findIndex((s) => s.reasonCode === 'TIE_SEAT_A');
  if (firstTie >= 0) {
    state.stepIndex = firstTie;
    showToast(`Jumped to tie-break Order #${firstTie + 1}`);
  } else {
    showToast('No Seat A tie-break in this leg');
  }
  render();
}

function render() {
  const root = document.getElementById('screen-root');
  if (!root) return;

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });

  if (state.tab === 'arena') root.innerHTML = renderArenaScreen(state);
  else if (state.tab === 'replay') root.innerHTML = renderReplayScreen(state);
  else if (state.tab === 'leaderboard') root.innerHTML = renderLeaderboardScreen(state);
  else if (state.tab === 'compare') root.innerHTML = renderCompareScreen(state);
  else if (state.tab === 'developer') root.innerHTML = renderDeveloperScreen(state);
}

function bindEvents() {
  document.addEventListener('click', (event) => {
    const tabBtn = event.target.closest('.tab-btn');
    if (tabBtn) {
      stopPlayback();
      state.tab = tabBtn.dataset.tab;
      render();
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (action === 'apply-duel') {
      stopPlayback();
      state.botAId = document.getElementById('select-bot-a')?.value ?? state.botAId;
      state.botBId = document.getElementById('select-bot-b')?.value ?? state.botBId;
      state.seed = document.getElementById('input-seed')?.value.trim() || DEFAULT_SEED;
      recomputeDuel();
      render();
    } else if (action === 'set-leg') {
      stopPlayback();
      state.legIndex = Number(actionEl.dataset.leg) === 1 ? 1 : 0;
      render();
    } else if (action === 'step-back') {
      stopPlayback();
      state.stepIndex = Math.max(0, state.stepIndex - 1);
      render();
    } else if (action === 'step-forward') {
      stopPlayback();
      state.stepIndex = Math.min(29, state.stepIndex + 1);
      render();
    } else if (action === 'reset-duel') {
      stopPlayback();
      state.stepIndex = 0;
      render();
    } else if (action === 'toggle-play') {
      togglePlayback();
    } else if (action === 'goto-step') {
      stopPlayback();
      const idx = Number(actionEl.dataset.step);
      if (Number.isInteger(idx) && idx >= 0 && idx < 30) {
        state.stepIndex = idx;
        render();
      }
    } else if (action === 'open-replay') {
      stopPlayback();
      state.tab = 'replay';
      render();
    } else if (action === 'jump-tie') {
      jumpToInterestingOrder();
    } else if (action === 'refresh-leaderboard') {
      recomputeLeaderboard();
      showToast('Leaderboard recomputed');
      render();
    } else if (action === 'open-h2h') {
      stopPlayback();
      state.botAId = actionEl.dataset.a;
      state.botBId = actionEl.dataset.b;
      state.seed = actionEl.dataset.seed;
      state.legIndex = 0;
      state.stepIndex = 0;
      recomputeDuel();
      state.tab = 'replay';
      render();
    } else if (action === 'apply-compare') {
      state.cmpXId = document.getElementById('select-cmp-x')?.value ?? state.cmpXId;
      state.cmpYId = document.getElementById('select-cmp-y')?.value ?? state.cmpYId;
      recomputeComparison();
      render();
    } else if (action === 'open-compare-order') {
      stopPlayback();
      state.botAId = actionEl.dataset.y;
      state.botBId = actionEl.dataset.opp;
      state.seed = actionEl.dataset.seed;
      state.legIndex = Number(actionEl.dataset.leg) === 1 ? 1 : 0;
      state.stepIndex = Number(actionEl.dataset.step) || 0;
      recomputeDuel();
      state.tab = 'replay';
      render();
    } else if (action === 'goto-developer') {
      stopPlayback();
      state.tab = 'developer';
      render();
    } else if (action === 'export-json') {
      downloadJsonFile();
    } else if (action === 'copy-json') {
      const txt = exportDuelLogJson(state.duelLog);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(txt).then(() => showToast('Duel log JSON copied'));
      } else {
        showToast('Clipboard unavailable');
      }
    } else if (action === 'load-current-into-import') {
      state.importDraft = exportDuelLogJson(state.duelLog);
      render();
    } else if (action === 'import-json') {
      const txt = document.getElementById('dev-json-import')?.value ?? '';
      handleImportText(txt);
    } else if (action === 'trigger-import-file') {
      document.getElementById('quick-import-file')?.click();
    } else if (action === 'register-custom-bot') {
      const res = registerCustomBot({
        name: document.getElementById('cb-name')?.value,
        version: document.getElementById('cb-ver')?.value,
        bidFraction: document.getElementById('cb-frac')?.value,
        minProfitPerUnit: document.getElementById('cb-minppu')?.value,
        scarcityWeight: document.getElementById('cb-scarcity')?.value,
        seatBUndercut: document.getElementById('cb-undercut')?.value,
      });
      if (res.ok) {
        recomputeLeaderboard();
        state.cmpYId = res.bot.id;
        recomputeComparison();
        showToast(`Registered ${res.bot.name} v${res.bot.version}`);
        render();
      } else {
        showToast(res.error);
      }
    }
  });

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (target.id === 'quick-import-file' || target.id === 'dev-import-file') {
      const file = target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.tab = 'developer';
        handleImportText(String(reader.result ?? ''));
      };
      reader.readAsText(file);
    }
  });
}

recomputeDuel();
recomputeLeaderboard();
recomputeComparison();
bindEvents();
render();
