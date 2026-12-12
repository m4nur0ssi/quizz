const logDebug = (msg) => {
    console.log(msg);
    const logEl = document.getElementById('debug-log');
    if (logEl) {
        logEl.textContent = `[${new Date().toLocaleTimeString()}] ${msg}\n` + logEl.textContent;
    }
};

const checkFirebase = () => {
    if (typeof firebase === 'undefined') return { ok: false, msg: 'script non chargé' + (window.__libFail ? ' : ' + window.__libFail.join(',') : '') };
    if (!firebase.apps || firebase.apps.length === 0) {
        // Démarrage de secours si le fichier de configuration n'a pas pu le faire.
        if (!window.QUIZ_FB_CONFIG) return { ok: false, msg: 'configuration non chargée' + (window.__cfgFail ? ' (fichier bloqué)' : '') };
        try { firebase.initializeApp(window.QUIZ_FB_CONFIG); }
        catch (error) { return { ok: false, msg: 'démarrage impossible : ' + ((error && (error.code || error.message)) || error) }; }
        if (typeof startFirebaseMonitor === 'function') startFirebaseMonitor();
    }
    return { ok: true, msg: 'Firebase OK' };
};

logDebug('Script loaded v2026_v55.0');

// ✅ Retire le loader overlay dès que la page est prête
window.addEventListener('load', () => {
    const overlay = document.querySelector('.loader-overlay');
    if (overlay) {
        overlay.style.opacity = '0';
        setTimeout(() => { overlay.remove(); }, 500);
    }
});

// Tentative de synchronisation immédiate
setTimeout(() => {
    if (window.syncSongs) window.syncSongs();
}, 100);

// Global Error Handler for remote debugging
window.onerror = function (msg, url, lineNo, columnNo, error) {
    logDebug(`ERROR: ${msg} line:${lineNo} col:${columnNo}`);
    return false;
};

