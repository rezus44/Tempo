TEMPO — 4.8.0-beta.1 • Dictée en une phrase

Voir DICTEE-IPHONE.md pour les deux raccourcis. Le script entree-siri.js
retire le fragment avant le chargement des bibliothèques externes.
dictee.mjs pilote la fiche. phrase.mjs réutilise la conversion des durées
de supabase/functions/siri-task/fr.mjs. Publier également ce module partagé
avec le type MIME JavaScript. Aucune migration ni nouvelle clé requise.
Les préférences utilisent tempo_settings.data.notifications.siri via le
mécanisme de synchronisation existant. L’agenda initial est identifié
par empreinte pour éviter de publier son adresse en clair. Cette empreinte
ne confère aucun droit. La liste Google puis une vérification à l’envoi
exigent le rôle writer ou owner. La validation visuelle reste obligatoire.
Les créations exigent Internet, une session Supabase et les droits du compte.
Les protections existantes de tempo_items restent nécessaires (RLS par
utilisateur et unicité user_id, item_id). Un UUID déterministe lié au compte,
à la destination, au titre et au début rend les tentatives répétées identiques.
Une tâche supprimée conserve son identifiant serveur. Pour la recréer,
modifier le titre ou l’heure. Les rendez-vous passent par Google Agenda.

Interface et synchronisation

Lancement
Depuis la racine, lancer « python3 -m http.server 8000 --bind 127.0.0.1 ».
Ouvrir http://127.0.0.1:8000. Pour les essais isolés, utiliser les tests
ci-dessous. Une session réelle peut synchroniser des données dès l'ouverture.

Organisation
index.html contient les écrans et charge les scripts dans leur ordre de dépendance.
css/styles.css contient les styles. Les scripts js/ partagent le contexte du navigateur.
- typologies et stockage gèrent les catégories, la validation et la persistance.
- calendrier, taches et editeur gèrent les vues et la saisie.
- notifications gère la validation et l'envoi facultatif par EmailJS.
- sauvegarde gère le JSON, les exports ICS et les rappels locaux.
- app initialise l'interface et les diagnostics. version signale les mises à jour.
cloud.js synchronise les tâches internes et les préférences avec Supabase.
google-sync.js gère les agendas et les liens entre événements.
SIRI.md et BILAN.md décrivent les fonctions indépendantes côté serveur.
Le dépôt ne contient pas tout le socle historique de Supabase.

Sauvegarder et restaurer
Avant mise à jour, exporter le JSON depuis Sauvegarde sur chaque appareil
et vérifier séparément la disponibilité des sauvegardes du serveur.
Le JSON v4 contient les éléments, photos, typologies, filtres et liens Google.
Il peut contenir des informations personnelles. Le conserver en lieu sûr.
Les jetons, les préférences globales de notification, la file de synchronisation
et les données exclusivement distantes restent hors de cet export.

Importer uniquement un fichier de confiance. La fusion conserve les identifiants
locaux existants et ajoute les éléments manquants. Vérifier les nombres affichés.
Un même événement Google est reconnu par son agenda et son identifiant.
Les événements Google sans lien vérifiable (dont ceux des exports v3) sont
ignorés. Relancer la lecture de l'agenda et vérifier séparément les événements
locaux jamais envoyés. Conserver le fichier d'origine pour les récupérer.
Les tâches internes ajoutées par import peuvent être synchronisées.
Si les données sont illisibles, préserver le profil du navigateur avant récupération.

Synchronisation
Une absence locale ne suffit pas à supprimer une tâche distante. Les anciennes
suppressions en attente demandent confirmation. Les modifications de champs
distincts sont fusionnées. En cas de conflit sur un même champ, le choix
porte sur la fiche entière. Tant que la page est visible, la vérification
courante lit les identifiants, dates de modification et indicateurs de suppression,
ainsi que les paramètres. Une lecture complète a lieu en cas de changement,
de synchronisation manuelle ou après une minute environ.

Tests depuis la racine avec Node 20+ et Chromium
  npm ci --prefix tests
  node tests/dictee.mjs
  node tests/fr.mjs
  node tests/siri.mjs
  node tests/bilan.mjs
  node tests/app.cjs
  node tools/version.mjs --check
Définir CHROMIUM si le navigateur est ailleurs que /usr/bin/chromium.
Les tests utilisent des données fictives, PostgreSQL local via PGlite et
des services simulés. Vérifier séparément les intégrations réelles avant diffusion.

Publication et retour arrière
Modifier version.json puis lancer « node tools/version.mjs ».
Publier ensemble index.html, css/, js/, cloud.js, google-sync.js, version.json,
manifest.webmanifest, privacy.html, terms.html et supabase/functions/siri-task/fr.mjs. Aucun déploiement SQL requis
pour cette évolution de l'interface. Pour revenir au code précédent, republier
les fichiers web du commit 0621644 (4.7). Ce retour ne restaure aucune donnée.
