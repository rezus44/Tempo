# Créer une tâche Tempo avec Siri

## Sur l’iPhone

Il faut une connexion Internet, l’adresse HTTPS de la fonction et un jeton personnel fourni lors de la configuration Supabase ci-dessous. Ouvrez Tempo sur le même compte et synchronisez une première fois. Utilisez l’heure locale du planning.

Dans **Raccourcis**, touchez **+** et nommez le raccourci **Ajouter dans Tempo**. Ajoutez les actions suivantes. Touchez chaque résultat pour renommer sa variable. Les libellés peuvent varier selon iOS.

1. **Dicter du texte** en français pour le titre. Nommez le résultat Titre.
2. **Demander une entrée** de type **Date et heure**, avec la question « Quand ? ». Par exemple, dites « demain à quatorze heures ». Ajoutez deux actions **Formater la date** sur cette même entrée, en format personnalisé, avec respectivement `yyyy-MM-dd` (Jour) et `HH:mm` (Heure).
   Pour éviter de confondre les deux résultats, placez **Définir la variable** juste sous chaque formatage et nommez les variables DateDebut (Jour) et HeureDebut (Heure). Utilisez-les dans le récapitulatif et le JSON. Les dates françaises comme `15/03/2028` ou « 15 mars 2028 » sont aussi reconnues.
3. **Demander une entrée** de type **Texte** avec « Quelle durée ? ». Dites « 30 minutes », « une demi-heure », « un quart d’heure », « 1 h 30 » ou « une heure et demie ». Nommez le résultat Durée. Tempo accepte de 5 à 1440 minutes par multiples de 5.
4. **Demander une entrée** de type **Texte** pour la typologie. Dites son nom exact dans Tempo, par exemple « Professionnel ». Nommez le résultat Type.
5. **Demander une entrée** de type **Texte** avec « Quelle échéance ? Dites aucune ou une date. » Utilisez **Définir la variable** pour affecter cette réponse à Echeance. Sélectionnez cette même variable dans le récapitulatif et dans le champ texte `dueDate`. Avec un identifiant SHA-256, une réponse vide bloque la création. Dites « aucune » pour une tâche sans échéance.

   « Demain » et « après-demain » se calculent à partir du jour de l’envoi à Paris. « Vendredi » ou « vendredi prochain » désigne le premier vendredi strictement après ce jour. Pour « le 25 décembre », Tempo utilise cette année si la date n’est pas passée, sinon l’année suivante. Pour éviter toute ambiguïté en voyage ou à minuit, indiquez une date complète comme « le 15 mars 2028 ». La confirmation de création annonce la date enregistrée.
6. Dans **Texte**, insérez les variables avec le sélecteur, chacune sur sa propre ligne, dans cet ordre — Titre, Jour, Heure, Durée, Type, Échéance. Utilisez **Générer le hachage** en SHA-256 sur ce texte. Nommez le résultat Identifiant.
7. **Choisir dans le menu** avec la question « Enregistrer [Titre] le [Jour] à [Heure], [Durée], [Type], échéance [Échéance] ? ». Insérez les variables. Dans **Annuler**, ajoutez **Arrêter ce raccourci**. Placez les deux actions suivantes uniquement dans **Enregistrer**.
8. **Obtenir le contenu de l’URL** à l’adresse fournie, méthode **POST**. Dans En-têtes, ajoutez `x-tempo-token` avec le jeton personnel. Choisissez un corps **JSON** et ajoutez les champs du tableau.
9. **Énoncer le texte** avec la valeur du champ `message` de la réponse (action **Obtenir la valeur du dictionnaire** si nécessaire).

| Champ | Type iOS | Valeur |
|---|---|---|
| requestId | Texte | Identifiant |
| title | Texte | Titre |
| date | Texte | Jour |
| start | Texte | Heure |
| duration | Texte | Durée |
| category | Texte | Type |
| dueDate | Texte | Echeance (date ou « aucune ») |
| confirmed | Booléen | Oui |

Dites **« Siri, Ajouter dans Tempo »**. La dictée est guidée, champ par champ. Au premier essai, autorisez le micro et l’accès au domaine Supabase. Vérifiez le récapitulatif avant de dire « Enregistrer ». Selon iOS, certains choix peuvent nécessiter de toucher l’écran.

En cas de réponse incertaine, vérifiez Tempo puis répétez exactement les mêmes valeurs. Ce raccourci traite deux saisies identiques comme une seule demande, même après suppression. Pour créer volontairement une deuxième tâche identique, ajoutez un suffixe distinct au texte de l’étape 6 avant le hachage. Une dictée modifiée donne un autre identifiant.

