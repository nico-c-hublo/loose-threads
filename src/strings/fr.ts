// The French table.
import type { Strings } from "./en.ts";

export const fr: Strings = {
  panel: {
    locale: "fr-FR",
    standing: {
      waiting: "Attend ta réponse",
      active: "En cours",
      idea: "Idée",
      paused: "En pause",
      done: "Terminé",
    },
    standings: {
      waiting: "Attendent ta réponse",
      active: "En cours",
      idea: "Idées",
      paused: "En pause",
      done: "Terminés",
    },
    waiting: (count) =>
      count > 1 ? `${count} attendent ta réponse` : count ? "1 attend ta réponse" : "Rien n'attend",
    age: (days) =>
      days <= 0
        ? "aujourd'hui"
        : days === 1
          ? "hier"
          : days < 60
            ? `il y a ${days} j`
            : `il y a ${Math.round(days / 30)} mois`,
    where: "Où j'en étais",
    asks: "Claude demande",
    todo: "À faire",
    blocked: "Ce qui bloque",
    question: "Question de départ",
    known: "Ce qu'on sait",
    sessions: "Sessions",
    empty: "Rien ici pour l'instant. n pour noter une idée.",
    back: "Retour",
    hint: "De quoi te souviens-tu ? Un mot suffit",
    noMatch: "Rien à ce sujet ici.",
    noteIt: (query) => `Noter l'idée « ${query} »`,
    why: {
      outside: () => "Appartient à un autre carnet",
      elsewhere: (machine) => `À rouvrir sur ${machine}`,
      deleted: () => "Transcription absente",
    },
    until: (day) => `S'efface vers le ${day}`,
    drift: {
      gone: "Ce dossier n'existe plus.",
      unknown: (why) => `Impossible de savoir sur quelle branche est ce dossier : ${why}`,
      now: (now, branch) => `Ce dossier est sur ${now || "aucune branche"}, pas sur ${branch}.`,
      at: (branch, folder) => `${branch} est dans ${folder}.`,
    },
    resume: "Reprendre",
    start: "Démarrer",
    restart: "Repartir",
    reply: "Répondre",
    status: "Statut",
    edit: "Éditer",
    open: "Fiche",
    choose: "Choisir",
    find: "Chercher",
    idea: "Idée",
    quit: "Quitter",
    close: "Fermer",
    note: "Noter",
    prepare: "Préparer",
    cancel: "Annuler",
    ideaField: "Idée",
    replyField: "Réponse",
    noted: "Idée notée.",
    noRex: "Hors de Rex, je ne peux pas ouvrir d'onglet.",
    notResumed: (why) => `${why} : session non rouverte.`,
    already: (title) => `Déjà ouvert : ${title}`,
    opening: "Ouverture de l'onglet…",
    opened: (title) => `Ouvert dans un onglet : ${title}`,
    noTab: "Rex n'a pas ouvert l'onglet.",
    typed: "Texte écrit dans l'onglet de Claude, à toi de l'envoyer.",
    notReady: "Claude n'était pas prêt : rien n'a été écrit.",
    edited: "Fiche ouverte dans un onglet.",
    card: (title) => `Fiche ${title}`,
    pickUp: (path) => `Lis la fiche ${path} et reprenons ce sujet.`,
    failed: (why) => `Ça n'a pas marché : ${why}`,
    notLinked: (title, why) =>
      `Onglet ouvert, mais la fiche « ${title} » n'a pas été mise à jour : ${why}`,
    settings: (why) => `Les réglages de Claude Code sont illisibles : ${why}`,
  },
  mod: {
    onCard: (title) => `Fiche : ${title}`,
    late: (title) =>
      `la fiche « ${title} » n'a pas pu être mise à jour ; nouvel essai à la prochaine réponse`,
    failed: (why) => `Loose threads : ${why}`,
    which: "À quel sujet appartient cette session ?",
    header: "Sujet",
    fresh: (title) => `Nouveau : ${title}`,
    join: (title) => `Ajouter à : ${title}`,
    notNow: "Pas maintenant",
    kept: (title, path) =>
      `Cette session est sur la fiche « ${title} », mise à jour après chaque réponse. ${path}`,
    notKept: "Cette session n'est sur aucune fiche.",
    mismatched:
      "Cette session tourne dans le dossier d'un carnet avec le Claude de l'autre : elle ne va dans aucun des deux.",
    nothing: "Rien à garder pour l'instant. Donne un titre : /thread <titre>",
  },
};
