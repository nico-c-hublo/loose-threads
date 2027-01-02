// The French table.
import { uncapped } from "../plain.ts";
import type { Strings } from "./en.ts";

const withIts = (tasks: number): string =>
  tasks === 0 ? "" : `, avec ${tasks === 1 ? "sa tâche" : `ses ${tasks} tâches`}`;
const several = (count: number, one: string): string => `${count} ${one}${count > 1 ? "s" : ""}`;
const goingOn = (left: number): string =>
  left ? `, ${left > 1 ? `${left} fils continuent` : "1 fil continue"} dessous` : "";

const leftOver = (steps: number, tasks: number): string =>
  [steps && several(steps, "étape"), tasks && several(tasks, "tâche")].filter(Boolean).join(" et ");

const folderOn = (branch: string): string =>
  branch
    ? `Le dossier de ce fil est sur ${branch}`
    : "Le dossier de ce fil n'est sur aucune branche";

export const fr: Strings = {
  panel: {
    locale: "fr-FR",
    standing: {
      waiting: "Attend ta réponse",
      active: "En cours",
      idea: "Idée",
      paused: "En pause",
      done: "Terminé",
      aside: "Écarté",
    },
    standings: {
      waiting: "Attendent ta réponse",
      active: "En cours",
      idea: "Idées",
      paused: "En pause",
      done: "Terminés",
      aside: "Écartés",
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
    steps: "Étapes",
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
      gone: "Le dossier de ce fil n'existe plus : ses sessions s'ouvriront dans un autre.",
      unknown: (why) => `Impossible de savoir sur quelle branche est le dossier de ce fil : ${why}`,
      now: (now, branch) =>
        `${folderOn(now)}, mais son travail est sur ${branch}. Change de branche avant de continuer, si ${branch} existe encore.`,
      at: (now, branch, folder) =>
        `${folderOn(now)}, mais son travail est sur ${branch}, dans ${folder}. Demande à Claude de travailler là-bas.`,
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
    left: leftOver,
    notDone: (left, now) => `Pas terminé, il reste ${left}. ${now}`,
    noRex: "Hors de Rex, je ne peux pas ouvrir d'onglet.",
    notResumed: (why) => `${why} : session non rouverte.`,
    already: (title) => `Déjà ouvert : ${title}`,
    behind: (why) => `Rex n'est pas passé devant : ${why}`,
    notShown: (why) => `Rex n'a pas affiché l'onglet : ${why}`,
    notInRex: "Cette session est ouverte, mais pas dans Rex.",
    opening: "Ouverture de l'onglet…",
    opened: (title) => `Ouvert dans un onglet : ${title}`,
    openedElsewhere: (title, folder) =>
      `Ouvert dans ${folder}, son dossier n'existe plus : ${title}`,
    noTab: "Rex n'a pas ouvert l'onglet, sans dire pourquoi. Va voir dans Rex, puis réessaie.",
    rexNotFound:
      "Rex est introuvable depuis l'endroit où le serveur du carnet a été lancé. Si c'est un terminal, arrête-le là-bas avec Ctrl-C, puis lance loose-threads web dans un onglet de Rex. S'il se lance tout seul, lance loose-threads web --install dans un onglet de Rex. Pas encore Rex ? Il est sur superlogical.com/rex.",
    typed: "Texte écrit dans l'onglet de Claude, à toi de l'envoyer.",
    notReady: "Claude n'était pas prêt : rien n'a été écrit.",
    sent: (machine) => `Envoyé à Claude, sur ${machine}.`,
    notStarted: (machine) =>
      `Rien n'a démarré. Le journal du serveur, sur ${machine}, dit pourquoi.`,
    notOnCard: (machine) =>
      `Envoyé à Claude, mais la fiche n'a pas été mise à jour. Le journal du serveur, sur ${machine}, dit pourquoi.`,
    notAtRest:
      "Claude travaille dans cette session, ou y attend une réponse. Réessaie quand il aura fini.",
    promptTaken:
      "Un texte est déjà écrit dans cette session. Envoie-le ou efface-le dans Rex, puis réessaie.",
    notInApp: (machine) =>
      `La session est ouverte, mais l'app de Claude ne l'a pas reçue. Son onglet dans Rex, sur ${machine}, dit pourquoi.`,
    noFolder: (folder, machine) => `Le dossier de ce fil, « ${folder} », n'est pas sur ${machine}.`,
    edited: "Fiche ouverte dans un onglet.",
    card: (title) => `Fiche ${title}`,
    pickUp: (path) => `Lis la fiche ${path} et reprenons ce sujet.`,
    goOn: (path, step) => `Lis la fiche ${path} et passons à l'étape « ${step} ».`,
    stepOf: (path, step) => `C'est l'étape « ${step} » de la fiche ${path}.`,
    tasksOf: (tasks) => `Ses tâches à faire : ${tasks.join(" ; ")}.`,
    failed: (why) => `Ça n'a pas marché : ${why}`,
    notLinked: (title, why) =>
      `Onglet ouvert, mais la fiche « ${title} » n'a pas été mise à jour : ${why}`,
    settings: (why) => `Les réglages de Claude Code sont illisibles : ${why}`,
    notSynced: (since, why) => `Pas synchronisé avec tes autres machines depuis : ${since}. ${why}`,
    notRelayed: (since, why) =>
      `Les sessions ouvertes sur tes autres machines ne sont plus connues depuis : ${since}. ${why}`,
    withoutRepository: (home) =>
      `${home} n'est pas un dépôt git : il n'y a rien avec quoi le synchroniser. Le README de Loose threads dit comment en faire un.`,
  },
  cli: {
    usage: (home) => `loose-threads                                  ouvrir le panneau
loose-threads web                              ouvrir le carnet dans le navigateur
loose-threads web --install | --uninstall      lancer son serveur tout seul à l'ouverture de session, ou ne plus le faire
loose-threads tree [PROJET] [--json]           tous les fils, chacun sous son parent
loose-threads search MOTS [--json]             les fiches qui contiennent ces mots
loose-threads show FICHE [--json]              une fiche, et ce qui l'entoure
loose-threads idea TITRE                       noter une idée
loose-threads session FICHE ID                 mettre une session passée sur une fiche
loose-threads move FICHE --under FICHE         ranger une fiche sous une autre
loose-threads move FICHE --project PROJET      ou à la racine d'un projet ; none pour aucun
loose-threads needs FICHE FICHE...             tout ce qu'elle attend ; none pour rien
loose-threads priority FICHE 1|2|3|none        la mettre en avant, ou l'en retirer
loose-threads type FICHE build|bug|epic|none   quelque chose à réaliser, à réparer, un epic, ou à trouver
loose-threads sync                             échanger les fiches avec tes autres machines maintenant

FICHE et PROJET : le nom du fichier, ou un morceau de ce nom ou du titre, s'il n'y en a qu'un.
Carnet : ${home}. Il dépend du dossier où tu es.`,
    notebook: (home) => `Carnet : ${home}`,
    places: "[1] Priorité",
    noProject: "Hors projet",
    under: "Dessous",
    needs: "Attend",
    neededBy: "Attendue par",
    doneIn: "Fait dans",
    doneHere: "Fait ici",
    unknown: (name) => `rien ici ne s'appelle « ${name} »`,
    unknownProject: (name, folder) =>
      `aucun projet ne s'appelle « ${name} ». Un fichier dans ${folder} en crée un`,
    several: (name, ids) =>
      `« ${name} » peut être ${ids.length} fiches ou projets : ${ids.slice(0, 8).join(", ")}${ids.length > 8 ? "…" : ""}`,
    noted: (title, path) => `Idée notée : « ${title} ». ${path}`,
    joined: (session, date, title) =>
      `La session « ${session} », du ${date}, est maintenant sur « ${title} ».`,
    noSession: (id) =>
      `aucune session de ce carnet n'a l'identifiant « ${id} ». Donne-le en entier, ou au moins ses 8 premiers caractères`,
    onCard: (session, title) =>
      `la session « ${session} » est déjà sur « ${title} ». Une session n'est que sur une fiche`,
    moved: (title, place) => `« ${title} » est maintenant dans : ${place}`,
    waitsFor: (title, needs) =>
      needs.length
        ? `« ${title} » attend : ${needs.map((need) => `« ${need} »`).join(", ")}`
        : `« ${title} » n'attend rien.`,
    placed: (title, place, before) =>
      place === null
        ? `« ${title} » n'est plus une priorité.`
        : `« ${title} » est la priorité ${place}${before ? `, à la place de « ${before} »` : ""}.`,
    synced: "Le carnet est synchronisé.",
    typed: (title, type) =>
      `« ${title} » est ${{ build: "un chantier", bug: "un bug", epic: "un epic", none: "une exploration" }[type ?? "none"]}.`,
  },
  web: {
    started: (address) => `Le carnet est à l'adresse ${address}. Ctrl-C l'arrête.`,
    already: (address) => `Le carnet est déjà ouvert, à l'adresse ${address}.`,
    notBuilt: (folder) =>
      `l'interface web n'est pas compilée. Dans ${folder} : pnpm install, puis pnpm build`,
    oldBuild: (folder) =>
      `L'interface web est plus ancienne que son code. Pour la mettre à jour, dans ${folder} : pnpm install, puis pnpm build`,
    portTaken: (port) =>
      `le port ${port} est pris. Si c'est par un loose-threads web dans un terminal, arrête-le là-bas avec Ctrl-C et recommence`,
    needsClaudeDir: (claudeDir, config) =>
      `ce carnet n'utilise le Claude Code de ${claudeDir} que dans ce terminal. Le serveur en a besoin dans ${config} : "claudeConfigDir": "${claudeDir}"`,
    installed: (address, log) =>
      `Le carnet est à l'adresse ${address}. Son serveur se lance maintenant tout seul à chaque ouverture de session. Ce qui ne va pas est écrit dans ${log}.`,
    uninstalled: "Le serveur des carnets est arrêté, et ne se lance plus tout seul.",
    notStarted: (log) =>
      `le serveur a été lancé, mais il ne répond pas. La fin de ${log} dit peut-être pourquoi`,
    silent: (log) =>
      `le serveur qui se lance tout seul ne répond pas. La fin de ${log} dit peut-être pourquoi. Pour le réinstaller, avec le PATH et l'EDITOR de ce terminal : loose-threads web --install`,
    endsWithSession:
      "Sur cette machine, il s'arrête quand tu fermes ta session. Pour qu'il continue : loginctl enable-linger",
    noBrowser: (why) => `Le navigateur ne s'est pas ouvert : ${why}`,
    sessions: (count) => (count > 1 ? `${count} sessions` : `${count} session`),
    marks: "Un trait par jour. Plus il est haut, plus il y a eu de sessions.",
    onDay: (day, sessions) => `${day} : ${sessions}`,
    sessionsSince: (count, from, last) =>
      last === null
        ? `Aucune session depuis le ${from}`
        : `${several(count, "session")} depuis le ${from}, la dernière le ${last}`,
    views: "Vues",
    list: "Liste",
    above: "Au-dessus de ce fil",
    threadsOf: (project) => `Fils : ${project}`,
    emptyProject: "Aucun fil ici pour l'instant.",
    empty: "Rien ici pour l'instant",
    aboutThreads:
      "Un fil, c'est une chose que tu explores ou que tu fabriques avec Claude Code, en une ou plusieurs sessions. Sa fiche dit où tu en étais, ce que Claude demande et ce qui reste à faire, pour la reprendre des semaines plus tard.",
    howToFill: {
      off: "Ou tape `/thread` dans une session de Claude Code : elle aura sa fiche ici.",
      ask: "Tes nouvelles sessions t'attendront dans « À relire ».",
      auto: "Tes nouvelles sessions arriveront ici toutes seules.",
    },
    needsMod: "Il faut pour ça que le mod soit installé, comme le dit le README.",
    fold: "Plier",
    unfold: "Déplier",
    howToDrag:
      "Appuie sur Entrée, choisis où avec les flèches ou Tab, puis appuie encore sur Entrée.",
    below: (count) => (count > 1 ? `${count} fils dessous` : `${count} fil dessous`),
    kinds: {
      busy: "Claude travaille",
      epic: "Epic",
      dormant: "Endormi",
      complete: "Étapes finies",
      claimed: "À confirmer",
      sketched: "Fiche à voir",
    },
    type: "Type",
    types: { exploration: "Exploration", build: "Chantier", bug: "Bug", epic: "Epic" },
    unstarted: "Pas commencé",
    toYou: (count) => `${count} à toi`,
    closed: (done, aside) =>
      [
        done > 0 && (done > 1 ? `${done} fils terminés` : "1 fil terminé"),
        aside > 0 &&
          `${aside}${done ? "" : aside > 1 ? " fils" : " fil"} ${aside > 1 ? "écartés" : "écarté"}`,
      ]
        .filter(Boolean)
        .join(", "),
    hideClosed: "Les masquer",
    today: "auj.",
    search: "Rechercher",
    settings: "Paramètres",
    thisNotebook: "Ce carnet",
    thisBrowser: "Ce navigateur",
    whose: (home, claudeDir) =>
      `Ses fiches sont dans ${home}. Ses sessions sont celles de Claude Code dans ${claudeDir}.`,
    welcome: "Bienvenue dans ton carnet",
    aboutNotebook:
      "Il garde une fiche pour chaque chose que tu explores avec Claude Code, pour que tu puisses la reprendre des semaines plus tard.",
    notSetUp:
      "Choisis ses paramètres pour commencer. Tu pourras les changer plus tard, avec le bouton en haut à droite.",
    start: "Commencer",
    name: "Nom de ce carnet",
    aboutName:
      "Il est en haut de la page, dans l'onglet du navigateur et dans l'adresse de la page, pour distinguer ce carnet des autres. Vide : aucun.",
    needsLetter: "Ce nom a besoin d'une lettre ou d'un chiffre.",
    language: "Langue",
    machine: "Nom de cette machine",
    aboutMachine:
      "Il est écrit sur les sessions lancées ici. Celles qui sont déjà sur une fiche gardent le leur.",
    needsName: "Cette machine a besoin d'un nom.",
    save: "Enregistrer",
    claudeCommand: "Commande qui lance Claude Code",
    aboutClaudeCommand:
      "Le nom d'un programme, ou d'une fonction ou d'un alias de ton shell, sans arguments. Vide : claude.",
    noArguments:
      "Un nom seul, sans arguments : crée un alias, ou écris la commande dans config.json.",
    filing: "Classement des nouvelles sessions",
    whoFiles: { off: "Éteint", ask: "Claude propose", auto: "Automatique" },
    aboutFiling: {
      off: "Tu mets toi-même une session sur une fiche, avec /thread. Aucun modèle n'est appelé pour ça.",
      ask: (model) =>
        `${model} dit où va chaque session, et elle t'attend dans « À relire ». Compte un ou deux appels à ${model} par nouvelle session.`,
      auto: (model) =>
        `${model} met chaque session sur une fiche. S'il hésite, elle t'attend dans « À relire ». Compte un ou deux appels à ${model} par nouvelle session.`,
    },
    filingModel: "Modèle qui les classe",
    aboutModels: {
      opus: "À l'essai, il ne s'est jamais trompé en étant sûr de lui.",
      sonnet:
        "À l'essai, il a eu raison aussi souvent qu'Opus, pour moitié moins cher. Une fois, il s'est trompé en étant sûr de lui.",
      haiku:
        "Il ne coûte presque rien. À l'essai, il s'est trompé une fois sur neuf, parfois en étant sûr de lui.",
    },
    ticking: "Tâches qui semblent faites",
    whoTicks: { ask: "Tu confirmes", auto: "Cochées s'il est sûr" },
    aboutTicking: {
      ask: "Après chaque réponse, Opus dit ce qui semble fait, et ça t'attend sur la fiche.",
      auto: "Après chaque réponse, Opus coche les tâches dont il est sûr. Chacune reste sur la fiche avec la phrase qui le montre, et tu les revois quand tu termines le fil. Les autres tâches et toutes les étapes t'attendent.",
    },
    tally: (right, wrong, inARow) =>
      right + wrong === 0
        ? "Tu n'as encore rien confirmé dont il était sûr."
        : wrong === 0
          ? `Quand il était sûr, il a eu raison ${right} fois sur ${right}.`
          : `Quand il était sûr, il a eu raison ${right} fois sur ${right + wrong}, dont ${inARow} depuis sa dernière erreur.`,
    adviceOnTicking: {
      ask: (isEnough) =>
        isEnough
          ? "C'est assez pour le laisser cocher, si tu veux."
          : "Attends une centaine de cas sans erreur avant de le laisser cocher.",
      auto: () => "S'il se trompe, reviens à « Tu confirmes ».",
    },
    sync: "Synchroniser avec tes autres machines",
    syncs: { off: "Non", on: "Oui" },
    aboutSync: {
      off: "Les fiches restent sur cette machine.",
      on: "Chaque minute, et après chaque réponse, les fiches passent par le dépôt git du carnet. Quand deux machines ont changé la même fiche, ce que chacune a fait est gardé. D'un passage que les deux ont écrit, celui de la machine qui a changé la fiche en dernier reste, et l'autre est dans l'historique du dépôt.",
    },
    addressTaken: (host) =>
      `Un autre de tes carnets est déjà à l'adresse ${host} : choisis un autre nom.`,
    notSaved: (why) => `Les paramètres restent comme avant : ${why}`,
    density: "Densité",
    densities: { normal: "Normal", compact: "Condensé" },
    resume: "À reprendre",
    priorities: "Priorités",
    notPlaced: (why) => `Le projet est revenu à sa place : ${why}`,
    dormant: (count, asking) =>
      count > 1
        ? `${count} fils endormis${asking ? `, dont ${asking} avec une question de Claude` : ""}`
        : `${count} fil endormi${asking ? ", avec une question de Claude" : ""}`,
    askedOn: (age) => `Question, ${age}`,
    more: (count) => (count > 1 ? `${count} autres` : `${count} autre`),
    stepsDone: (done, count) => `${done} sur ${count}`,
    aside: "Écarté",
    allDone: "Toutes les étapes sont finies",
    notChanged: (why) => `La fiche est restée comme elle était : ${why}`,
    check: "Vérifier ce qui semble fait",
    end: "Terminer ce fil",
    pause: "Mettre en pause",
    setAside: "Écarter ce fil",
    doneElsewhere: "Fait dans un autre fil…",
    whereDone: (title) => `Dans quel fil « ${title} » a-t-il été fait ?`,
    willBeDone: (isDone) =>
      isDone ? "Un lien mènera à ce fil." : "Il sera terminé, avec un lien vers ce fil.",
    isDoneIn: (title) => `Il a été fait dans « ${title} ».`,
    nowDoneIn: (title, other, left) =>
      `« ${title} » est terminé, fait dans « ${other} »${goingOn(left)}.`,
    thread: "Un fil",
    threads: "Fils",
    noThread: "Aucun fil de ce nom.",
    priority: "Priorité",
    free: "Libre",
    noPlace: "Aucune",
    move: "Ranger ailleurs…",
    moveOne: (title) => `Ranger « ${title} »`,
    isNow: (parent, project) =>
      parent !== null
        ? `Aujourd'hui sous « ${parent} ».`
        : project !== null
          ? `Aujourd'hui à la racine du projet « ${project} ».`
          : "Aujourd'hui hors projet.",
    willFollow: (count) => (count > 1 ? `${count} fils le suivront.` : "1 fil le suivra."),
    threadOrProject: "Un fil ou un projet",
    destinations: "Où le ranger",
    withThread: "Avec un fil",
    atRoot: "À la racine d'un projet",
    sameProject: "son projet",
    noteUnder: "Noter une idée dessous…",
    toReview: "À relire",
    whereToFile: "Où ranger cette session ?",
    goesOnWith: (isSure) => (isSure ? "C'est la suite de" : "C'est peut-être la suite de"),
    isNew: (place, isSure) =>
      `${isSure ? "C'est" : "C'est peut-être"} un nouveau fil, ${uncapped(place)}.`,
    ranIn: (day, folder) => `Session du ${day}, dans ${folder}.`,
    joinThis: "Ajouter à ce fil",
    makeThread: "En faire un fil",
    joinOne: (isOther) => (isOther ? "Ajouter à un autre fil…" : "Ajouter à un fil…"),
    whichThread: (title) => `De quel fil « ${title} » est-elle la suite ?`,
    willJoin: "La session sera sur sa fiche.",
    leaveOut: "Laisser de côté",
    ifLeftOut: "Laissée de côté, elle n'ira sur aucune fiche et ne sera plus proposée.",
    joined: (title) => `Session ajoutée à « ${title} ».`,
    isThread: (title) => `« ${title} » est maintenant un fil.`,
    leftOut: (title) => `« ${title} » n'est sur aucune fiche et ne sera plus proposée.`,
    noProposal: "Cette session ne t'attend plus.",
    notFiled: (why) => `La session est restée où elle était : ${why}`,
    note: "Noter une idée",
    noteThis: (title) => `Noter l'idée « ${title} »`,
    noteIt: "Noter",
    goesTo: (isUnder, name) =>
      name === null
        ? "Hors projet"
        : isUnder
          ? `Sous « ${name} »`
          : `À la racine du projet « ${name} »`,
    noted: (isUnder, name) =>
      name === null
        ? "Idée notée, hors projet."
        : isUnder
          ? `Idée notée sous « ${name} ».`
          : `Idée notée à la racine du projet « ${name} ».`,
    notedApart: "Ce fil ou ce projet n'est plus là : ta note est à ranger.",
    noteChanged: "Cette note n'est plus comme tu l'as vue : rien n'a été changé.",
    notNoted: (why) => `L'idée n'a pas été notée : ${why}`,
    rootOf: (project) => `À la racine du projet « ${project} »`,
    dropForRoot: "déposer ici pour la racine",
    andBelow: (count) => `et ${count} dessous`,
    noDestination: "Aucun fil ni projet de ce nom.",
    reordered: (title) => `« ${title} » a sa nouvelle place.`,
    linked: {
      after: (title, other) => `« ${title} » vient maintenant après « ${other} ».`,
      before: (title, other) => `« ${title} » vient maintenant avant « ${other} ».`,
    },
    attached: (title, other) => `« ${title} » est maintenant une note de « ${other} ».`,
    sketch: "Laisser Claude mettre la fiche en forme",
    sketching: "Claude met la fiche en forme",
    sketched: "Fiche proposée par Claude",
    notOnCard: "Rien n'est écrit sur la fiche tant que tu ne la gardes pas.",
    threadsUnder: "Fils à mettre dessous",
    dropOne: (name) => `Retirer « ${name} »`,
    takeOne: (name) => `Remettre « ${name} »`,
    keepSketch: "Garder cette fiche",
    otherwise: "Demander autre chose",
    wish: "Qu'est-ce qui doit changer ?",
    askAgain: "Demander à Claude",
    leaveSketch: "Garder ma note seule",
    sketchKept: (title, under) =>
      `La fiche « ${title} » est écrite${under ? `, avec ${under === 1 ? "1 idée" : `${under} idées`} dessous` : ""}.`,
    sketchLeft: (title) => `« ${title} » garde seulement ta note.`,
    sketchFailed: "Claude n'a pas pu mettre la fiche en forme.",
    tryAgain: "Réessayer",
    stopSketch: "Arrêter",
    hasPlan: "elle a déjà des étapes, ou elle est terminée",
    otherSketch: "une autre proposition est arrivée depuis",
    isAfter: (titles) => `Après ${titles.map((one) => `« ${one} »`).join(", ")}`,
    whichLink: "Quel lien entre eux ?",
    linking: (title, other) => `« ${title} », avec « ${other} »`,
    links: {
      part: ["Il en fait partie", "Il se range dessous"],
      after: ["Il vient après", "Il attend que l'autre soit terminé"],
      before: ["Il vient avant", "L'autre attend qu'il soit terminé"],
      same: ["C'est le même travail", "Il est terminé, dans l'autre"],
      note: ["C'est une note à son sujet", "Elle va sur sa fiche, et l'idée s'en va"],
    },
    movedUnder: (title, parent) => `« ${title} » est maintenant sous « ${parent} ».`,
    movedToRoot: (title, project) =>
      project === null
        ? `« ${title} » n'est plus dans un projet.`
        : `« ${title} » est maintenant à la racine du projet « ${project} ».`,
    begin: "Mettre en cours",
    goOn: "Remettre en cours",
    now: {
      active: (title, _left, wasIdea) =>
        `« ${title} » est ${wasIdea ? "" : "de nouveau "}en cours.`,
      paused: (title, left) => `« ${title} » est en pause${goingOn(left)}.`,
      done: (title, left) => `« ${title} » est terminé${goingOn(left)}.`,
      aside: (title, left) => `« ${title} » est écarté${goingOn(left)}.`,
    },
    undo: "Annuler",
    undone: "Tout est comme avant.",
    notUndone: (why) => `Impossible d'annuler : ${why}`,
    tooLate: "Il est trop tard pour annuler.",
    taskMoved: (task, step) =>
      step === null
        ? `« ${task} » n'est plus dans une étape.`
        : `« ${task} » est maintenant dans l'étape « ${step} ».`,
    taskGiven: (task, thread) => `« ${task} » est maintenant une tâche de « ${thread} ».`,
    taskIsIn: (step) =>
      step === null ? "Elle n'est dans aucune étape." : `Elle est dans l'étape « ${step} ».`,
    noStep: "Hors des étapes",
    inThisThread: "Dans ce fil",
    inAnotherThread: "Dans un autre fil",
    stepOrThread: "Une étape ou un fil",
    noStepNorThread: "Aucune étape ni fil de ce nom.",
    intoStep: (step) => `Dans l'étape « ${step} »`,
    stepIsThread: (step, count, isApart) =>
      `« ${step} » est maintenant un fil${isApart ? " à part" : ""}${withIts(count)}.`,
    ticked: (task) => `Coché : ${task}`,
    looksDone: (isSure) => (isSure ? "Semble fait" : "Peut-être fait"),
    looksAside: "Semble ne plus compter",
    tickedAlone: "Coché par Claude",
    alsoTicked: "À vérifier avant de terminer",
    toCheck: (missing) => `À vérifier : ${missing}`,
    lookDone: (steps, tasks) =>
      `${leftOver(steps, tasks)} ${steps + tasks > 1 ? "semblent faites" : "semble faite"}`,
    isRight: "Fait",
    notYet: "Pas encore",
    stillMatters: "Garder",
    isRefused: (name) => `Toujours à faire : ${name}`,
    finish: (title) => `Terminer « ${title} »`,
    remains: (title) => `Ce qui reste de « ${title} »`,
    leftOver: (left) =>
      `Il reste ${left}. Coche ce qui est fait, écarte le reste ou range-le ailleurs.`,
    nothingLeft: "Il ne reste rien.",
    onceNothingLeft: "Ce sera possible quand il ne restera rien.",
    endStep: "Terminer cette étape",
    putAside: "Écarter",
    outOfPlan: "Sortir du plan",
    isAside: (name, count) => `« ${name} » est écartée${withIts(count)}.`,
    putBack: "Remettre à faire",
    isBack: (name) => `« ${name} » est de nouveau à faire.`,
    isApart: (step) => `« ${step} » n'est plus dans le plan. Son fil continue.`,
    doneButLeft: (left) => `Terminé, mais il reste ${left}.`,
    settleLeft: "Régler",
    stillLeft: (left) => `Il reste ${left}`,
    doneWithLeft: (count) =>
      count > 1 ? `${count} fils terminés ont des restes` : "1 fil terminé a des restes",
    fewer: "Moins",
    projects: "Projets",
    results: (count) => (count > 1 ? `${count} fils` : `${count} fil`),
    chooseThread: "Choisis un fil pour voir où il en est.",
    goTo: "Aller à la session",
    folder: "Dossier",
    resumeLatest: "Rouvrir la dernière session",
    goToOne: "Y aller",
    resumeOne: "Rouvrir",
    isOpen: "Ouverte",
    working: "Claude travaille",
    isOpenOn: (machine) => `Ouverte sur ${machine}`,
    workingOn: (machine) => `Sur ${machine}, Claude travaille`,
    waits: (days) =>
      days <= 0
        ? "Attend ta réponse"
        : days === 1
          ? "Attend depuis hier"
          : `Attend depuis ${days} j`,
    newSession: "Nouvelle session",
    next: "Nouvelle session pour cette étape",
    goToStep: "Aller à la session de cette étape",
    forStep: (step) => `Étape : ${step}`,
    others: "Autres gestes",
    edit: "Ouvrir la fiche dans l'éditeur",
    latest: (why) => `Dernière session : ${uncapped(why)}`,
    under: "Fils rangés dessous",
    noAnswer: "Le serveur du carnet ne répond pas.",
    lost: "Le serveur du carnet s'est arrêté. S'il ne revient pas tout seul : loose-threads web",
    notThisOne:
      "Un autre carnet est maintenant à cette adresse, et rien n'a changé. Recharge la page.",
    notThere: "Cette session n'est plus sur la fiche.",
    noCard: "Cette fiche n'est plus dans le carnet.",
  },
  phone: {
    offline: "Hors ligne",
    reconnect: "Reconnexion",
    expired: "Connexion expirée : me reconnecter",
    newer: "Nouvelle version",
    takeNewer: "Une nouvelle version est là : la charger maintenant",
    isNewer: "App mise à jour",
    unsent: "En attente",
    countUnsent: (count) => (count > 1 ? `${count} notes en attente` : `${count} note en attente`),
    sent: (count) => (count > 1 ? `${count} envoyées` : "Envoyée"),
    noted: "Noté",
    noteHere: "Noter sur cette fiche",
    changeNote: "Modifier cette note",
    change: "Modifier",
    remove: "Supprimer",
    changed: "Modifiée",
    removed: "Supprimée",
    hasGone: "Cette note vient de partir : modifie-la là où elle est maintenant.",
    nothingYet: "Rien n'est encore sur ce téléphone. Il faut du réseau une première fois.",
    note: "Noter",
    yourNote: "Ta note",
    whatItIs: "Ce que c'est",
    kinds: { idea: "Idée", bug: "Bug", epic: "Epic", note: "Note" },
    placeholders: {
      idea: "Une idée…\nLes détails, si tu en as",
      bug: "Ce qui ne va pas…\nQuand ça arrive, et ce que tu attendais",
      epic: "La grande question…\nCe qui en fait partie, comme ça te vient",
      note: "Une note…",
    },
    putsInOrder: "Claude met la fiche en forme",
    notedToSketch: "Noté. Claude met la fiche en forme",
    underThread: "Sous un fil",
    inProject: "Dans un projet",
    whereTo: "Où la ranger ?",
    sort: "Ranger",
    toSort: "Notes à ranger",
    latest: "Tes dernières notes",
    notes: "Notes",
    onCard: "Dans une fiche",
    asIdea: "Comme nouvelle idée",
    nothingCalled: "Rien à ce nom.",
    session: "Dernière session",
    ticked: "Coché",
    countDone: (count) => (count > 1 ? `${count} faites` : `${count} faite`),
    changeThread: "Changer ce fil",
    menu: "Menu",
    sessions: "Sessions",
    groups: {
      yours: "Attendent ta réponse",
      busy: "Claude travaille",
      rests: "Ouvertes, au repos",
    },
    forSome: (minutes) =>
      minutes < 1
        ? "à l'instant"
        : minutes < 60
          ? `depuis ${minutes} min`
          : minutes < 48 * 60
            ? `depuis ${Math.round(minutes / 60)} h`
            : `depuis ${Math.round(minutes / 1440)} j`,
    onNoCard: "Sur aucune fiche",
    withoutApp: "Sans Remote Control",
    unnamed: "Une session sans nom",
    noSession: "Aucune session n'est ouverte.",
    countBusy: (count) => `Claude travaille dans ${count}`,
    howToArrange: "Garde le doigt sur un fil, puis déplace-le pour le ranger.",
    nudge: { up: "Monter", down: "Descendre" },
    openCard: "Ouvrir la fiche",
    nothingFound: (query) => `Aucun fil ne contient « ${query} ».`,
    startOn: (machine) => `Démarrer sur ${machine}`,
    yourPrompt: "Ton message à Claude",
    preparing: "Un instant…",
    proposed: "Reprendre le texte proposé",
    send: "Envoyer",
    sending: "Envoi…",
    notSent: "Pas de réponse. Renvoie-le tel quel : il ne partira pas deux fois.",
    starting: (machine) => `Claude démarre sur ${machine}…`,
    maybeAsks: (machine) =>
      `Toujours rien ? Claude demande peut-être là-bas si tu fais confiance au dossier. Réponds-lui dans Rex, sur ${machine}.`,
    openInApp: "Ouvrir dans Claude",
    resumeInApp: "Reprendre dans Claude",
    notInApp: (machine) => `Une session est ouverte sur ${machine}, sans l'accès à distance.`,
  },
  mod: {
    onCard: (title) => `Fiche : ${title}`,
    late: (title) =>
      `la fiche « ${title} » n'a pas pu être mise à jour ; nouvel essai à la prochaine réponse`,
    notRead: (title) =>
      `ce que cette réponse a terminé sur la fiche « ${title} » n'a pas pu être trouvé`,
    failed: (why) => `Loose threads : ${why}`,
    notFiled: (why) =>
      `cette session n'a pas pu être mise sur une fiche : ${why}. /thread la met sur une fiche`,
    which: "À quel sujet appartient cette session ?",
    header: "Sujet",
    fresh: (title) => `Nouveau : ${title}`,
    join: (title) => `Ajouter à : ${title}`,
    notNow: "Pas maintenant",
    kept: (title, path) =>
      `Cette session est sur la fiche « ${title} », mise à jour après chaque réponse. ${path}`,
    created: (title, path) =>
      `Cette session est sur une nouvelle fiche, « ${title} », mise à jour après chaque réponse. ${path}`,
    left: (title) => `Elle n'est plus sur « ${title} ».`,
    elsewhere: "Pour la mettre sur une autre : /thread <titre>",
    notKept: "Cette session n'est sur aucune fiche.",
    mismatched:
      "Cette session tourne dans le dossier d'un carnet avec le Claude de l'autre : elle ne va dans aucun des deux.",
    nothing: "Rien à garder pour l'instant. Donne un titre : /thread <titre>",
    added: (title) => `Ajouté à la fiche « ${title} ».`,
    already: (title, those) => `Déjà sur la fiche « ${title} » : ${those.join(" ; ")}.`,
    corrected: (title) => `La fiche « ${title} » est corrigée.`,
    agree: {
      header: "Fiche",
      step: (name) => `Étape : ${name}`,
      task: (name, step) => (step === null ? `Tâche : ${name}` : `Tâche : ${name} (${step})`),
      left: (steps, tasks) => `Écarté avec, bien que pas fait : ${leftOver(steps, tasks)}.`,
      question(title, as, count, thread) {
        const them = count === 1 ? "ceci" : `ces ${count} éléments`;
        if (!count)
          return as === "done"
            ? `Marquer le fil « ${title} » comme terminé ?`
            : `Écarter le fil « ${title} » ?`;
        if (thread)
          return as === "done"
            ? `Cocher ${them}, puis marquer le fil « ${title} » comme terminé ?`
            : `Écarter ${them}, et le fil « ${title} » avec ?`;
        return as === "done"
          ? `Cocher ${them} sur la fiche « ${title} » ?`
          : `Écarter ${them} sur la fiche « ${title} » ?`;
      },
      yes: "Oui",
      no: "Non",
      agreed: (title) => `Accord donné : c'est écrit sur la fiche « ${title} ».`,
      refused: (title) => `Pas d'accord donné : rien n'a changé sur la fiche « ${title} ».`,
      tooLong: (length, longest) =>
        `La question n'a pas été posée, et rien n'a changé sur la fiche : elle aurait ${length} caractères, pour ${longest} au plus. Ferme moins de choses à la fois, les tâches d'une étape avant l'étape, ou dis pourquoi en moins de mots.`,
      notAsked: (title, why) =>
        `La question n'a pas pu être posée, et rien n'a changé sur la fiche « ${title} » : ${why}`,
      instead: (words) => `Rien n'a changé sur la fiche. Réponse donnée : « ${words} »`,
      nobody:
        "Il faut l'accord de la personne, et personne n'est devant la session : rien n'a changé.",
    },
  },
};
