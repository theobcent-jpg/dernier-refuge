# Dernier Refuge

Prototype de jeu de survie en vue de dessus, jouable dans Safari sur iPhone.
Campagne française post-apocalyptique : récolte, craft, base à défendre contre des hordes,
raids de repaires de pillards indiqués par un colporteur ou négociés par radio.

## Jouer
Ouvre le lien GitHub Pages du dépôt dans Safari, puis Partager → « Sur l'écran d'accueil ».
L'installation protège la sauvegarde (Safari efface les données des sites non visités depuis 7 jours).
Une sauvegarde peut aussi être exportée depuis ⚙️ Menu.

## Équilibrage
Toutes les valeurs (dégâts, usure, butin, recettes, temps, coûts de trajet) sont dans
[`src/config.js`](src/config.js), commentées en français.

## Tester plus vite
Dans ⚙️ Menu, touche 5 fois la ligne de version en bas : le temps passe 60 fois plus vite
(hordes, chantiers, colporteur, radio). Même geste pour revenir à la normale.

## Technique
- Jeu web statique, aucune étape de build : `index.html` + modules ES dans `src/`.
- Rendu avec [Phaser 3](https://phaser.io) (licence MIT, copie locale dans `vendor/`).
- Tous les visuels sont dessinés par le code (`src/textures.js`).
- Tester sur ordinateur : `python3 -m http.server` puis http://localhost:8000
  (ZQSD/WASD ou flèches pour bouger, Espace pour agir).
