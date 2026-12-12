/**
 * LOBBY JS - STITCH 2026 - v55.0
 */
let oralFallbackTimeout = null;
const SILENCE_SRC = "data:audio/wav;base64,UklGRigAAABXQVZFRm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAP8A/wD/Lw==";

// Use global window scope for shared audio elements
if (!window.playerAudio) window.playerAudio = new Audio();
if (!window.keepAliveAudio) window.keepAliveAudio = new Audio();

window.lastSyncRate = 1.0;

btnRolePlayer.addEventListener('click', () => {
    state.role = 'player';
    showScreen('player');
    if (inputRoomCode) {
        inputRoomCode.value = '';
        lastFetchedCode = '';
        selectTeamJoin.innerHTML = '<option value="">Entrez le code...</option>';
        btnJoinRoom.disabled = true;
        btnJoinRoom.innerText = 'REJOINDRE LE JEU';
        setTimeout(() => inputRoomCode.focus(), 150);
    }
});

window.populateTeams = (teams) => {
    if (!teams) return;
    const teamArray = Array.isArray(teams) ? teams : Object.values(teams);
    const prevSelection = selectTeamJoin.value;

    selectTeamJoin.innerHTML = '';
    if (teamArray.length === 0) {
        selectTeamJoin.innerHTML = '<option value="">Salon vide (Ajustez hôte)</option>';
        return;
    }

    teamArray.forEach((name, idx) => {
        if (name) {
            if (state.teams[idx]) state.teams[idx].name = name;
            const opt = document.createElement('option');
            opt.value = idx;
            opt.innerText = name.toString().toUpperCase();
            selectTeamJoin.appendChild(opt);
        }
    });

    if (selectTeamJoin.options.length > 0) {
        if (prevSelection !== "" && Array.from(selectTeamJoin.options).some(o => o.value === prevSelection)) {
            selectTeamJoin.value = prevSelection;
        } else {
            selectTeamJoin.selectedIndex = 0;
        }
    }

    btnJoinRoom.disabled = false;
    btnJoinRoom.classList.add('primary');

    const statusEl = document.getElementById('firebase-status');
    if (statusEl) {
        if (!state.dbConnected) {
            statusEl.innerText = "DB DÉCONNECTÉE — RECONNEXION…";
            statusEl.style.color = "#ff9900";
        } else {
            statusEl.innerText = "DB CONNECTÉE ✅";
            statusEl.style.color = "#00ff88";
        }
    }
};

// --- MODE SOLO ---
const btnSoloMode = document.getElementById('btn-solo-mode');
if (btnSoloMode) {
    const launchSolo = () => {
        const inputSoloName = document.getElementById('input-solo-name');
        const soloName = (inputSoloName && inputSoloName.value.trim()) ? inputSoloName.value.trim() : 'SOLO';

        const activeSoloModeBtn = document.querySelector('.solo-mode-btn.active');
        if (activeSoloModeBtn) {
            state.gameMode = activeSoloModeBtn.getAttribute('data-solo-mode');
        }

        state.soloMode = true;
        state.roomId = null;
        state.roomRef = null;
        state.role = 'host';
        state.teamCount = 1;
        state.teams[0].name = soloName;
        state.teams[0].score = 0;
        for (let i = 1; i < 4; i++) state.teams[i].score = 0;
        state.round = 0;
        state.soloCorrect = 0;
        state.soloErrors = 0;
        state.playedSongs = [];
        state.failedSongs = [];
        state.jokers = [true, true, true, true];
        state.activeJoker = null;

        const block1 = document.getElementById('block-team-1');
        const btn1 = block1 ? block1.querySelector('.team-btn') : null;
        if (btn1) btn1.innerText = "BUZZ";
        ['block-team-2', 'block-team-3', 'block-team-4'].forEach(id => {
            const b = document.getElementById(id); if (b) b.classList.add('hidden');
        });
        if (block1) {
            // Hide team blocks in solo mode as the huge BUZZ button is used instead
            block1.classList.add('hidden');
        }

        const chip1 = document.getElementById('score-team-1');
        if (chip1) {
            chip1.classList.remove('hidden');
            const modeName = state.gameMode === 'buttons' ? 'ARCADE' : 'ORAL';
            chip1.innerText = `${soloName} [${modeName}]: 0`;
        }
        ['score-team-2', 'score-team-3', 'score-team-4'].forEach(id => {
            const c = document.getElementById(id); if (c) c.classList.add('hidden');
        });

        document.querySelectorAll('.joker-btn').forEach(b => b.classList.add('hidden'));

        state.roomRef = null;
        state.roomId = null;

        const roomCodeDisplay = document.getElementById('room-code-display');
        if (roomCodeDisplay) roomCodeDisplay.classList.add('hidden');

        if (window.syncSongs) window.syncSongs();

        // --- NOUVEAU : Pré-autorisation du micro ---
        if (state.gameMode === 'oral' || !state.gameMode) {
            // Check for secure context (Required for Mic)
            const isSecure = window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
            if (!isSecure) {
                console.warn("MICROPHONE: Connexion non sécurisée. Le micro ne s'activera probablement pas sur cet appareil.");
            }

            if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                console.log("Demande de pré-autorisation micro...");
                navigator.mediaDevices.getUserMedia({ audio: true })
                    .then(stream => {
                        stream.getTracks().forEach(t => t.stop());
                        logDebug("✅ Microphone autorisé et prêt.");
                    })
                    .catch(e => {
                        console.error("Microphone denied or insecure:", e);
                    });
            }
        }

        window.initAudio();
        if (window.audioContext) window.audioContext.resume().catch(() => { });

        // Anti-blocage mobile : "primer" le player sur ce geste utilisateur
        if (typeof audioPlayer !== 'undefined') {
            audioPlayer.src = "data:audio/wav;base64,UklGRigAAABXQVZFVZmIBAAwAACIAAAAhQAAQAEAgAMEFBMUEjMDADf/f/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/u/+7/7v/y/+7/";
            audioPlayer.play().then(() => audioPlayer.pause()).catch(() => { });
        }

        showScreen('themes');
    };
    btnSoloMode.addEventListener('click', launchSolo);
}

