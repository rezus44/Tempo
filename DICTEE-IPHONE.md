# Deux raccourcis pour dicter dans Tempo

Cette version est en attente de validation. Les liens ci-dessous fonctionneront après publication. Pour tester une préversion, remplacez uniquement la partie avant le signe # par son adresse HTTPS de confiance.

## Avant la première dictée

1. Dans Safari sur l’iPhone, ouvrez Tempo et connectez-vous dans **Paramètres → Synchronisation Tempo**. Utilisez le même compte sur le PC.
2. Connectez Google dans **Connexion des calendriers**. Sélectionnez le même agenda sur les deux appareils. Un agenda partagé doit autoriser les modifications.
3. Dans **Paramètres → Dictée Siri**, vérifiez l’agenda, les typologies et les durées, puis enregistrez. Les valeurs initiales sont **Tâches** et **Personnel**, avec 30 minutes pour chacune. Si l’agenda prévu est inaccessible, choisissez un autre agenda autorisé. Vous pourrez tout modifier ici sans retoucher les raccourcis.

## Créer « Nouvelle tâche Tempo »

Dans **Raccourcis**, touchez **+**. Renommez le raccourci **Nouvelle tâche Tempo**. Ajoutez ces quatre actions dans cet ordre.

1. **Dicter du texte**. Choisissez Français et l’arrêt après une pause.
2. **Encoder l’URL**. Choisissez **Encoder** et sélectionnez la variable **Texte dicté**. Encodez uniquement la phrase, une seule fois.
3. **URL**. Collez ce début d’adresse sans espace final.

```text
https://rezus44.github.io/Tempo/#siri=tache&texte=
```

Placez le curseur juste après le dernier signe **=**. Touchez **Sélectionner une variable**, puis la sortie de l’action d’encodage. Une pastille colorée doit apparaître à la fin de l’adresse.

4. **Ouvrir les URL**. Vérifiez que l’entrée est la pastille **URL** de l’étape 3. Utilisez le navigateur où Tempo est connecté.

## Créer « Nouveau rendez-vous Tempo »

Dupliquez le premier raccourci, puis renommez la copie **Nouveau rendez-vous Tempo**. Dans l’action **URL**, remplacez uniquement le mot **tache** par **rdv**. Conservez la pastille après le dernier signe **=**.

```text
https://rezus44.github.io/Tempo/#siri=rdv&texte=
```

Aucun jeton, en-tête, hachage ou appel POST à ajouter. Omettez les actions « Énoncer », « Demander » et « Afficher le résultat ».

## Utilisation

- Dites **« Dis Siri, nouvelle tâche Tempo »**, puis, lorsque la dictée démarre, **« Relancer le fournisseur demain à 9 heures, échéance vendredi. »**
- Dites **« Dis Siri, nouveau rendez-vous Tempo »**, puis **« Rendez-vous chez le dentiste vendredi à 14h30 pendant une heure à Nantes. »**

Vérifiez la fiche, corrigez si besoin, puis touchez **Enregistrer** ou **Annuler**. La première utilisation peut demander l’autorisation du micro ou l’ouverture du navigateur. Déverrouillez l’iPhone si nécessaire. Pour limiter aussi les réponses du système, choisissez **Réglages → Apple Intelligence et Siri → Réponses de Siri → Préférer les réponses silencieuses** si disponible. Les intitulés varient selon iOS. Les sons et annonces système restent gérés par Apple.

## En cas de doute

- Sans date ou sans heure, Tempo propose la date ou l’heure locale du téléphone et demande une vérification visuelle. Un jour de semaine désigne sa prochaine occurrence. Une fin antérieure au début passe au lendemain. La fiche accepte de 5 minutes à 24 heures.
- Utilisez « typologie Professionnel », « agenda Travail » ou « adresse 5 rue de la Paix, Nantes » pour préciser une valeur. Une typologie ou un agenda inconnu nécessite une sélection. Les tâches restent internes et les rendez-vous vont dans Google.
- En cas de refus Google, vérifiez les droits puis réessayez. Pour un autre agenda dicté, sélectionnez-le aussi sur le PC et synchronisez. La lecture Google existante couvre les trois derniers mois et les douze prochains.
- Le texte transite dans le fragment du lien et Tempo le retire à l’ouverture. Il peut rester dans les traces d’iOS ou du navigateur. Évitez les secrets.
- Pour suspendre ces deux raccourcis, décochez **Autoriser les raccourcis de dictée**, enregistrez et synchronisez. Pour retirer l’accès d’un appareil, déconnectez Tempo et retirez l’autorisation Google si nécessaire. Les anciens jetons Siri sont indépendants. Leur révocation est décrite dans [le guide historique](SIRI.md).
