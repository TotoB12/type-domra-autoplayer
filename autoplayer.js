(() => {
  'use strict';
  if (location.origin !== 'https://type.domra.me' ||
      typeof roomConnection === 'undefined' || !roomConnection)
    throw Error('Join a room first.');
  if (window.typeDomraAutoplayer?.running) return window.typeDomraAutoplayer;
  const limit = 5, expires = Date.now() + 1800000;
  const original = { apply: applyRoomSnapshot, sync: syncRoom, finish: racePractice.finish };
  const practice = racePractice, timers = new Set(), completed = new Set();
  const baseline = roomConnection.raceId - (roomConnection.finished ? 0 : 1);
  let busy = false, pending = false, race = 0, due = 0, nodes = [], cursor = 0;
  const api = window.typeDomraAutoplayer = { running: true, results: [], stop };
  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); if (api.running) fn(); }, ms);
    timers.add(id);
    return id;
  }
  function stop() {
    if (!api.running) return;
    api.running = false;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    if (applyRoomSnapshot === apply) applyRoomSnapshot = original.apply;
    if (syncRoom === sync) syncRoom = original.sync;
    if (practice.finish === finish) practice.finish = original.finish;
    if (roomConnection) document.getElementById('room-leave').click();
  }
  async function sync(room) {
    if (!api.running || roomConnection !== room) return;
    if (busy) { pending = true; return; }
    busy = true;
    clearTimeout(room.poll);
    try { await original.sync(room); }
    finally {
      busy = false;
      if (pending && api.running && roomConnection === room) {
        pending = false;
        clearTimeout(room.poll);
        room.poll = later(() => sync(room), 0);
      }
    }
  }
  function finish(mistakes) {
    original.finish(mistakes);
    if (!api.running || !roomConnection) return;
    clearTimeout(roomConnection.poll);
    sync(roomConnection);
  }
  function pump() {
    if (!api.running || !roomConnection || !practice.canType()) return;
    const input = document.getElementById('typing-input'), until = performance.now() + 8;
    if (!nodes.length) {
      nodes = [...document.querySelectorAll('#lesson .character')];
      cursor = nodes.findIndex(node => node.hasAttribute('data-current'));
    }
    while (cursor >= 0 && cursor < nodes.length && practice.canType() && performance.now() < until) {
      const node = nodes[cursor], key = node.classList.contains('space') ? ' ' : node.textContent;
      input.value = '\u200b' + key;
      input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: key }));
      if (node.hasAttribute('data-current')) break;
      cursor++;
    }
    if (practice.canType()) later(pump, 4);
  }
  function launch() {
    if (!roomConnection || !api.running) return;
    const delay = roomConnection.startsAt - performance.now();
    if (delay > 0) later(launch, delay);
    else pump();
  }
  function apply(room, snap) {
    original.apply(room, snap);
    if (!api.running || roomConnection !== room) return;
    if (room.raceId !== race) {
      race = room.raceId; nodes = []; cursor = 0;
      if (!room.finished && room.hasRaceText) launch();
    }
    if (snap.race?.finished && race > baseline && !completed.has(race)) {
      completed.add(race);
      api.results.push({ race, standings: document.getElementById('race-players').innerText });
      due = Date.now() + 10000;
      if (completed.size >= limit) stop();
    }
  }
  function tick() {
    if (Date.now() >= expires || !roomConnection) { stop(); return; }
    const button = document.getElementById('room-start');
    if (!button.hidden && !button.disabled && (!roomConnection.raceId || (due && Date.now() >= due))) {
      due = 0; button.click();
    }
    later(tick, 50);
  }
  applyRoomSnapshot = apply;
  later(() => { syncRoom = sync; practice.finish = finish; }, 5500);
  if (!roomConnection.finished && roomConnection.hasRaceText) { race = roomConnection.raceId; launch(); }
  else due = Date.now() + 10000;
  later(stop, expires - Date.now());
  tick();
  return api;
})();