// --- SOLO MODE SELECTOR ---
const soloModeBtns = document.querySelectorAll('.solo-mode-btn');
soloModeBtns.forEach(btn => {
    const handleSoloModeClick = () => {
        soloModeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.gameMode = btn.getAttribute('data-solo-mode');
        // Sync normal mode buttons too
        modeButtons.forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-mode') === state.gameMode);
        });
        // Update chip if playing
        const chip1 = document.getElementById('score-team-1');
        if (state.soloMode && chip1) {
            const modeName = state.gameMode === 'buttons' ? 'ARCADE' : 'ORAL';
            const name = state.teams[0].name || 'SOLO';
            chip1.innerText = `${name} [${modeName}]: ${state.teams[0].score}`;
        }
    };
    btn.addEventListener('click', handleSoloModeClick);
});

// --- MODE SELECTOR (NORMAL) ---
modeButtons.forEach(btn => {
    const handleModeClick = () => {
        modeButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.gameMode = btn.getAttribute('data-mode');

        // Sync solo buttons for visual consistency
        soloModeBtns.forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-solo-mode') === state.gameMode);
        });

        if (state.roomRef) {
            state.roomRef.update({ mode: state.gameMode });
        }
    };
    btn.addEventListener('click', handleModeClick);
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); handleModeClick(); }, { passive: false });
});

