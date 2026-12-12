const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const utils = require('../quiz-utils');
const { createServer } = require('../server');

test('answers reject empty and short fragments, accept aliases and accents', () => {
    const song = { artist: 'U2', title: 'With or Without You' };
    for (const word of ['you too', 'iou tou', 'U2']) assert.equal(utils.correct(word, song, 'grungerock'), true);
    for (const word of ['', '!', 'u', 'you', 'with']) assert.equal(utils.correct(word, song, 'grungerock'), false);
    assert.equal(utils.correct('Celine Dion', { artist: 'Céline Dion' }, '8090'), true);
    assert.equal(utils.correct('Queen', { artist: 'Queen', brand: 'Bohemian Rhapsody', title: 'Somebody to Love' }, 'movies'), false);
    assert.equal(utils.correct('Bohemian Rhapsody', { brand: 'Bohemian Rhapsody' }, 'movies'), true);
});

test('clock resists delayed ticks and resumes with remaining duration', () => {
    const clock = { startedAt: 1000, duration: 30 };
    assert.equal(utils.remaining(clock, 1000), 30);
    assert.equal(utils.remaining(clock, 4501), 27);
    assert.equal(utils.remaining(clock, 40000), 0);
    assert.equal(utils.remaining({ startedAt: 50000, duration: 27 }, 52000), 25);
});

test('static server handles GET, HEAD, methods and blocks non-public paths', async t => {
    const server = createServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = 'http://127.0.0.1:' + server.address().port;
    const response = await fetch(base);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /CRÉER UN SALON/);
    assert.equal((await fetch(base + '/questions-data.js')).status, 200);
    assert.equal((await fetch(base + '/theme_histoire.svg')).status, 200);
    const head = await fetch(base + '/game.js', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    assert.equal((await fetch(base, { method: 'POST' })).status, 405);
    for (const file of ['/.git/config', '/server.js', '/database.rules.json', '/payload.json', '/node_modules/vite/package.json', '/%2e%2e%2fpackage.json', '/photo/../../package.json', '/missing.png']) {
        assert.equal((await fetch(base + file)).status, 404, file);
    }
    assert.equal((await fetch(base + '/%ZZ')).status, 400);
});

function loadGame() {
    const elements = new Map();
    const element = id => {
        if (!elements.has(id)) {
            const classes = new Set(['hidden']);
            const handlers = {};
            elements.set(id, { innerText: '', textContent: '', style: {}, dataset: {},
                classList: { add: (...xs) => xs.forEach(x => classes.add(x)), remove: (...xs) => xs.forEach(x => classes.delete(x)), contains: x => classes.has(x), toggle: () => {} },
                addEventListener: (event, cb) => { handlers[event] = cb; }, click: () => handlers.click?.(),
                querySelector: () => element('child'), querySelectorAll: () => [], appendChild() {}, remove() {}, handlers });
        }
        return elements.get(id);
    };
    const sandbox = { console, QuizUtils: utils, crypto: require('node:crypto').webcrypto,
        localStorage: { getItem: () => null, setItem() {} },
        Audio: function () { this.addEventListener = () => {}; this.pause = () => {}; this.play = () => Promise.resolve(); },
        document: { getElementById: element, querySelector: () => element('query'), querySelectorAll: () => [], createElement: () => element('new') },
        window: { addEventListener() {} }, state: { role: 'host', isPlaying: true, currentTheme: 'grungerock', currentSong: { artist: 'U2', title: 'One' }, roundId: 'r1', timer: 30, teamCount: 2, teams: [{ name: 'A', score: 0 }, { name: 'B', score: 0 }], streakCount: 0 },
        themeCards: [], lastBuzzedTeam: null, vocalHasResult: false,
        setInterval: () => 1, clearInterval() {}, setTimeout: cb => { sandbox.delayed = cb; return 1; }, clearTimeout() {},
        initAudio() {}, updateScores() {}, stopVoiceRecognition() {}, reportConnectionError() {},
        showHostReview: message => { sandbox.review = message; }, hideHostReview() {}, logDebug() {}, serverNow: () => 1000 };
    for (const id of ['btnCorrect','btnWrong','btnNext','countdownEl','hintsEl','revealCard','revealArtist','revealTitle','bravoContainer','validationControls','modifierBadge','btnSoloBuzz']) sandbox[id] = element(id);
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(require.resolve('../game'), 'utf8'), sandbox);
    vm.runInContext('playTone = () => {}; launchBonusParticles = () => {}; displayFeedback = () => {}; victory = () => {}; startAutoNextCountdown = () => {};', sandbox);
    return sandbox;
}

