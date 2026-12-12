// Run against demo-quiz-reliability only. See README.md.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
(async () => {
    const env = await initializeTestEnvironment({ projectId: 'demo-quiz-reliability', database: {
        host: '127.0.0.1', port: 9000, rules: fs.readFileSync(path.join(__dirname, '../database.rules.json'), 'utf8')
    } });
    let checks = 0;
    const pass = async work => { await assertSucceeds(work); checks++; };
    const deny = async work => { await assertFails(work); checks++; };
    try {
        await env.clearDatabase();
        const host = env.authenticatedContext('host').database();
        const alice = env.authenticatedContext('alice').database();
        const bob = env.authenticatedContext('bob').database();
        const anonymous = env.unauthenticatedContext().database();
        const at = Date.now();
        const initial = { hostUid: 'host', expiresAt: at + 3600000, status: 'playing', mode: 'oral',
            teams: ['A', 'B'], roundId: 'r1', clock: { startedAt: at, duration: 30 }, jokers: [true, true] };
        const root = 'rooms/ABCDEF';
        await deny(anonymous.ref(root).set(initial));
        await pass(host.ref(root).transaction(value => value === null ? initial : undefined, undefined, false));
        await deny(alice.ref('rooms').once('value'));
        await deny(anonymous.ref(root).once('value'));
        await pass(alice.ref(root).once('value'));
        await pass(alice.ref(root + '/members/alice').set({ teamIdx: 0 }));
        await pass(bob.ref(root + '/members/bob').set({ teamIdx: 1 }));
        await deny(alice.ref(root + '/members/bob').set({ teamIdx: 0 }));
        await deny(alice.ref(root + '/members/alice').set({ teamIdx: 1 }));
        await deny(alice.ref(root + '/members/alice').remove());
        await deny(alice.ref(root + '/scores').set([100, 0]));
        await deny(alice.ref(root + '/status').set('finished'));
        await deny(alice.ref(root + '/hostUid').set('alice'));
        const event = (uid, teamIdx) => ({ uid, teamIdx, roundId: 'r1', timestamp: Date.now() });
        await deny(alice.ref(root + '/buzz').set(event('alice', 1)));
        const results = await Promise.allSettled([
            alice.ref(root + '/buzz').transaction(value => value === null ? event('alice', 0) : undefined, undefined, false),
            bob.ref(root + '/buzz').transaction(value => value === null ? event('bob', 1) : undefined, undefined, false)
        ]);
        assert.equal(results.filter(result => result.status === 'fulfilled' && result.value.committed).length, 1); checks++;
        const buzz = (await host.ref(root + '/buzz').once('value')).val();
        const winner = buzz.uid === 'alice' ? alice : bob, loser = buzz.uid === 'alice' ? bob : alice;
        const loserUid = buzz.uid === 'alice' ? 'bob' : 'alice', loserTeam = buzz.teamIdx === 0 ? 1 : 0;
        await deny(loser.ref(root + '/buzz').set(event(loserUid, loserTeam)));
        await deny(loser.ref(root + '/answer').set({ ...event(loserUid, loserTeam), choice: 'U2' }));
        await pass(winner.ref(root + '/answer').set({ ...buzz, choice: 'U2' }));
        await deny(winner.ref(root + '/answer').set({ ...buzz, choice: 'Queen' }));
        await pass(winner.ref(root + '/vocalAnswer').set({ ...buzz, text: 'you too', isFinal: true, alternatives: [{ text: 'you too', confidence: 0.8 }] }));
        await deny(winner.ref(root + '/vocalAnswer').set({ ...buzz, text: 'U2', isFinal: true, alternatives: [{ text: 'U2', confidence: 7 }] }));
        await pass(host.ref(root).update({ status: 'playing', buzz: null, answer: null, vocalAnswer: null, roundId: 'r2', scores: [1, 0] }));
        await deny(alice.ref(root + '/buzz').set(event('alice', 0)));
        await pass(alice.ref(root + '/buzz').set({ ...event('alice', 0), roundId: 'r2' }));
        await pass(host.ref(root).update({ mode: 'host' }));
        await deny(alice.ref(root + '/answer').set({ ...event('alice', 0), roundId: 'r2', choice: 'U2' }));
        await deny(host.ref(root).update({ expiresAt: Date.now() + 7200000 }));
        await pass(host.ref(root).remove());
        await env.withSecurityRulesDisabled(async context => context.database().ref(root).set({ ...initial, expiresAt: Date.now() - 1000 }));
        await deny(alice.ref(root).once('value'));
        await deny(alice.ref(root + '/members/alice').set({ teamIdx: 0 }));
        console.log(`${checks} vérifications Firebase réelles réussies, dont un buzz concurrent.`);
    } finally { await env.cleanup(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