let lastFetchedCode = "";
async function fetchTeams(code) {
    code = (code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    btnJoinRoom.disabled = true;
    if (window.teamListener) { window.teamListener.off(); window.teamListener = null; }
    if (code.length !== 6) {
        lastFetchedCode = '';
        selectTeamJoin.innerHTML = '<option value="">Entrez les 6 caractères du salon</option>';
        return;
    }
    lastFetchedCode = code;
    try {
        await ensureQuizAuth();
        if (lastFetchedCode !== code) return;
        window.teamListener = firebase.database().ref('rooms/' + code);
        window.teamListener.on('value', snapshot => {
            if (lastFetchedCode !== code) return;
            const room = snapshot.val();
            if (room && room.expiresAt > serverNow()) {
                state.gameMode = room.mode;
                window.populateTeams(room.teams);
            } else {
                selectTeamJoin.innerHTML = '<option value="">Salon introuvable ou expiré</option>';
                btnJoinRoom.disabled = true;
            }
        }, error => { showTeamsError(error); });
    } catch (error) { showTeamsError(error); }
}
function showTeamsError(error) {
    reportConnectionError(error);
    const code = error?.code || error?.message || '';
    selectTeamJoin.innerHTML = '<option value="">Connexion à Firebase impossible' + (code ? ' (' + String(code).replace(/[<>&"]/g, '').slice(0, 300) + ')' : '') + '. Retapez le code pour réessayer.</option>';
    btnJoinRoom.disabled = true;
}
inputRoomCode.maxLength = 6;
inputRoomCode.placeholder = 'CODE À 6 CARACTÈRES';
inputRoomCode.addEventListener('input', () => fetchTeams(inputRoomCode.value));

const handleJoinRoom = async () => {
    if (btnJoinRoom.disabled) return;
    const code = inputRoomCode.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code) || selectTeamJoin.value === '') return;
    btnJoinRoom.disabled = true;
    btnJoinRoom.innerText = 'CONNEXION...';
    // Prime the audio element synchronously from this user gesture.
    window.playerAudio.src = SILENCE_SRC;
    window.playerAudio.play().then(() => window.playerAudio.pause()).catch(() => {});
    if (document.getElementById('check-remote-audio').checked && window.QuestionVoice) window.QuestionVoice.unlock();
    try {
        const user = await ensureQuizAuth();
        const ref = firebase.database().ref('rooms/' + code);
        const room = (await ref.once('value')).val();
        const teamIdx = Number(selectTeamJoin.value);
        if (!room || room.expiresAt <= serverNow() || !room.teams?.[teamIdx]) throw new Error('Salon expiré');
        await ref.child('members/' + user.uid).set({ teamIdx });
        if (state.roomRef) state.roomRef.off();
        state.roomRef = ref;
        state.roomId = code;
        state.myTeamIdx = teamIdx;
        state.isRemote = document.getElementById('check-remote-audio').checked;
        playerLobby.classList.add('hidden');
        playerGame.classList.remove('hidden');
        document.getElementById('player-room-badge').innerText = 'ROOM: ' + code;
        if (window.teamListener) window.teamListener.off();
        ref.on('value', snap => {
            const data = snap.val();
            if (data && data.expiresAt > serverNow()) updatePlayerInterface(data);
            else { goHome(); document.getElementById('connection-check').textContent = 'Salon fermé ou expiré.'; }
        }, error => { goHome(); reportConnectionError(error); });
    } catch (error) { reportConnectionError(error); }
    finally { btnJoinRoom.disabled = false; btnJoinRoom.innerText = 'REJOINDRE LE JEU'; }
};

btnJoinRoom.addEventListener('click', handleJoinRoom);
btnJoinRoom.addEventListener('touchstart', (e) => {
    e.preventDefault();
    handleJoinRoom();
}, { passive: false });

// --- BRUTE FORCE AUDIO UNLOCK ---
const runAudioTest = (event) => {
    event?.preventDefault();
    window.testQuizSound();
};

const btnTestAudio = document.getElementById('btn-test-audio');
if (btnTestAudio) {
    btnTestAudio.addEventListener('click', runAudioTest);
    btnTestAudio.addEventListener('touchstart', runAudioTest, { passive: false });
}

// --- À PLUSIEURS SUR CET ÉCRAN : pas de salon, pas de téléphone ---
const localModeBtns = document.querySelectorAll('.local-mode-btn');
let localMode = 'host';
localModeBtns.forEach(btn => btn.addEventListener('click', () => {
    localModeBtns.forEach(b => b.classList.toggle('active', b === btn));
    localMode = btn.getAttribute('data-local-mode');
}));
function prepareLocalGame() {
    // Quitte un éventuel salon en ligne ouvert depuis cet écran.
    if (state.roomRef && state.role === 'host') {
        state.roomRef.off();
        state.roomRef.remove().catch(() => {});
    }
    state.roomRef = null;
    state.roomId = null;
    state.soloMode = false;
    state.role = 'host';
    state.gameMode = localMode;
    const roomCodeDisplay = document.getElementById('room-code-display');
    if (roomCodeDisplay) roomCodeDisplay.classList.add('hidden');
}

// Team Setup
const btnCreateTeamsEl = document.getElementById('btn-create-teams');
if (btnCreateTeamsEl) {
    btnCreateTeamsEl.addEventListener('click', () => {
        prepareLocalGame();
        const modalTeams = document.getElementById('modal-teams');
        if (modalTeams) modalTeams.classList.add('active');
        syncHostTeams();
    });

    btnCreateTeamsEl.addEventListener('touchstart', (e) => {
        e.preventDefault();
        prepareLocalGame();
        const modalTeams = document.getElementById('modal-teams');
        if (modalTeams) modalTeams.classList.add('active');
        syncHostTeams();
    }, { passive: false });
}

// Team Sync for Host
function syncHostTeams() {
    if (state.role !== 'host' || !state.roomId) return;
    const teamNames = [];
    for (let i = 1; i <= state.teamCount; i++) {
        const input = document.getElementById(`input-team-${i}`);
        if (input) teamNames.push(input.value || `Équipe ${i}`);
    }

    if (state.roomRef) state.roomRef.update({ teams: teamNames });


}

// Team Count Selector
const countContainer = document.querySelector('.count-btns');
if (countContainer) {
    const handleCountSelection = (btn) => {
        document.querySelectorAll('.count-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.teamCount = parseInt(btn.getAttribute('data-count'));

        for (let i = 1; i <= 4; i++) {
            const input = document.getElementById(`input-team-${i}`);
            if (input) {
                if (i <= state.teamCount) input.classList.remove('hidden');
                else input.classList.add('hidden');
            }
        }
        syncHostTeams();
    };

    countContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.count-btn');
        if (btn) handleCountSelection(btn);
    });

    countContainer.addEventListener('touchstart', (e) => {
        const btn = e.target.closest('.count-btn');
        if (btn) {
            e.preventDefault();
            handleCountSelection(btn);
        }
    }, { passive: false });
}

document.querySelectorAll('.team-inputs input').forEach(input => {
    input.addEventListener('focus', function () {
        if (this.value.includes('Équipe')) this.value = '';
    });
    input.addEventListener('input', syncHostTeams);
});

const startGame = () => {
    const teamNames = [];
    for (let i = 0; i < 4; i++) {
        const val = document.getElementById(`input-team-${i + 1}`).value;
        state.teams[i].name = val || `Équipe ${i + 1}`;
        if (i < state.teamCount) teamNames.push(state.teams[i].name);

        const scoreChip = document.getElementById(`score-team-${i + 1}`);
        const teamBlock = document.getElementById(`block-team-${i + 1}`);

        if (i < state.teamCount) {
            if (scoreChip) scoreChip.classList.remove('hidden');
            if (teamBlock) teamBlock.classList.remove('hidden');
            const btn = teamBlock ? teamBlock.querySelector('.team-btn') : null;
            if (btn) {
                btn.innerText = state.teams[i].name;
            }
        } else {
            if (scoreChip) scoreChip.classList.add('hidden');
            if (teamBlock) teamBlock.classList.add('hidden');
        }
    }

    if (state.roomRef) {
        state.roomRef.update({
            teams: teamNames,
            status: 'lobby',
            timestamp: Date.now()
        });
    }

    updateScores();
    modalTeams.classList.remove('active');
    window.initAudio();
    if (window.audioContext) window.audioContext.resume();
    showScreen('themes');
};

btnStartGame.addEventListener('click', startGame);
btnStartGame.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startGame();
}, { passive: false });