test('host accepts only first active buzz and rejects out-of-turn vocal answers', () => {
    const game = loadGame();
    game.handleRemoteBuzz(0);
    assert.equal(game.lastBuzzedTeam, 0);
    game.handleRemoteBuzz(1);
    assert.equal(game.lastBuzzedTeam, 0);
    game.handleRemoteVocal({ teamIdx: 1, text: 'U2', isFinal: true, alternatives: [{ text: 'U2', confidence: 0.9 }] });
    assert.equal(game.state.teams[1].score, 0);
    assert.equal(game.state.teams[0].score, 0);
});

test('interim/low confidence voice does not score; second confident alternative scores once', () => {
    const game = loadGame();
    game.handleRemoteBuzz(0);
    game.handleRemoteVocal({ teamIdx: 0, text: 'U2', isFinal: false });
    assert.equal(game.state.teams[0].score, 0);
    game.handleRemoteVocal({ teamIdx: 0, text: 'U2', isFinal: true, alternatives: [{ text: 'U2', confidence: 0.1 }] });
    assert.equal(game.state.teams[0].score, 0);
    assert.match(game.review, /Confiance insuffisante/);
    const answer = { teamIdx: 0, text: 'you', isFinal: true, alternatives: [{ text: 'you', confidence: 0.9 }, { text: 'you too', confidence: 0.8 }] };
    game.handleRemoteVocal(answer);
    assert.equal(game.state.teams[0].score, 1);
    game.handleRemoteVocal(answer);
    assert.equal(game.state.teams[0].score, 1);
});

test('host validation mode never scores automatically', () => {
    const game = loadGame(); game.state.gameMode = 'host'; game.handleRemoteBuzz(0);
    game.handleRemoteAnswer({ teamIdx: 0, roundId: 'r1', choice: 'U2' });
    game.handleRemoteVocal({ teamIdx: 0, text: 'U2', isFinal: true });
    assert.equal(game.state.teams[0].score, 0);
    game.btnCorrect.click();
    assert.equal(game.state.teams[0].score, 1);
});

test('duplicate wrong answers cannot penalize twice; old rounds cannot score', () => {
    const game = loadGame(); game.state.gameMode = 'buttons'; game.state.currentModifier = 'bomb'; game.state.teams[0].score = 10;
    game.handleRemoteBuzz(0);
    game.handleRemoteAnswer({ teamIdx: 0, roundId: 'old', choice: 'U2' });
    assert.equal(game.state.teams[0].score, 10);
    const wrong = { teamIdx: 0, roundId: 'r1', choice: 'Queen' };
    game.handleRemoteAnswer(wrong); game.handleRemoteAnswer(wrong);
    assert.equal(game.state.teams[0].score, 7);
});

test('culture questions: oral answers are tolerant, numbers must be exact, wrong choices never match', () => {
    const { SONG_DATABASE } = require('../questions-data');
    const all = Object.values(SONG_DATABASE).flat();
    const find = answer => all.find(q => q.answer === answer);
    assert.equal(utils.voiceCorrect('euh en 1789', find('1789'), 'histoire'), true);
    assert.equal(utils.voiceCorrect('1788', find('1789'), 'histoire'), false);
    assert.equal(utils.voiceCorrect('louis quatorze', find('Louis XIV'), 'histoire'), true);
    assert.equal(utils.voiceCorrect('toutankamon', find('Toutânkhamon'), 'histoire'), true);
    assert.equal(utils.voiceCorrect('huit', find('8'), 'sciences'), true);
    assert.equal(utils.voiceCorrect('la seine', find('La Loire'), 'geo'), false);
    assert.ok(all.length >= 200);
    for (const q of all) {
        assert.equal(utils.correct(q.answer, q, q.theme), true, q.question);
        assert.equal(q.hints.length, 3, q.question);
        for (const wrong of q.hints) assert.equal(utils.correct(wrong, q, q.theme), false, `${wrong} / ${q.question}`);
    }
});

test('culture questions: every question has a short explanation', () => {
    const { RAW_QUESTIONS, QUESTION_EXPLANATIONS, SONG_DATABASE } = require('../questions-data.js');
    for (const theme of Object.keys(RAW_QUESTIONS)) {
        assert.strictEqual((QUESTION_EXPLANATIONS[theme] || []).length, RAW_QUESTIONS[theme].length, theme);
        for (const q of SONG_DATABASE[theme]) {
            assert.ok(q.explanation && q.explanation.length > 20 && q.explanation.length < 220, q.question);
        }
    }
});
