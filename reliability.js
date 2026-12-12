/* Shared connection, preparation and host review helpers. */
const serverNow = () => Date.now() + serverTimeOffset;
let authPromise;
// Recharge un module Firebase (connexion ou base de données) s'il n'a pas pu s'activer au démarrage.
function loadFirebaseModule(file, isReady) {
    return new Promise(resolve => {
        if (isReady()) return resolve('');
        const tag = document.createElement('script');
        tag.src = 'vendor/' + file + '?v=10.7.1&retry=' + Date.now();
        tag.onload = () => resolve(isReady() ? '' : file + ' chargé mais inactif');
        tag.onerror = () => resolve(file + ' bloqué');
        document.head.appendChild(tag);
    });
}
let firebaseModulesPromise = null;
function ensureFirebaseModules() {
    if (!firebaseModulesPromise) firebaseModulesPromise = (async () => {
        const problems = [];
        const a = await loadFirebaseModule('lib-id.js', () => typeof firebase !== 'undefined' && typeof firebase.auth === 'function');
        if (a) problems.push(a);
        const d = await loadFirebaseModule('lib-db.js', () => typeof firebase !== 'undefined' && typeof firebase.database === 'function');
        if (d) problems.push(d);
        if (typeof startFirebaseMonitor === 'function') startFirebaseMonitor();
        return problems;
    })().finally(() => { firebaseModulesPromise = null; });
    return firebaseModulesPromise;
}
async function ensureQuizAuth() {
    let fb = checkFirebase();
    if (fb.ok && (typeof firebase.auth !== 'function' || typeof firebase.database !== 'function')) {
        const problems = await ensureFirebaseModules();
        fb = checkFirebase();
        if (typeof firebase.auth !== 'function' || typeof firebase.database !== 'function') {
            const errs = problems.concat(window.__scriptErrors || [], window.__libFail ? ['bloqués : ' + window.__libFail.join(',')] : []);
            throw new Error('Firebase indisponible (' + (errs.join(' | ') || 'modules absents') + '). Le mode solo reste accessible.');
        }
    }
    if (!fb.ok) throw new Error('Firebase indisponible (' + fb.msg + '). Le mode solo reste accessible.');
    if (firebase.auth().currentUser) return Promise.resolve(firebase.auth().currentUser);
    // Safari peut refuser le stockage (cookies bloqués, navigation privée) : on retombe alors sur une session en mémoire.
    if (!authPromise) authPromise = firebase.auth().setPersistence(firebase.auth.Auth.Persistence.SESSION)
        .catch(() => firebase.auth().setPersistence(firebase.auth.Auth.Persistence.NONE))
        .then(() => firebase.auth().signInAnonymously()).then(result => { state.connectionError = null; return result.user; })
        .finally(() => { authPromise = null; });
    return authPromise;
}
function reportConnectionError(error) {
    console.error(error);
    const message = /auth\/(configuration-not-found|operation-not-allowed)/.test(error?.code || '') ? 'Salons indisponibles : activez Authentication puis la connexion anonyme dans Firebase. Solo disponible.' : 'Connexion refusée ou interrompue. Vérifiez le réseau, l’authentification anonyme et les règles Firebase.' + (error?.code || error?.message ? ` [${String(error.code || error.message).slice(0, 300)}]` : '');
    state.connectionError = message;
    document.getElementById('connection-check').textContent = message;
    const status = document.getElementById('player-status-msg');
    if (status) status.textContent = message;
}
function eventPayload(extra = {}) {
    return { uid: firebase.auth().currentUser.uid, teamIdx: state.myTeamIdx,
        roundId: state.roundId, timestamp: serverNow(), ...extra };
}
async function claimBuzz(teamIdx = state.myTeamIdx) {
    if (!state.roomRef || !state.dbConnected || !state.roundId) return false;
    const room = state.roomRef, roundId = state.roundId;
    const payload = { ...eventPayload(), teamIdx };
    const result = await room.child('buzz').transaction(current => {
        if (current !== null) return;
        return payload;
    }, undefined, false);
    return room === state.roomRef && roundId === state.roundId && (result.committed ||
        (result.snapshot.val()?.uid === payload.uid && result.snapshot.val()?.teamIdx === teamIdx && result.snapshot.val()?.roundId === roundId));
}
window.showHostReview = message => {
    document.getElementById('host-review-message').textContent = message;
    document.getElementById('host-review').classList.remove('hidden');
    document.getElementById('btn-review-retry').classList.toggle('hidden', state.gameMode === 'host' || !state.soloMode);
};
window.hideHostReview = () => document.getElementById('host-review').classList.add('hidden');
document.getElementById('btn-review-correct').onclick = () => { hideHostReview(); btnCorrect.click(); };
document.getElementById('btn-review-wrong').onclick = () => { hideHostReview(); btnWrong.click(); };
document.getElementById('btn-review-retry').onclick = () => window.startVoiceRecognition();
document.getElementById('btn-player-mic').onclick = () => window.startVoiceRecognition();

function showMicState() {
    const el = document.getElementById('mic-check');
    if (!window.isSecureContext) el.textContent = 'Micro bloqué en HTTP local : utilisez Arcade ou Validation hôte.';
    else if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) el.textContent = 'Reconnaissance vocale indisponible : utilisez Arcade ou Validation hôte.';
}
showMicState();
document.getElementById('btn-check-mic').onclick = async () => {
    const el = document.getElementById('mic-check');
    if (!window.isSecureContext || !navigator.mediaDevices) { showMicState(); return; }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach(track => track.stop());
        el.textContent = 'Micro autorisé';
        if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) showMicState();
    } catch { el.textContent = 'Micro refusé : utilisez Arcade ou Validation hôte.'; }
};
window.testQuizSound = async () => {
    const el = document.getElementById('sound-check');
    try {
        initAudio();
        await window.audioContext.resume();
        if (window.audioContext.state !== 'running') throw new Error('Audio bloqué');
        playTone(660, 'sine', 0.3);
        el.textContent = 'Test joué — vérifiez que vous entendez le bip.';
    } catch { el.textContent = 'Son bloqué : réessayez et vérifiez le volume.'; }
};
document.getElementById('btn-check-sound').onclick = window.testQuizSound;
setInterval(() => {
    const el = document.getElementById('connection-check');
    if (state.connectionError) el.textContent = state.connectionError;
    else if (state.dbConnected) el.textContent = 'Firebase connecté';
    else if (!el.textContent.includes('refusée')) el.textContent = 'Firebase déconnecté — solo disponible';
    if (state.roomRef && state.roomExpiresAt && state.roomExpiresAt <= serverNow()) {
        goHome();
        state.connectionError = 'Salon expiré. Créez un nouveau salon.';
    }
    const timer = document.getElementById('player-countdown');
    if (state.role === 'player') timer.textContent = state.remoteStatus === 'playing' && state.remoteClock ? `${QuizUtils.remaining(state.remoteClock, serverNow())} s` : '';
}, 250);
window.addEventListener('unhandledrejection', event => {
    if (/permission|network|disconnect/i.test(event.reason?.message || '')) reportConnectionError(event.reason);
});