function updateScores() {
    for (let i = 0; i < state.teamCount; i++) {
        const chip = document.getElementById(`score-team-${i + 1}`);
        if (chip) {
            let label = state.teams[i].name;
            if (state.soloMode && i === 0) {
                const modeName = state.gameMode === 'buttons' ? 'ARCADE' : 'ORAL';
                label = `${state.teams[0].name} [${modeName}]`;
            }
            chip.innerText = `${label}: ${state.teams[i].score}`;
        }
    }
    if (state.roomRef) {
        state.roomRef.update({
            scores: state.teams.slice(0, state.teamCount).map(t => ({ name: t.name, score: t.score }))
        });
    }
}
// --- REMOTE SYNC & PLAYER UI ---

window.updatePlayerInterface = (roomData) => {
    if (!roomData) return;
    renderPlayerScoreboard(roomData.scores);
    state.roundId = roomData.roundId;
    state.remoteStatus = roomData.status;
    state.remoteClock = roomData.clock;
    state.roomExpiresAt = roomData.expiresAt;
    const canSpeak = ['buzzed', 'feedback'].includes(roomData.status) && roomData.buzzerTeam === state.myTeamIdx && roomData.mode === 'oral';
    document.getElementById('btn-player-mic').classList.toggle('hidden', !canSpeak);
    state.canSpeak = canSpeak;
    if (!canSpeak) stopVoiceRecognition();

    if (roomData.mode) state.gameMode = roomData.mode;

    // UI Elements
    const waitingMsg = document.getElementById('waiting-msg');
    const btnPlayerBuzz = document.getElementById('btn-player-buzz');
    const playerChoices = document.getElementById('player-choices');
    const btnPlayerJoker = document.getElementById('btn-player-joker');
    const playerModifierZone = document.getElementById('player-modifier-zone');
    const playerModifierBadge = document.getElementById('player-modifier-badge');
    const playerWheelZone = document.getElementById('player-wheel-zone');
    const playerWheelMsg = document.getElementById('player-wheel-msg');
    const playerWheelExpl = document.getElementById('player-wheel-expl');
    const playerViz = document.getElementById('player-viz');

    if (!waitingMsg) return;

    // Question affichée sur le téléphone pendant la manche.
    const playerQuestion = document.getElementById('player-question');
    if (playerQuestion) {
        const showQ = ['playing', 'loading', 'buzzed', 'feedback'].includes(roomData.status) && roomData.question;
        playerQuestion.classList.toggle('hidden', !showQ);
        if (showQ) {
            document.getElementById('player-question-theme').textContent = roomData.themeLabel || '';
            document.getElementById('player-question-text').textContent = roomData.question;
        }
    }

    // Mode Distance Logic
    const remoteCheckEl = document.getElementById('check-remote-audio');
    if (remoteCheckEl) {
        state.isRemote = remoteCheckEl.checked;
        localStorage.setItem("isRemote", state.isRemote);
    } else if (state.isRemote === undefined) {
        state.isRemote = localStorage.getItem("isRemote") === "true";
    }
    const isRemote = state.isRemote;

    // Helper map for modifiers
    const modifierMap = {
        bonus1: { emoji: '🎁', title: '+1 PT', desc: 'Bonus surprise !', cls: 'modifier-bonus1' },
        bonus3: { emoji: '💎', title: 'ULTRA +3', desc: 'Bonus massif !', cls: 'modifier-bonus3' },
        double: { emoji: '🔥', title: 'DOUBLES', desc: 'Points x2 !', cls: 'modifier-double' },
        mystery: { emoji: '🌀', title: 'MYSTÈRE', desc: 'Vitesse modifiée !', cls: 'modifier-mystery' },
        fast: { emoji: '⏱️', title: 'CHRONO', desc: '10 secondes !', cls: 'modifier-fast' },
        steal: { emoji: '🏴‍☠️', title: 'PIRATE', desc: 'Vol de points !', cls: 'modifier-steal' },
        bomb: { emoji: '💣', title: 'BOMBE', desc: '-3 si erreur !', cls: 'modifier-fast' }
    };

    // 1. Sync Modifier
    if (playerModifierZone && playerModifierBadge) {
        if (roomData.currentModifier && roomData.currentModifier !== 'normal' && modifierMap[roomData.currentModifier]) {
            const mod = modifierMap[roomData.currentModifier];
            playerModifierBadge.innerText = `${mod.emoji} ${mod.title}`;
            playerModifierBadge.className = `modifier-badge ${mod.cls}`;
            playerModifierZone.classList.remove('hidden');
        } else {
            playerModifierZone.classList.add('hidden');
        }
    }

    // 2. Sync Wheel
    if (playerWheelZone) {
        if (roomData.status === 'wheel_waiting' || roomData.status === 'wheel_spinning') {
            playerWheelZone.classList.remove('hidden');
            if (waitingMsg) waitingMsg.style.display = 'none'; // Force hide status msg during wheel

            const isSpinning = roomData.status === 'wheel_spinning';
            if (playerWheelMsg) {
                playerWheelMsg.innerText = isSpinning ? "LA ROUE TOURNE..." : (roomData.wheelTeamName || "L'ÉQUIPE").toUpperCase() + " LANCE LA ROUE...";
            }

            // Find current modifier details
            if (roomData.currentModifier && roomData.currentModifier !== 'normal' && modifierMap[roomData.currentModifier]) {
                const mod = modifierMap[roomData.currentModifier];
                if (playerWheelExpl) {
                    playerWheelExpl.innerHTML = `
                        <div class="wheel-expl-emoji" style="color:var(--secondary); text-shadow:0 0 10px var(--secondary);">${mod.emoji}</div>
                        <div class="wheel-expl-title">${mod.title}</div>
                        <div class="wheel-expl-desc" style="font-size:0.9rem; opacity:0.8; margin-top:5px;">${mod.desc}</div>
                    `;
                    playerWheelExpl.classList.remove('hidden');
                }
            } else {
                if (playerWheelExpl) playerWheelExpl.classList.add('hidden');
            }
        } else {
            playerWheelZone.classList.add('hidden');
            if (waitingMsg) waitingMsg.style.display = ''; // Restore status msg
        }
    }

    // 3. Main Status Handling - USE CLASSLIST, NOT CLASSNAME
    if (waitingMsg) {
        waitingMsg.classList.remove('status-active', 'status-waiting', 'status-finished', 'status-buzzed');
        waitingMsg.classList.add('player-status-indicator');
    }

    if (roomData.status === 'playing' || roomData.status === 'loading') {
        const isPlaying = roomData.status === 'playing';
        stopVoiceRecognition();

        // Only update text if not showing unlock button
        if (!document.getElementById('btn-unlock-audio')) {
            waitingMsg.innerText = isPlaying ? "RÉFLÉCHISSEZ… ET BUZZEZ !" : "CHARGEMENT...";
        }
        waitingMsg.classList.add(isPlaying ? 'status-active' : 'status-waiting');

        const isArcade = roomData.mode === 'buttons';
        const showHints = isPlaying && (roomData.showHintsToPlayer || isArcade) && roomData.choices;

        if (isPlaying && !showHints && !isArcade) {
            btnPlayerBuzz.classList.remove('hidden');
            btnPlayerBuzz.disabled = false;
        } else {
            btnPlayerBuzz.classList.add('hidden');
        }

        if (showHints) showPlayerChoices(roomData.choices);
        else playerChoices.classList.add('hidden');

        // Mode distance : la question est lue à voix haute sur ce téléphone (une fois par manche).
        if (state.isRemote && isPlaying && roomData.question && state.spokenRound !== roomData.roundId && window.QuestionVoice) {
            state.spokenRound = roomData.roundId;
            window.QuestionVoice.speak(roomData.question);
        }
        if (playerViz) playerViz.classList.toggle('hidden', !isPlaying);

    } else if (roomData.status === 'buzzed' || roomData.status === 'feedback') {
        if (window.QuestionVoice) window.QuestionVoice.stop();
        if (playerViz) playerViz.classList.add('hidden');

        const isMyTurn = (roomData.buzzerTeam === state.myTeamIdx);
        btnPlayerBuzz.classList.add('hidden');

        if (isMyTurn) {
            waitingMsg.innerText = roomData.status === 'feedback' ? (roomData.feedbackMsg || "VÉRIFICATION...") : "C'EST À VOUS !";
            waitingMsg.classList.add('status-active');
            if (roomData.mode === 'host') waitingMsg.innerText = 'Répondez à voix haute : l’hôte valide.';

            // Respect showHintsToPlayer in oral mode (delay fallback)
            const showChoices = (roomData.mode === 'buttons' || roomData.showHintsToPlayer);
            if (roomData.choices && showChoices) showPlayerChoices(roomData.choices);
            else playerChoices.classList.add('hidden');
        } else {
            waitingMsg.innerText = roomData.status === 'feedback' ? (roomData.feedbackMsg || "VÉRIFICATION...") : (roomData.buzzerName || "Quelqu'un") + " a buzzé !";
            waitingMsg.classList.add('status-buzzed');
            playerChoices.classList.add('hidden');
            stopVoiceRecognition();
        }

    } else if (roomData.status === 'finished_song') {
        stopVoiceRecognition();
        if (window.QuestionVoice) window.QuestionVoice.stop();

        const isWinner = (roomData.winnerTeam === state.myTeamIdx);
        const titleLine = isWinner ? "BRAVO ! 🎉" : (roomData.winnerTeam !== null ? "DOMMAGE ! ⏳" : "TEMPS ÉCOULÉ ! ⌛");
        const coverImg = "";

        // Build score list for sync
        let scoresHtm = "<div class='player-scores-list'>";
        if (roomData.scores) {
            [...roomData.scores].sort((a, b) => b.score - a.score).forEach((t, i) => {
                scoresHtm += `<div class="player-score-item ${i === 0 ? 'gold' : ''}"><span>${QuizUtils.escapeHTML(t.name)}</span><span>${QuizUtils.escapeHTML(t.score)} PTS</span></div>`;
            });
        }
        scoresHtm += "</div>";

        waitingMsg.innerHTML = `
            <div style="font-size:1.4rem; font-weight:900; color:var(--secondary); margin-bottom:15px; letter-spacing:2px; text-shadow:0 0 20px var(--secondary);">FIN DE LA QUESTION</div>
            ${coverImg}
            <div class="player-result-title" style="color:${isWinner ? 'var(--secondary)' : 'var(--primary)'}; font-size:1.8rem; margin:10px 0;">${titleLine}</div>
            <div style="font-size:0.95rem; color:rgba(255,255,255,0.8); text-transform:none; letter-spacing:0; line-height:1.35; margin-top:15px; border-top:1px solid rgba(255,255,255,0.1); padding-top:12px;">${QuizUtils.escapeHTML(roomData.revealedTitle || "")}</div>
            <div style="font-size:0.8rem; color:var(--text-dim); text-transform:uppercase; letter-spacing:2px; margin-top:12px;">La réponse était :</div>
            <div style="font-size:1.4rem; font-weight:900; color:white; margin:8px 0 20px; line-height:1.2;">${QuizUtils.escapeHTML((roomData.revealedArtist || "?").toUpperCase())}</div>
            ${roomData.revealedExplanation ? `<div class="reveal-explanation player-explanation"><span class="reveal-explanation-label">💡 Le savais-tu ?</span><span class="reveal-explanation-text">${QuizUtils.escapeHTML(roomData.revealedExplanation)}</span></div>` : ''}
            ${scoresHtm}
        `;
        waitingMsg.className = 'player-status-indicator status-finished';
        btnPlayerBuzz.classList.add('hidden');
        playerChoices.classList.add('hidden');

    } else if (roomData.status === 'finished') {
        stopVoiceRecognition();
        waitingMsg.innerHTML = "<div class='player-result-title'>PARTIE TERMINÉE !</div>";
        if (roomData.scores) {
            let podiumHtm = "<div class='player-scores-list' style='margin-top:20pxScale;'>";
            [...roomData.scores].sort((a, b) => b.score - a.score).forEach((t, i) => {
                podiumHtm += `<div class="player-score-item ${i === 0 ? 'gold' : ''}"><span>#${i + 1} ${QuizUtils.escapeHTML(t.name)}</span><span>${QuizUtils.escapeHTML(t.score)} PTS</span></div>`;
            });
            podiumHtm += "</div>";
            waitingMsg.innerHTML += podiumHtm;
        }
        showScreen('player');
    }

    // Joker button visibility
    if (btnPlayerJoker) {
        const isJokerUsed = roomData.jokers && roomData.jokers[state.myTeamIdx] === false;
        const showJoker = !isJokerUsed && roomData.status === 'playing' && (roomData.mode === 'buttons' || roomData.jokerAvailableThisRound);
        btnPlayerJoker.classList.toggle('hidden', !showJoker);
    }

    // Spin button visibility
    const btnPlayerSpin = document.getElementById('btn-player-spin');
    if (btnPlayerSpin) {
        const isMyTurnToSpin = (roomData.status === 'wheel_waiting' && roomData.wheelTeamIdx === state.myTeamIdx);
        btnPlayerSpin.classList.toggle('hidden', !isMyTurnToSpin);
    }
};

