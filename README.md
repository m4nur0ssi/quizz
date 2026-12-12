# Quiz Game — culture générale

Jeu de culture générale construit sur le moteur et le graphisme de l'application karaoké (Musical Quiz) :
même design néon, mêmes modes de jeu, même micro, mêmes salons Firebase et QR codes.

## Modes de jeu

- **Jouer seul** : 🎤 Voix (on buzze puis on répond au micro) ou 🕹️ Arcade (4 propositions, -1 pt et -5 s par erreur).
- **À plusieurs sur cet écran** : 2 à 4 équipes buzzent à l'écran. 👋 J'arbitre (l'hôte valide) ou 🕹️ Arcade.
- **À plusieurs avec des téléphones** : l'écran affiche la question, chaque équipe buzze sur son téléphone
  (code du salon à 6 caractères ou QR code). 🎤 Voix, 👋 J'arbitre ou 🕹️ Arcade.
- **Rejoindre une partie** : le téléphone devient un buzzer ; la question s'y affiche aussi, et l'option
  « Lire les questions sur ce téléphone » la lit à voix haute.

Règles reprises du karaoké : 30 s par question, 4 propositions à 10 s de la fin (5 s en mode arbitre),
séries (3 bonnes réponses d'affilée = 3 pts, 7 = 5 pts), joker « Quitte ou double », podium final.

## Questions

`questions-data.js` : 16 thèmes + Aléatoire, 330 questions.
- Culture générale : Histoire, Géographie, Sciences, Sport, Cinéma & Séries, Musique, Arts & Littérature,
  Gastronomie, Animaux, Jeux vidéo & Pop culture.
- Scolaire : Collège et Lycée (maths, français, histoire-géo, physique-chimie, SVT, anglais, philosophie…).
- Actualité : Politique 2026 (présidentielle 2027, institutions, municipales 2026…) et Sport 2026
  (JO d'hiver Milan-Cortina, Coupe du monde 2026…). Faits connus jusqu'à mi-2026 : à relire et à mettre à jour.
- Logique (suites, énigmes, pièges) et Pour s'amuser (devinettes, combles, blagues).
Format d'une ligne : `[question, bonne réponse, [3 mauvaises propositions], [variantes acceptées à l'oral]]`.
La reconnaissance vocale est tolérante (phonétique, « euh », articles) sauf pour les nombres, qui doivent être exacts.

La case « Lire les questions à voix haute » utilise la synthèse vocale du navigateur.

## Lancer / tester / construire

```sh
npm start            # http://127.0.0.1:3000
HOST=0.0.0.0 npm start   # accessible aux téléphones du réseau local
npm test
npm run build        # site public dans dist/ (utilisé par Vercel)
```

Le multijoueur utilise le même projet Firebase que le karaoké (`quiz-config.js`, règles dans
`database.rules.json` — inchangées). Le micro des téléphones exige HTTPS (site publié sur Vercel, par exemple).
