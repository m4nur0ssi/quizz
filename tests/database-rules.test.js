// Fast policy regression checks. These evaluate the rule predicates; the Firebase
// emulator remains necessary to verify Firebase's compiler and server semantics.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const rules = require('../database.rules.json').rules;
const roomRules = rules.rooms.$room;
class Snapshot {
    constructor(value) { this.value = value ?? null; }
    val() { return this.value; }
    exists() { return this.value !== null; }
    child(path) { return new Snapshot(String(path).split('/').reduce((v, key) => v?.[key], this.value)); }
    hasChildren(keys) { return keys.every(key => this.child(key).exists()); }
    isNumber() { return typeof this.value === 'number'; }
    isString() { return typeof this.value === 'string'; }
}
const now = 100000;
function room() { return { hostUid: 'host', expiresAt: now + 60000, status: 'playing', mode: 'oral', roundId: 'r1', teams: ['A','B'], members: { alice: { teamIdx: 0 }, bob: { teamIdx: 1 } }, clock: { startedAt: now - 1000, duration: 30 } }; }
const payload = (uid = 'alice', teamIdx = 0) => ({ uid, teamIdx, roundId: 'r1', timestamp: now });
function evaluate(expression, { uid = 'alice', data = null, next = null, current = room(), vars = {} } = {}) {
    if (typeof expression === 'boolean') return expression;
    return vm.runInNewContext(expression.replace(/\.matches\((\/[^\n]+?\/[a-z]*)\)/g, '.match($1) !== null'), {
        auth: uid === null ? null : { uid }, data: new Snapshot(data), newData: new Snapshot(next),
        root: new Snapshot({ rooms: { ABCDEF: current } }), now, $room: 'ABCDEF', ...vars
    });
}
test('rooms cannot be listed; anonymous unauthenticated clients cannot read or create', () => {
    assert.equal(rules['.read'], false); assert.equal(rules['.write'], false);
    assert.equal(evaluate(roomRules['.read'], { uid: null, data: room() }), false);
    assert.equal(evaluate(roomRules['.write'], { uid: null, next: room() }), false);
    assert.equal(evaluate(roomRules['.write'], { uid: 'host', next: room() }), true);
});
test('players cannot write room scores, impersonate host or change their team', () => {
    assert.equal(evaluate(roomRules['.write'], { data: room(), next: { ...room(), scores: [99] } }), false);
    assert.equal(evaluate(roomRules['.write'], { uid: 'host', data: room(), next: room() }), true);
    assert.equal(evaluate(roomRules.members.$uid['.write'], { data: { teamIdx: 0 }, next: { teamIdx: 1 }, vars: { $uid: 'alice' } }), false);
    assert.equal(evaluate(roomRules.members.$uid['.write'], { next: { teamIdx: 0 }, vars: { $uid: 'bob' } }), false);
    assert.equal(evaluate(roomRules.members.$uid['.write'], { next: { teamIdx: 0 }, vars: { $uid: 'alice' } }), true);
});
test('first buzz wins; spoofed, stale, late and expired buzzes are denied', () => {
    const rule = roomRules.buzz['.write'];
    assert.equal(evaluate(rule, { next: payload() }), true);
    assert.equal(evaluate(rule, { data: payload('bob', 1), next: payload() }), false);
    assert.equal(evaluate(rule, { next: payload('alice', 1) }), false);
    assert.equal(evaluate(rule, { next: { ...payload(), roundId: 'old' } }), false);
    assert.equal(evaluate(rule, { next: payload(), current: { ...room(), clock: { startedAt: 0, duration: 30 } } }), false);
    assert.equal(evaluate(rule, { next: payload(), current: { ...room(), expiresAt: now - 1 } }), false);
});
test('answers require buzz ownership; duplicate answers and host-mode auto answers are denied', () => {
    const current = { ...room(), buzz: payload() };
    assert.equal(evaluate(roomRules.answer['.write'], { current, next: { ...payload(), choice: 'U2' } }), true);
    assert.equal(evaluate(roomRules.answer['.write'], { current, uid: 'bob', next: { ...payload('bob',1), choice: 'U2' } }), false);
    assert.equal(evaluate(roomRules.answer['.write'], { current, data: { ...payload(), choice: 'U2' }, next: { ...payload(), choice: 'U2' } }), false);
    assert.equal(evaluate(roomRules.answer['.write'], { current: { ...current, mode: 'host' }, next: { ...payload(), choice: 'U2' } }), false);
});
test('expired rooms reject player writes and reads', () => {
    const current = { ...room(), expiresAt: now - 1 };
    assert.equal(evaluate(roomRules['.read'], { data: current, current }), false);
    assert.equal(evaluate(roomRules.members.$uid['.write'], { current, next: { teamIdx: 0 }, vars: { $uid: 'alice' } }), false);
});