// Wheel Spin Trigger
const btnPlayerSpin = document.getElementById('btn-player-spin');
if (btnPlayerSpin) {
    const triggerSpin = () => {
        if (state.roomRef) {
            state.roomRef.child('wheelSpin').set(true).catch(reportConnectionError);
            btnPlayerSpin.classList.add('hidden');
        }
    };
    btnPlayerSpin.addEventListener('click', triggerSpin);
    btnPlayerSpin.addEventListener('touchstart', (e) => {
        e.preventDefault();
        triggerSpin();
    }, { passive: false });
}

// BUZZ Trigger for Player
if (btnPlayerBuzz) {
    const handleBuzz = async () => {
        if (btnPlayerBuzz.disabled || !state.roomRef) return;
        btnPlayerBuzz.disabled = true;
        try {
            if (!await claimBuzz()) { waitingMsg.innerText = 'Une autre équipe a buzzé, ou connexion indisponible.'; return; }
            waitingMsg.innerText = state.gameMode === 'host' ? 'Répondez à voix haute : l’hôte valide.' : 'À vous ! Touchez Répondre pour activer le micro.';
        } catch (error) { reportConnectionError(error); }
        finally { btnPlayerBuzz.disabled = false; }
    };
    btnPlayerBuzz.addEventListener('click', handleBuzz);
    btnPlayerBuzz.addEventListener('touchstart', (e) => {
        e.preventDefault();
        handleBuzz();
    }, { passive: false });
}