window.audioContext = null;
function initAudio() {
    if (!window.audioContext) {
        window.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
}
window.initAudio = initAudio;

const state = {
    screen: 'role',
    teams: [
        { name: 'Équipe 1', score: 0 },
        { name: 'Équipe 2', score: 0 },
        { name: 'Équipe 3', score: 0 },
        { name: 'Équipe 4', score: 0 }
    ],
    teamCount: 2,
    currentTheme: null,
    timer: 30,
    interval: null,
    isPlaying: false,
    currentSong: null,
    round: 0,
    maxRounds: 20,
    playedSongs: [],
    failedSongs: [],
    streakTeam: null,
    streakCount: 0,
    currentModifier: null,
    mysteryRate: 1.0,
    speedBonusActive: false,
    winningTeam: null,
    jokers: [true, true, true, true],
    activeJoker: null,
    soloMode: false,
    soloCorrect: 0, // Nombre de chansons trouvées correctement (indépendant des bonus de points)
    soloErrors: 0,

    // Multiplayer State
    role: null,
    roomId: null,
    gameMode: 'oral',
    myTeamIdx: null,
    roomRef: null,
    songsUntilWheel: 0,

    songs: {}
};

// Initialisation différée pour s'assurer que SONG_DATABASE est chargé
function syncSongs() {
    if (typeof SONG_DATABASE !== 'undefined' && Object.keys(state.songs).length === 0) {
        state.songs = SONG_DATABASE;
        logDebug("Database synchronisée : " + Object.keys(state.songs).length + " thèmes.");
        return true;
    }
    return Object.keys(state.songs).length > 0;
}

// UI Elements
const screens = {
    home: document.getElementById('screen-home'),
    themes: document.getElementById('screen-themes'),
    game: document.getElementById('screen-game'),
    results: document.getElementById('screen-results'),
    role: document.getElementById('screen-role'),
    player: document.getElementById('screen-player')
};

// Lobby / Setup Elements (Shared)
const btnRoleHost = document.getElementById('btn-role-host');
const btnRolePlayer = document.getElementById('btn-role-player');
const btnJoinRoom = document.getElementById('btn-join-room');
const inputRoomCode = document.getElementById('input-room-code');
const selectTeamJoin = document.getElementById('select-team-join');
const roomCodeDisplay = document.getElementById('room-code-display');
const currentRoomIdSpan = document.getElementById('current-room-id');
const playerLobby = document.getElementById('player-lobby');
const playerGame = document.getElementById('player-game');
const waitingMsg = document.getElementById('waiting-msg');
const btnPlayerBuzz = document.getElementById('btn-player-buzz');
const btnPlayerJoker = document.getElementById('btn-player-joker');
const playerChoices = document.getElementById('player-choices');
const modeButtons = document.querySelectorAll('.mode-btn');
const btnCreateTeams = document.getElementById('btn-create-teams');
const navHome = document.getElementById('nav-home');
const modalTeams = document.getElementById('modal-teams');
const btnStartGame = document.getElementById('btn-start-game');
const themeCards = document.querySelectorAll('.theme-card');
const countdownEl = document.getElementById('countdown');
const hintsEl = document.getElementById('hints');
const revealCard = document.getElementById('reveal-card');
const revealArtist = document.getElementById('reveal-artist');
const revealTitle = document.getElementById('reveal-title');
const btnNext = document.getElementById('btn-next');
const teamButtons = document.querySelectorAll('.team-btn');
const btnCorrect = document.getElementById('btn-correct');
const btnWrong = document.getElementById('btn-wrong');
const validationControls = document.getElementById('validation-controls');
const bravoContainer = document.getElementById('bravo-container');
const modifierBadge = document.getElementById('modifier-badge');
const btnSoloBuzz = document.getElementById('btn-solo-buzz');
const soloBuzzContainer = document.getElementById('solo-buzz-container');

let lastBuzzedTeam = null;

// Firebase Connection Monitor
let serverTimeOffset = 0;
let firebaseMonitorStarted = false;
function startFirebaseMonitor() {
    if (firebaseMonitorStarted || typeof firebase === 'undefined' || !firebase.apps.length || typeof firebase.database !== 'function') return;
    firebaseMonitorStarted = true;
    firebase.database().ref('.info/serverTimeOffset').on('value', (snap) => {
        serverTimeOffset = snap.val() || 0;
    });
    firebase.database().ref('.info/connected').on('value', (snap) => {
        const connected = snap.val();
        state.dbConnected = connected;
        const statusEl = document.getElementById('firebase-status');
        if (statusEl) {
            statusEl.innerText = connected ? "DB CONNECTÉE ✅" : "DB DÉCONNECTÉE ❌";
            statusEl.style.color = connected ? "#00ff88" : "#ff3366";
            statusEl.style.cursor = "pointer";
            statusEl.onclick = () => {
                logDebug("Tentative de reconnexion manuelle...");
                firebase.database().goOnline();
            };
        }
    });
}

startFirebaseMonitor();

function showScreen(name) {
    if (!screens[name]) return;
    Object.values(screens).forEach(s => s && s.classList.remove('active'));
    screens[name].classList.add('active');
    state.screen = name;
    document.querySelector('.preflight')?.classList.toggle('hidden', ['game', 'results'].includes(name));
}

function goHome() {
    state.sessionGeneration = (state.sessionGeneration || 0) + 1;
    state.preparingAudio = false;
    state.roundId = null;
    window.stopVoiceRecognition?.();
    window.hideHostReview?.();
    clearTimeout(autoNextTimeout);
    clearInterval(autoNextInterval);
    clearTimeout(soloOralFallbackTimeout);
    window.playerAudio?.pause();
    window.keepAliveAudio?.pause();
    lastBuzzedTeam = null;
    if (state.roomRef && state.role === 'host') {
        state.roomRef.off();
        state.roomRef.remove().catch(reportConnectionError);
        state.roomRef = null;
        state.roomId = null;
    }
    if (state.role === 'player') {
        if (state.roomRef) state.roomRef.off();
        if (window.teamListener) window.teamListener.off();
        state.role = null;
        state.roomId = null;
        state.roomRef = null;
        state.myTeamIdx = null;
        if (playerLobby) playerLobby.classList.remove('hidden');
        if (playerGame) playerGame.classList.add('hidden');
    }
    if (state.role === 'host') {
        state.isPlaying = false;
        if (typeof audioPlayer !== 'undefined') audioPlayer.pause();
        if (state.interval) clearInterval(state.interval);
    }
    state.soloMode = false;
    showScreen('role');
}
window.goHome = goHome;

if (navHome) {
    navHome.addEventListener('click', goHome);
    navHome.addEventListener('touchstart', (e) => { e.preventDefault(); goHome(); }, { passive: false });
}

// A room is created only after anonymous authentication succeeds.
btnRoleHost.addEventListener('click', async () => {
    btnRoleHost.disabled = true;
    try {
        const user = await ensureQuizAuth();
        if (state.roomRef) { state.roomRef.off(); await state.roomRef.remove(); }
        state.roomRef = null;
        state.soloMode = false;
        state.role = 'host';
        const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        for (let attempt = 0; attempt < 5; attempt++) {
            const bytes = crypto.getRandomValues(new Uint8Array(6));
            const code = Array.from(bytes, b => charset[b % charset.length]).join('');
            const ref = firebase.database().ref('rooms/' + code);
            const result = await ref.transaction(current => current === null ? {
                hostUid: user.uid, expiresAt: serverNow() + 8 * 60 * 60 * 1000,
                status: 'initiating', timestamp: serverNow(), mode: state.gameMode,
                teams: state.teams.slice(0, state.teamCount).map(t => t.name)
            } : undefined, undefined, false);
            if (!result.committed) continue;
            state.roomId = code;
            state.roomRef = ref;
            state.roomExpiresAt = result.snapshot.val().expiresAt;
            break;
        }
        if (!state.roomRef) throw new Error('Impossible de créer un code disponible.');
        currentRoomIdSpan.innerText = state.roomId;
        roomCodeDisplay.classList.remove('hidden');
        state.roomRef.child('buzz').on('value', snap => {
            const val = snap.val();
            if (val && val.roundId === state.roundId) handleRemoteBuzz(val.teamIdx);
        });
        state.roomRef.child('answer').on('value', snap => {
            const val = snap.val();
            if (val && val.roundId === state.roundId) handleRemoteAnswer(val);
        });
        state.roomRef.child('vocalAnswer').on('value', snap => {
            const val = snap.val();
            if (val && val.roundId === state.roundId) handleRemoteVocal(val);
        });
        state.roomRef.child('activeJoker').on('value', snap => { state.activeJoker = snap.val(); });
        syncHostTeams();
        modalTeams.classList.add('active');
    } catch (error) {
        reportConnectionError(error);
    } finally { btnRoleHost.disabled = false; }
});

logDebug('Script initialized (v2026_v55.0)');

// Prevent iOS bounce on non-scrollable containers
document.addEventListener('touchmove', function (e) {
    if (!e.target.closest('.screen')) {
        e.preventDefault();
    }
}, { passive: false });

// QR code de l'accueil : pointe vers l'adresse du site ouverte (sans paramètres), pour l'ouvrir d'un scan sur téléphone.
(function renderHomeQr() {
    const box = document.getElementById('home-qr');
    if (!box || typeof qrcode !== 'function') return;
    try {
        const url = location.origin + location.pathname;
        const qr = qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        box.title = url;
        // Même hauteur que le bloc titre (titre + sous-titre)
        const text = document.querySelector('#screen-role .home-head-text');
        const fit = () => { if (!text) return; const h = Math.round(text.getBoundingClientRect().height); if (h > 40) { box.style.width = h + 'px'; box.style.height = h + 'px'; } };
        fit(); window.addEventListener('resize', fit); window.addEventListener('load', fit);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    } catch (error) { box.remove(); }
})();

// QR code « rejoindre le salon » : affiché chez l'hôte tant qu'un salon est ouvert.
// Il ouvre le site avec ?room=CODE, ce qui remplit directement l'écran Rejoindre.
(function setupRoomQr() {
    const display = document.getElementById('room-code-display');
    const codeEl = document.getElementById('current-room-id');
    const panel = document.getElementById('room-qr-panel');
    const box = document.getElementById('room-qr');
    const label = document.getElementById('room-qr-code');
    if (!display || !codeEl || !panel || !box) return;
    // Sorti de la barre de menu (son flou d'arrière-plan décalerait la position fixe).
    document.body.appendChild(panel);
    let shown = '';
    const update = () => {
        const code = (codeEl.textContent || '').trim().toUpperCase();
        const active = !display.classList.contains('hidden') && /^[A-Z0-9]{6}$/.test(code) && state.role === 'host' && !!state.roomRef;
        panel.classList.toggle('hidden', !active);
        if (!active || code === shown || typeof qrcode !== 'function') return;
        try {
            const qr = qrcode(0, 'M');
            qr.addData(location.origin + location.pathname + '?room=' + code);
            qr.make();
            box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
            if (label) label.textContent = code;
            shown = code;
        } catch (error) { panel.classList.add('hidden'); }
    };
    new MutationObserver(update).observe(display, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true, characterData: true });
    setInterval(update, 1000);
    update();
})();

// Arrivée par le QR code du salon : ouvre « Rejoindre » avec le code déjà saisi.
(function joinFromLink() {
    const code = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) return;
    const go = () => {
        const btn = document.getElementById('btn-role-player');
        const input = document.getElementById('input-room-code');
        if (!btn || !input) return;
        btn.click();
        input.value = code;
        input.dispatchEvent(new Event('input'));
        // Retire ?room= de l'adresse pour qu'un rechargement ne relance pas la saisie.
        try { history.replaceState(null, '', location.pathname); } catch (e) {}
    };
    if (document.readyState === 'complete') setTimeout(go, 300); else window.addEventListener('load', () => setTimeout(go, 300));
})();
