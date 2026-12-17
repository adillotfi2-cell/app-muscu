# Muscu

App web personnelle de suivi de musculation, pensée pour iPhone (installée sur l'écran d'accueil depuis Safari). Pas de serveur : toutes les données restent dans le téléphone.

## Fonctions

- Jusqu'à 7 programmes modifiables (le programme v2 S1 → S5 + S4 bis est préchargé), avec la rotation dans l'ordre et sans jour fixe.
- Pour chaque série : charge, répétitions, RPE, temps de repos, note, et validation au fur et à mesure.
- Date, heure de début et de fin et créneau (matin, midi, après-midi, soir) enregistrés pour chaque séance.
- Check-in avant chaque séance : énergie, sommeil, stress, courbatures, motivation (1 à 5).
- Conseil à chaque série, d'après la dernière séance du même exercice (double progression, pas de charge réglable, 0,25 kg par défaut). Ce n'est qu'une suggestion.
- Minuteur de repos sans son ni vibration : alerte plein écran et notification (si autorisée).
- Carte du corps (face et dos) qui rougit selon les séries de la semaine, jauges par muscle avec cible et maximum, et alerte en cas d'excès.
- Bibliothèque d'environ 230 exercices, plus des exercices personnalisés (nom, muscles, matériel).
- Récap texte (30 jours, mois…) à copier pour l'analyse.
- Sauvegarde et restauration en fichier JSON.

## Installation sur iPhone

1. Ouvrir l'adresse de l'app dans **Safari**.
2. Bouton **Partager** → **Sur l'écran d'accueil**.
3. Ouvrir l'app depuis l'icône, puis Plus → Réglages → Notifications → **Activer**.

## Développement

Aucun outil de build : HTML, CSS et JavaScript (modules ES).

```bash
python3 -m http.server 8000
```

Changer `CACHE` dans `sw.js` et `APP_VERSION` dans `index.html` à chaque version, pour que le téléphone récupère la mise à jour.