// --- VOICE RECOGNITION (STITCH 2026) ---
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isRecognizing = false;

let vocalHasResult = false;

function setupRecognition(instance) {
    if (!instance) return;
    instance.lang = 'fr-FR';
    instance.continuous = false;
    instance.interimResults = true;
    instance.maxAlternatives = 5;

    instance.onstart = () => {
        state.recognitionRound = state.roundId;
        isRecognizing = true;
        vocalHasResult = false;
        logDebug("🎤 Micro ON");
        const msg = document.getElementById('waiting-msg');
        if (msg) msg.innerText = "🎤 JE VOUS ÉCOUTE...";
    };

    instance.onresult = async (event) => {
        if (state.recognitionRound !== state.roundId) return;
        if (!(state.soloMode ? lastBuzzedTeam !== null && !state.isPlaying : state.canSpeak)) return;
        const result = event.results[event.resultIndex];
        const alternatives = Array.from(result).slice(0, 5).map(item => ({ text: item.transcript.slice(0, 300), confidence: item.confidence || 0 }));
        const transcript = alternatives[0]?.text || '';
        vocalHasResult = result.isFinal;
        if (state.soloMode) {
            handleRemoteVocal({ teamIdx: 0, text: transcript, alternatives, isFinal: result.isFinal });
        } else if (state.roomRef && result.isFinal) {
            try { await state.roomRef.child('vocalAnswer').set(eventPayload({ text: transcript, alternatives, isFinal: true })); }
            catch (error) { reportConnectionError(error); }
        }
        document.getElementById('waiting-msg').innerText = 'J’ai entendu : ' + transcript;
    };
    instance.onend = () => {
        isRecognizing = false;
        if (!vocalHasResult && state.soloMode && lastBuzzedTeam !== null && !state.isPlaying) {
            showHostReview('Aucune réponse reconnue. Réessayez le micro ou choisissez une proposition.');
            showHints();
        }
    };

    instance.onerror = (event) => {
        isRecognizing = false;
        if (event.error === 'aborted') {
            logDebug("🎤 Micro: Aborted (Normal ignore)");
            return;
        }
        logDebug("🎤 Micro Error: " + event.error);
        if (event.error === 'not-allowed') {
            const msg = document.getElementById('waiting-msg');
            if (msg) msg.innerText = "MICRO BLOQUÉ (Vérifiez réglages iOS)";
        }
    };
}

