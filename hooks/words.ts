const en = {
  onCard: (t: string) => `Thread: ${t}`,
  late: (t: string) => `the card “${t}” could not be updated; the next reply will try again`,
  failed: (why: string) => `Loose threads: ${why}`,
  ask: 'Which thread is this session part of?',
  header: 'Thread',
  fresh: (t: string) => `New: ${t}`,
  join: (t: string) => `Add to: ${t}`,
  notNow: 'Not now',
  kept: (t: string, path: string) => `This session is on the card “${t}”, updated after each reply. ${path}`,
  notKept: 'This session is on no card.',
  mismatched: "This session runs in one notebook's folder with the other's Claude: it stays off both.",
  nothing: 'Nothing to keep yet. Give a title: /thread <title>',
}

const fr: typeof en = {
  onCard: (t) => `Fiche : ${t}`,
  late: (t) => `la fiche « ${t} » n'a pas pu être mise à jour ; nouvel essai à la prochaine réponse`,
  failed: (why) => `Loose threads : ${why}`,
  ask: 'À quel sujet appartient cette session ?',
  header: 'Sujet',
  fresh: (t) => `Nouveau : ${t}`,
  join: (t) => `Ajouter à : ${t}`,
  notNow: 'Pas maintenant',
  kept: (t, path) => `Cette session est sur la fiche « ${t} », mise à jour après chaque réponse. ${path}`,
  notKept: "Cette session n'est sur aucune fiche.",
  mismatched: "Cette session tourne dans le dossier d'un carnet avec le Claude de l'autre : elle ne va dans aucun des deux.",
  nothing: "Rien à garder pour l'instant. Donne un titre : /thread <titre>",
}

export const words = (lang: string) => (lang === 'fr' ? fr : en)