Le jeton est lisible dans le raccourci. Ne le partagez pas, limitez l’accès depuis l’écran verrouillé et vérifiez la synchronisation iCloud des raccourcis. Révoquez-le en cas de perte. Aucun service d’IA payant n’est requis.

## Administration Supabase

**Préparation uniquement. Attendre la validation avant toute opération en production.** Tester d’abord sur un projet isolé avec le schéma Tempo. Vérifier les colonnes utilisées par cloud.js dans tempo_items et tempo_settings, les propriétaires UUID liés à auth.users, les données JSON et les politiques RLS existantes. Vérifier que le compte a synchronisé ses typologies dans tempo_settings.data.categories.

1. Dans SQL Editor, exécuter une seule fois [siri.sql](supabase/siri.sql). Garder tempo_siri hors des schémas exposés. Le script transactionnel crée un registre privé et une fonction. Il ne modifie aucune ligne existante.
2. Depuis la racine du dépôt, avec la CLI Supabase connectée, exécuter `supabase functions deploy siri-task --project-ref REF_TEST --no-verify-jwt` en remplaçant REF_TEST. Cette option ne concerne que cette fonction. Elle accepte un jeton opaque à la place du JWT utilisateur. Vérifier la disponibilité des variables automatiques SUPABASE_URL et SUPABASE_ANON_KEY. Aucune clé privilégiée n’est nécessaire. Ne pas journaliser les en-têtes ou le corps.
3. Pour un compte unique, installer une fois [siri-token.sql](supabase/siri-token.sql) après siri.sql. Dans un nouvel onglet SQL Editor avec le rôle postgres, lancer une seule fois la commande ci-dessous. Conserver id et token dans un gestionnaire de mots de passe. Le jeton ne sera plus consultable dans la table. La fonction refuse de créer un second jeton actif.

```sql
select * from tempo_siri.creer_jeton();
```

Cette commande suppose pgcrypto installé dans extensions. Si nécessaire, activer pgcrypto depuis Database → Extensions dans le projet de test.

4. Fournir l’adresse `https://REF_TEST.supabase.co/functions/v1/siri-task`. Vérifier une annulation, puis une création depuis l’iPhone et sa visibilité sur un second appareil connecté au même compte, application visible (cycle de cinq secondes ou bouton Synchroniser). Répéter la demande et vérifier qu’une seule tâche existe. Vérifier enfin la révocation.

```sql
update tempo_siri.devices set revoked_at=now() where id='UUID_DU_JETON'::uuid;
```

La confirmation est assurée par le menu iOS. Le serveur impose le booléen mais ne peut pas prouver une intervention humaine. Le jeton autorise uniquement la création interne pour son propriétaire. Même un appel direct à la fonction SQL via PostgREST est soumis aux mêmes contrôles. Les empreintes des demandes sont conservées pour bloquer les répétitions. Une nouvelle demande utilisant un identifiant existant avec des champs différents reçoit une erreur 409.

## Retour à Tempo sans Siri

Avant installation, vérifier que ni la fonction Edge `siri-task` ni la fonction SQL `public.siri_create_task(jsonb)` ni le schéma `tempo_siri` ne sont déjà utilisés. En cas de conflit, interrompre l’installation. Conserver la version actuelle de l’application. Aucun changement du site n’est nécessaire.

1. Dans SQL Editor du projet concerné, exécuter [siri-disable.sql](supabase/siri-disable.sql). Ce script coupe l’accès et révoque tous les jetons Siri. Les tâches, les réglages et les empreintes des demandes restent en place.
2. Vérifier que `select has_function_privilege('anon','public.siri_create_task(jsonb)','EXECUTE');` renvoie `false`. Supprimer uniquement la fonction Edge ajoutée avec `supabase functions delete siri-task --project-ref REF_TEST` après vérification de la référence du projet.
3. Désactiver le raccourci. Contrôler la synchronisation habituelle de Tempo. Les tâches créées avant l’arrêt restent visibles. Pour distinguer les essais, préfixer leur titre par « Test Siri » et les supprimer individuellement depuis Tempo si nécessaire.

Pour réactiver, redéployer la fonction Edge, exécuter `grant execute on function public.siri_create_task(jsonb) to anon;` et émettre un nouveau jeton. Ne pas rejouer le script d’installation.

## Tests locaux

Avec Node 24, lancer `npm ci --prefix tests` puis `node tests/fr.mjs` et `node tests/siri.mjs`. PGlite exécute le SQL sur un schéma minimal en mémoire. Le test appelle le gestionnaire HTTP avec un transport PostgREST simulé. Il reste à vérifier la passerelle Supabase, le schéma réel, Siri et la synchronisation sur appareils en environnement de test.