if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    setupRecognition(recognition);
}

function startVoiceRecognition() {
    try {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR || !window.isSecureContext || state.gameMode === 'host') return false;
        if (!state.soloMode && !state.canSpeak) return false;

        if (!recognition) {
            recognition = new SR();
            setupRecognition(recognition);
        }

        if (isRecognizing) return true;

        isRecognizing = true;
        try { recognition.start(); }
        catch (error) { isRecognizing = false; return false; }
        return true;
    } catch (e) {
        logDebug("🎤 Recognition Start Error: " + e.message);
        isRecognizing = false;
        return false;
    }
}
function stopVoiceRecognition() {
    if (recognition && isRecognizing) {
        try {
            recognition.abort();
            isRecognizing = false;
            logDebug("🎤 Micro STOPPED (Forced)");
        } catch (e) {
            logDebug("🎤 Mic Stop Error: " + e.message);
        }
    }
}
window.stopVoiceRecognition = stopVoiceRecognition;
window.startVoiceRecognition = startVoiceRecognition;

function syncRemoteAudio(url, rate, serverTime, position = 0) { // Hérité du quiz musical (non utilisé).
    if (!url || !window.playerAudio) return;
    window.lastSyncRate = rate || 1.0;

    // Si on joue déjà cette URL, on s'assure juste d'être en lecture
    if (window.playerAudio.src && window.playerAudio.src.includes(url)) {
        if (window.playerAudio.paused) {
            window.playerAudio.play().catch(e => { });
        }
        if (window.playerAudio.playbackRate !== rate) window.playerAudio.playbackRate = rate;
        return;
    }

    logDebug("📖 Sync New Song: " + url.split('/').pop());
    window.playerAudio.loop = false;
    window.playerAudio.src = url;
    window.playerAudio.load(); // Explicit load fixes some iOS Safari stream locks
    try { window.playerAudio.playbackRate = rate; } catch (e) { }

    // Calculate offset based on server time + offset
    const now = Date.now() + (typeof serverTimeOffset !== 'undefined' ? serverTimeOffset : 0);
    let offset = position + Math.max(0, (now - serverTime) / 1000) * rate;

    // Safety: don't seek too far or into negative
    if (offset < 0) offset = 0;
    // v54.5: Better safety for short previews
    if (offset > 28) offset = 0;

    // NEVER set currentTime synchronously before loadedmetadata on iOS!
    // It permanently breaks the audio element's pipeline for certain files.

    const applyOffset = () => {
        if (offset > 0.5 && window.playerAudio.readyState >= 1) {
            try {
                if (Math.abs(window.playerAudio.currentTime - offset) > 1.5) {
                    window.playerAudio.currentTime = offset;
                }
            } catch (e) { }
        }
    };

    // Listen once for metadata to apply the offset correctly
    window.playerAudio.addEventListener('loadedmetadata', applyOffset, { once: true });

    const tryPlay = () => {
        if (!window.playerAudio.src.includes(url) && window.playerAudio.src !== url) return; // Prevent racing updates

        applyOffset();

        window.playerAudio.play().then(() => {
            logDebug("🔊 Sync OK: Joue maintenant.");
            const viz = document.getElementById('player-viz');
            if (viz) viz.classList.remove('hidden');

            const oldBtn = document.getElementById('btn-unlock-audio');
            if (oldBtn) {
                const msg = document.getElementById('waiting-msg');
                if (msg && msg.innerHTML.includes('btn-unlock-audio')) {
                    msg.innerText = "RÉFLÉCHISSEZ… ET BUZZEZ !";
                }
            }
        }).catch(e => {
            console.warn("Autoplay failed, showing fallback.", e);
            showUnlockButton();
        });
    };

    tryPlay();
    window.playerAudio.addEventListener('canplay', tryPlay, { once: true });
}

