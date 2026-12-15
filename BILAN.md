# Bilan Tempo du lundi à 8 h

Le bilan donne les titres des tâches internes non terminées, y compris les tâches futures. Il indique entre parenthèses la date limite lorsqu’elle existe. Les échéances antérieures à aujourd’hui (heure de Paris) passent dans « En retard ». Les autres tâches, y compris celles sans échéance, figurent dans « En cours ». Chaque groupe est trié par échéance, puis par priorité et par titre.

## 1. Créer le jeton de lecture

Dans SQL Editor du projet Tempo, lancez une fois cette requête avec le rôle postgres.

```sql
select * from tempo_siri.creer_jeton_bilan();
```

Conservez id et token dans votre gestionnaire de mots de passe. Seule l’empreinte est conservée en base. Ce jeton donne accès aux titres et aux échéances. Ne partagez ni le raccourci ni une capture des en-têtes. Le raccourci de création reste indépendant.

## 2. Créer un nouveau raccourci « Bilan Tempo »

1. Dans Raccourcis, touchez **+**. Ajoutez **Obtenir le contenu de l’URL**. Collez directement `https://qpitmigaufpjmldyruok.supabase.co/functions/v1/tempo-bilan` dans le champ URL. Gardez la méthode **GET**.
2. Ouvrez **En-têtes** et ajoutez à gauche `x-tempo-token` et à droite le nouveau token, seul, sans espaces.
3. Ajoutez **Afficher la notification**. Dans le corps, sélectionnez la variable **Contenu de l’URL** de l’action précédente. Donnez-lui le titre **Tempo — Bilan hebdomadaire** et désactivez le son si souhaité. Aucune action de lecture vocale.
4. Testez avec ▶︎, iPhone déverrouillé. Autorisez la connexion au domaine du projet et les notifications si demandé. Vérifiez le contenu. Pour garder les titres confidentiels, limitez les aperçus sur écran verrouillé et désactivez l’annonce des notifications de Raccourcis si elle est active.

## 3. Programmer le lundi

Dans **Raccourcis → Automatisation → + → Heure de la journée**, choisissez **08:00**, **Chaque semaine**, uniquement **Lundi**, puis **Exécuter immédiatement**. Touchez **Suivant** et sélectionnez **Bilan Tempo**. Selon iOS, utilisez **Nouvelle automatisation vierge → Exécuter le raccourci → Bilan Tempo**. Validez. Désactivez la notification d’exécution si vous voulez éviter une seconde alerte.

L’heure suit l’iPhone. Une connexion Internet est nécessaire. Le mode Concentration peut décaler la notification. iOS peut tronquer les listes longues. Maintenez la notification appuyée pour la développer ou ouvrez le panneau des tâches en cours de Tempo.

## Installation et arrêt

Déjà installé sur Tempo. Pour une nouvelle instance mono-utilisateur avec siri.sql et pgcrypto dans extensions, exécuter [bilan.sql](supabase/bilan.sql), puis `supabase functions deploy tempo-bilan --project-ref REF --no-verify-jwt`. Le contrôle du jeton est imposé dans la fonction SQL privée d’accès aux données, appelée via PostgREST. Tester avec `npm ci --prefix tests && node tests/bilan.mjs`.

Pour arrêter, désactiver l’automatisation et révoquer le jeton avec son identifiant dans SQL Editor.

```sql
update tempo_siri.readers set revoked_at=now() where id='UUID_DU_BILAN'::uuid;
```

Pour suspendre tout le service, exécuter `revoke execute on function public.tempo_bilan() from anon;` et retirer uniquement la fonction Edge tempo-bilan. Le script siri-disable.sql concerne la création de tâches et laisse le bilan indépendant.
