// Mensurations mensuelles : protocole de mesure + estimation du taux de masse grasse.
//
// Sources :
// - Hodgdon J.A., Beckett M.B. (1984). Prediction of percent body fat for U.S. Navy men from body circumferences
//   and height. Naval Health Research Center, rapport 84-11. Formule « US Navy » (cou, tour de ventre au nombril, taille).
// - Department of Defense Instruction 1308.03 (mise à jour 2023) : estimation à un seul tour, le ventre au nombril, plus le poids.
// - ISAK (International Society for the Advancement of Kinanthropometry) : repères anatomiques des tours de bras, cuisse, mollet.
// - NICE (Royaume-Uni, 2022) : garder un tour de taille inférieur à la moitié de sa taille (rapport taille / hauteur < 0,5).
// - American Council on Exercise : fourchettes de masse grasse chez l'homme.

export const GENERAL_RULES = [
  'Une fois par mois, le matin, à jeun, après être allé aux toilettes, avant l\'entraînement (la congestion fausse les tours).',
  'Mètre ruban souple et non élastique (couturière), toujours le même.',
  'Sur la peau, sans vêtement. Le ruban est bien à plat et horizontal, au contact de la peau sans l\'enfoncer.',
  'Debout, droit, pieds joints, muscles relâchés, regard à l\'horizontale. Toujours le côté droit pour les bras et les jambes.',
  'Mesure deux fois et note la moyenne. Si les deux mesures diffèrent de plus de 0,5 cm, fais-en une troisième.',
  'L\'idéal : se faire aider, ou se placer devant un miroir pour vérifier que le ruban est horizontal.',
];

// [clé, nom, utile pour la masse grasse, protocole]
export const MEASURES = [
  ['neck', 'Cou', true, 'Juste sous la pomme d\'Adam. Ruban perpendiculaire au cou, donc légèrement incliné vers le bas à l\'avant. Tête droite, regard à l\'horizontale, épaules relâchées (ne les hausse pas). Ne serre pas : le ruban ne doit pas marquer la peau. Arrondis au demi-centimètre supérieur.'],
  ['waist', 'Tour de ventre (au nombril)', true, 'Ruban horizontal exactement au niveau du nombril. Debout, pieds joints, bras le long du corps. Respire normalement et mesure à la fin d\'une expiration normale, sans rentrer ni gonfler le ventre. Arrondis au demi-centimètre inférieur.'],
  ['hips', 'Hanches / fessiers', false, 'Pieds joints. Ruban horizontal au niveau du plus grand relief des fessiers (vérifie de profil dans un miroir).'],
  ['chest', 'Poitrine', false, 'Ruban horizontal à la hauteur des mamelons, passant sous les aisselles. Bras le long du corps, mesure à la fin d\'une expiration normale, sans gonfler la poitrine.'],
  ['shoulders', 'Épaules', false, 'Tour complet au plus large des épaules (sur le relief des deltoïdes), bras relâchés le long du corps, ruban horizontal.'],
  ['arm', 'Bras relâché (droit)', false, 'Bras pendant le long du corps, relâché. Repère le milieu entre la pointe de l\'épaule (acromion) et la pointe du coude : le ruban passe là, perpendiculaire au bras.'],
  ['armFlex', 'Bras contracté (droit)', false, 'Bras levé à l\'horizontale devant toi, coude plié à 90°, poing serré, biceps contracté au maximum. Ruban autour du point le plus épais du biceps.'],
  ['forearm', 'Avant-bras (droit)', false, 'Bras tendu le long du corps, main ouverte et relâchée. Ruban à l\'endroit le plus épais de l\'avant-bras, juste sous le coude.'],
  ['thigh', 'Cuisse (droite)', false, 'Debout, poids réparti sur les deux jambes, cuisse relâchée. Ruban horizontal à mi-distance entre le pli de l\'aine et le haut de la rotule.'],
  ['calf', 'Mollet (droit)', false, 'Debout, poids réparti sur les deux pieds, pieds légèrement écartés. Ruban horizontal au plus épais du mollet (fais-le glisser de haut en bas pour trouver le maximum).'],
];
export const MEASURE_NAMES = Object.fromEntries(MEASURES.map(([k, n]) => [k, n]));

// Méthode US Navy (homme), en centimètres
export function navyBF(neck, waist, height) {
  if (!(neck > 0 && waist > neck && height > 0)) return null;
  const bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(height)) - 450;
  return Math.round(bf * 10) / 10;
}
// Méthode DoD 2023 à un seul tour (homme) : poids en livres, ventre en pouces
export function dodBF(weightKg, waist) {
  if (!(weightKg > 0 && waist > 0)) return null;
  const bf = -26.97 - 0.12 * (weightKg * 2.20462) + 1.99 * (waist / 2.54);
  return Math.round(bf * 10) / 10;
}

export function bfCategory(bf) {
  if (bf == null) return null;
  if (bf < 6) return ['Essentiel', 'Niveau compétition, impossible à tenir longtemps.', 'warn'];
  if (bf < 14) return ['Athlète', 'Abdos visibles, très sec.', 'ok'];
  if (bf < 18) return ['Forme', 'Silhouette sportive, abdos devinés.', 'ok'];
  if (bf < 25) return ['Moyenne', 'Dans la moyenne des hommes.', 'under'];
  return ['Élevé', 'Au-dessus de la zone recommandée.', 'over'];
}
export function whtrCategory(r) {
  if (r == null) return null;
  if (r < 0.4) return ['Très mince', 'warn'];
  if (r < 0.5) return ['Sain', 'ok'];
  if (r < 0.6) return ['Risque accru', 'under'];
  return ['Risque élevé', 'over'];
}

// Calculs d'une fiche de mensurations (poids pris dans la fiche, sinon pesée la plus proche)
export function analyse(m, height, weightNear) {
  const w = +m.weight || weightNear || null;
  const navy = height ? navyBF(+m.neck, +m.waist, height) : null;
  const dod = dodBF(w, +m.waist);
  const bf = navy ?? dod;
  const fat = bf != null && w ? Math.round(w * bf / 10) / 10 : null;
  const lean = fat != null ? Math.round((w - fat) * 10) / 10 : null;
  const whtr = height && +m.waist ? Math.round(+m.waist / height * 100) / 100 : null;
  return { weight: w, navy, dod, bf, fat, lean, whtr };
}

// Rappel mensuel : dû s'il n'y a pas de fiche complète ce mois-ci
export const isFull = m => m && +m.neck > 0 && +m.waist > 0;
export function monthlyDue(S) {
  const now = new Date();
  return !(S.measures || []).some(m => isFull(m) && new Date(m.date).getMonth() === now.getMonth() && new Date(m.date).getFullYear() === now.getFullYear());
}