function showUnlockButton() {
    const msg = document.getElementById('waiting-msg');
    if (!msg || document.getElementById('btn-unlock-audio')) return;

    const btnHtml = `<button id='btn-unlock-audio' class='main-btn primary' style='width:100%; border-radius:20px; padding:25px; box-shadow: 0 0 40px var(--primary); animation: pulse 1s infinite;'>🔊 RÉ-ACTIVER LE SON DISTANCE</button>`;

    if (msg.innerText.includes("À L'ÉCOUTE") || msg.innerText.includes("CHARGEMENT")) {
        msg.innerHTML = btnHtml;
    } else {
        const wrapper = document.createElement('div');
        wrapper.style.marginTop = "20px";
        wrapper.innerHTML = btnHtml;
        msg.appendChild(wrapper);
    }

    const unlock = document.getElementById('btn-unlock-audio');
    if (unlock) {
        const trigger = () => {
            if (window.keepAliveAudio) window.keepAliveAudio.play().catch(() => { });
            if (window.playerAudio) window.playerAudio.play().then(() => {
                msg.innerText = "À L'ÉCOUTE...";
            });
        };
        unlock.onclick = trigger;
        unlock.ontouchstart = (e) => { e.preventDefault(); trigger(); };
    }
}

function showPlayerChoices(choices) {
    const playerChoices = document.getElementById('player-choices');
    const waitingMsg = document.getElementById('waiting-msg');
    const btnPlayerBuzz = document.getElementById('btn-player-buzz');

    playerChoices.classList.remove('hidden');
    btnPlayerBuzz.classList.add('hidden');
    const bts = playerChoices.querySelectorAll('.choice-btn');

    bts.forEach(b => b.classList.add('hidden'));

    choices.forEach((c, i) => {
        if (bts[i]) {
            bts[i].innerText = c;
            bts[i].classList.remove('hidden');
            const handleChoice = async () => {
                if (!state.roomRef || state.sendingAnswer) return;
                state.sendingAnswer = true;
                try {
                    if (!await claimBuzz()) { waitingMsg.innerText = 'Une autre équipe a la main.'; return; }
                    await state.roomRef.child('answer').transaction(current => current === null ? eventPayload({ choice: c }) : undefined, undefined, false);
                    playerChoices.classList.add('hidden');
                    waitingMsg.innerText = 'RÉPONSE ENVOYÉE...';
                } catch (error) { reportConnectionError(error); }
                finally { state.sendingAnswer = false; }
            };
            bts[i].onclick = handleChoice;
            bts[i].ontouchstart = (e) => {
                e.preventDefault();
                handleChoice();
            };
        }
    });
}

// --- Choix de l'équipe : grands boutons lisibles (la liste déroulante reste la source de vérité) ---
(function () {
    const select = document.getElementById('select-team-join');
    const pick = document.getElementById('team-pick');
    if (!select || !pick) return;
    const render = () => {
        pick.innerHTML = '';
        const options = Array.from(select.options);
        const real = options.filter(o => o.value !== '');
        if (!real.length) {
            const msg = document.createElement('p');
            msg.className = 'team-pick-msg';
            msg.textContent = options[0] ? options[0].textContent : 'Entrez le code du salon';
            pick.appendChild(msg);
            return;
        }
        real.forEach(opt => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'team-pick-btn' + (opt.value === select.value ? ' selected' : '');
            b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', opt.value === select.value ? 'true' : 'false');
            b.textContent = opt.textContent;
            b.addEventListener('click', () => {
                select.value = opt.value;
                select.dispatchEvent(new Event('change'));
                render();
            });
            pick.appendChild(b);
        });
    };
    new MutationObserver(render).observe(select, { childList: true, subtree: true, characterData: true });
    select.addEventListener('change', render);
    render();
})();


// Tableau des scores permanent sur le téléphone des joueurs (toutes les équipes, la sienne en surbrillance)
function renderPlayerScoreboard(scores) {
    const board = document.getElementById('player-scoreboard');
    if (!board) return;
    const list = Array.isArray(scores) ? scores : (scores ? Object.values(scores) : []);
    if (!list.length) { board.classList.add('hidden'); return; }
    board.classList.remove('hidden');
    board.innerHTML = list.map((t, i) => t ? `<div class="psb-team${i === state.myTeamIdx ? ' mine' : ''}"><span class="psb-name">${QuizUtils.escapeHTML(t.name)}</span><span class="psb-score">${QuizUtils.escapeHTML(t.score)}</span></div>` : '').join('');
}
