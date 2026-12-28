// What the interface says. Cards are written in whatever language you like; only their headings are fixed.
export type Lang = "en" | "fr";
export const langOf = (json: unknown): Lang => (json === "fr" ? "fr" : "en");

const en = {
  locale: "en-GB",
  groups: { waiting: "Waiting for your answer", active: "In progress", idea: "Ideas", paused: "Paused", done: "Done" },
  names: { waiting: "Waiting for your answer", active: "In progress", idea: "Idea", paused: "Paused", done: "Done" },
  waiting: (n) => (n ? `${n} waiting for you` : "Nothing waiting"),
  age: (n) => (n <= 0 ? "today" : n === 1 ? "yesterday" : n < 60 ? `${n} days ago` : `${Math.round(n / 30)} months ago`),
  where: "Where I was", asks: "Claude asks", todo: "To do", blocked: "Blocked by", question: "Question", known: "What we know", sessions: "Sessions",
  empty: "Nothing here yet. Press n to note an idea.", back: "Back", hint: "What do you remember? One word is enough",
  noMatch: "Nothing about this here.", noteIt: (q) => `Note the idea “${q}”`,
  why: { outside: "Belongs to another notebook", elsewhere: (m) => `Resume it on ${m}`, deleted: "No transcript" }, until: (d) => `Deleted around ${d}`,
  drift: (branch, { gone, unknown, now, at }) => (gone ? "This folder is gone." : unknown ? `Can't tell which branch this folder is on: ${unknown}` : `This folder is on ${now || "no branch"}, not ${branch}.${at ? ` ${branch} is in ${at}.` : ""}`),
  resume: "Resume", start: "Start", restart: "Start again", reply: "Reply", status: "Status", edit: "Edit", open: "Card", choose: "Choose",
  find: "Search", idea: "Idea", quit: "Quit", close: "Close", note: "Note", prepare: "Prepare", cancel: "Cancel", ideaField: "Idea", replyField: "Reply",
  noted: "Idea noted.", noRex: "Not in Rex: I can't open a tab.", notResumed: (why) => `${why}: session not resumed.`, already: (t) => `Already open: ${t}`,
  opening: "Opening the tab…", opened: (t) => `Opened in a tab: ${t}`, noTab: "Rex didn't open the tab.", typed: "Typed into Claude's tab. Sending it is up to you.",
  notReady: "Claude wasn't ready: nothing was typed.", edited: "Card opened in a tab.", card: (t) => `Card ${t}`, pickUp: (p) => `Read the card ${p} and let's pick this up.`,
  failed: (why) => `That didn't work: ${why}`, notLinked: (t, why) => `Tab opened, but the card “${t}” wasn't updated: ${why}`,
  settings: (why) => `Claude Code's settings can't be read: ${why}`,
};
const fr = {
  locale: "fr-FR",
  groups: { waiting: "Attendent ta réponse", active: "En cours", idea: "Idées", paused: "En pause", done: "Terminés" },
  names: { waiting: "Attend ta réponse", active: "En cours", idea: "Idée", paused: "En pause", done: "Terminé" },
  waiting: (n) => (n > 1 ? `${n} attendent ta réponse` : n ? "1 attend ta réponse" : "Rien n'attend"),
  age: (n) => (n <= 0 ? "aujourd'hui" : n === 1 ? "hier" : n < 60 ? `il y a ${n} j` : `il y a ${Math.round(n / 30)} mois`),
  where: "Où j'en étais", asks: "Claude demande", todo: "À faire", blocked: "Ce qui bloque", question: "Question de départ", known: "Ce qu'on sait", sessions: "Sessions",
  empty: "Rien ici pour l'instant. n pour noter une idée.", back: "Retour", hint: "De quoi te souviens-tu ? Un mot suffit",
  noMatch: "Rien à ce sujet ici.", noteIt: (q) => `Noter l'idée « ${q} »`,
  why: { outside: "Appartient à un autre carnet", elsewhere: (m) => `À rouvrir sur ${m}`, deleted: "Transcription absente" }, until: (d) => `S'efface vers le ${d}`,
  drift: (branch, { gone, unknown, now, at }) => (gone ? "Ce dossier n'existe plus." : unknown ? `Impossible de savoir sur quelle branche est ce dossier : ${unknown}` : `Ce dossier est sur ${now || "aucune branche"}, pas sur ${branch}.${at ? ` ${branch} est dans ${at}.` : ""}`),
  resume: "Reprendre", start: "Démarrer", restart: "Repartir", reply: "Répondre", status: "Statut", edit: "Éditer", open: "Fiche", choose: "Choisir",
  find: "Chercher", idea: "Idée", quit: "Quitter", close: "Fermer", note: "Noter", prepare: "Préparer", cancel: "Annuler", ideaField: "Idée", replyField: "Réponse",
  noted: "Idée notée.", noRex: "Hors de Rex, je ne peux pas ouvrir d'onglet.", notResumed: (why) => `${why} : session non rouverte.`, already: (t) => `Déjà ouvert : ${t}`,
  opening: "Ouverture de l'onglet…", opened: (t) => `Ouvert dans un onglet : ${t}`, noTab: "Rex n'a pas ouvert l'onglet.", typed: "Texte écrit dans l'onglet de Claude, à toi de l'envoyer.",
  notReady: "Claude n'était pas prêt : rien n'a été écrit.", edited: "Fiche ouverte dans un onglet.", card: (t) => `Fiche ${t}`, pickUp: (p) => `Lis la fiche ${p} et reprenons ce sujet.`,
  failed: (why) => `Ça n'a pas marché : ${why}`, notLinked: (t, why) => `Onglet ouvert, mais la fiche « ${t} » n'a pas été mise à jour : ${why}`,
  settings: (why) => `Les réglages de Claude Code sont illisibles : ${why}`,
};
export const strings = (lang: Lang) => (lang === "fr" ? fr : en);
export const whyText = (S, r, s) => (r.why === "elsewhere" ? S.why.elsewhere(s.machine) : S.why[r.why] ?? "");
