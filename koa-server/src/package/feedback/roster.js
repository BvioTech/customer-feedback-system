const { staff: seedRoster, defaultStaff } = require('../../../../shared/feedback/staff.ts');

// The workbench keeps its roster in workspace state. Older workspaces were created
// before the roster became configurable, so fall back to the seed list once.
function rosterOf(state) {
  const list = state?.staff;
  return Array.isArray(list) && list.length ? list : seedRoster;
}

function seed() {
  return defaultStaff();
}

function ids(state) {
  return new Map(rosterOf(state).map((person) => [person.name, person.id]));
}

function findById(state, id) {
  return rosterOf(state).find((person) => person.id === id);
}

function findByName(state, name) {
  return rosterOf(state).find((person) => person.name === name);
}

function nextId(state) {
  const used = new Set(rosterOf(state).map((person) => person.id));
  let index = rosterOf(state).length + 1;
  while (used.has('staff-' + String(index).padStart(3, '0'))) index += 1;
  return 'staff-' + String(index).padStart(3, '0');
}

module.exports = { rosterOf, seed, ids, findById, findByName, nextId };
