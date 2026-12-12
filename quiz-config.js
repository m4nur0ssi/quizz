/**
 * CONFIGURATION FIREBASE - STITCH 2026
 * 
 * Instructions pour le propriétaire :
 * 1. Allez sur https://console.firebase.google.com/
 * 2. Créez un projet nommé "Karaoke-2026"
 * 3. Ajoutez une application Web
 * 4. Activez "Realtime Database" dans le menu de gauche
 * 5. Activez Authentication > Connexion anonyme.
 * 6. Publiez database.rules.json dans Realtime Database > Règles.
 * Les anciens salons doivent être recréés. Voir README.md.
 */

var firebaseConfig = window.QUIZ_FB_CONFIG = {
    apiKey: "AIzaSyBVM3z6mRZXYp7LtEXy-maLVGhtLjuW4ts",
    authDomain: "quizzgame2026.firebaseapp.com",
    databaseURL: "https://quizzgame2026-default-rtdb.firebaseio.com",
    projectId: "quizzgame2026",
    storageBucket: "quizzgame2026.firebasestorage.app",
    messagingSenderId: "747687791729",
    appId: "1:747687791729:web:0a829fdb6ffaeee7931fd0"
};

// Initialisation globale ; l'erreur éventuelle est gardée pour le diagnostic.
try {
    if (typeof firebase !== 'undefined' && !firebase.apps.length) firebase.initializeApp(firebaseConfig);
} catch (error) {
    window.__fbInitError = (error && (error.code || error.message)) || String(error);
    console.error('Initialisation Firebase impossible', error);
}
