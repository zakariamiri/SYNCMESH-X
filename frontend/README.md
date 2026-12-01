# MeshX — frontend Angular

Interface d’authentification du projet SyncMesh X. Angular 20, Tailwind CSS 4, Supabase Auth, icônes `@lucide/angular` et polices DM Sans / Manrope hébergées localement. Le logo original de l’équipe est conservé dans `public/brand/`.

## Démarrer

```powershell
cd frontend
npm ci
npm start
```

Ouvrir http://localhost:4200. Le serveur n’est pas lancé automatiquement en arrière-plan.

```powershell
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

Le build est produit dans `dist/frontend/browser`. Le serveur de production doit renvoyer `index.html` pour les routes Angular, notamment `/auth/callback` et `/auth/reset-password`.

## Configuration publique

`public/app-config.json` contient l’URL du projet Supabase et sa clé **publishable**, destinées au navigateur. Ce fichier est chargé au démarrage, sans nouvelle compilation nécessaire. Les noms `NEXT_PUBLIC_*` sont une convention Next.js ; ce frontend Angular lit explicitement ce JSON.

Ne jamais placer de clé `service_role`, `sb_secret_*`, de secret OAuth ou de mot de passe de base de données dans ce fichier. Une ancienne clé JWT `anon` est aussi acceptée. Les clés secrètes et les JWT portant un autre rôle sont refusés par l’application.

## À configurer dans Supabase

Dans **Authentication → URL Configuration** :

- Site URL de développement : `http://localhost:4200`.
- Redirect URLs : `http://localhost:4200/auth/callback` et `http://localhost:4200/auth/reset-password`.
- Ajouter les URL HTTPS correspondantes pour chaque déploiement réel.

Dans **Authentication → Providers** :

- **Email** : inscription email/mot de passe ; confirmation d’email activée. Configurer un SMTP adapté avant utilisation publique.
- **Google** : activer le fournisseur avec le Client ID et le secret créés dans Google Cloud.
- **Facebook** : activer le fournisseur avec les identifiants de l’application Meta et les permissions appropriées.
- **X / Twitter OAuth 2.0** : activer le fournisseur `x` avec ses identifiants OAuth 2.0 et la demande d’adresse email selon la configuration X. Le fournisseur historique `twitter` n’est pas utilisé.

Dans chaque console Google / Meta / X, l’URL de retour OAuth pointe vers **Supabase**, et non directement vers Angular :

```text
https://ndcunemopvpdwvuvxanm.supabase.co/auth/v1/callback
```

Les secrets de ces applications se saisissent uniquement dans le tableau de bord Supabase. Une clé publique ne permet pas d’activer ces fournisseurs. Le frontend vérifie leur disponibilité et affiche un message si le fournisseur n’est pas activé.

État observé pendant le développement : inscription email autorisée, confirmation nécessaire ; Google et Facebook désactivés, X non activé. Aucun réglage distant ni compte utilisateur n’a été créé par l’implémentation.

Pour l’email, aligner la politique serveur de mots de passe sur le formulaire : au moins 8 caractères, une majuscule, une minuscule et un chiffre. Le contrôle client améliore l’expérience ; la politique serveur reste obligatoire.

## Parcours livrés

- `/auth/login` : email/mot de passe et Google/Facebook/X, gestion des erreurs et visibilité du mot de passe.
- `/auth/register` : nom complet, email, mot de passe, confirmation d’email et renvoi de confirmation.
- `/auth/forgot-password` : demande de réinitialisation avec réponse neutre concernant l’existence d’un compte.
- `/auth/reset-password` : nouveau mot de passe à partir d’un lien valide.
- `/auth/callback` : retour OAuth ou confirmation d’email, traitement de session PKCE par le SDK.
- `/workspace` : page de compte protégée affichant l’identité réelle et permettant la déconnexion.

Les sessions sont restaurées et renouvelées par Supabase ; la déconnexion d’un autre onglet met à jour l’interface. Aucune fausse session ni compte de démonstration n’est créé. Le tableau sur la page d’authentification est une illustration explicitement identifiée, pas un espace de travail connecté.

## Architecture du projet

Supabase remplace Keycloak pour l’identité dans cet incrément, conformément au choix de l’équipe. Les données métier restent organisées dans **une seule base PostgreSQL avec un schéma appartenant à chaque microservice** (`workspace`, `project`, `document`, `file`, `meeting`, `notification`). Le schéma `auth` est géré par Supabase. Le schéma workspace et les API de profil Spring sont implémentés dans cet incrément ; les autres schémas métier seront ajoutés par leurs services.

Workspace Service valide maintenant les JWT Supabase (issuer, signature, audience, expiration) et isole chaque profil par son subject signé. Les futurs endpoints métier vérifieront aussi les droits sur leurs ressources. Une garde Angular ne remplace pas ces contrôles. L’identité UUID est une référence logique ; ne pas ajouter de relation ORM traversant les schémas des microservices.

## Références

- https://supabase.com/docs/guides/auth
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/social-sign-in/auth-facebook
- https://supabase.com/docs/guides/auth/social-sign-in/auth-twitter
- https://supabase.com/docs/guides/auth/redirect-urls
- https://tailwindcss.com/docs/installation/framework-guides/angular

## Backend Workspace de cet incrément

Le backend est désormais implémenté dans `../workspace-service/workspace-service` : validation JWT Supabase, profil personnel authentifié, migration Flyway du schéma `workspace`. Voir son README pour la connexion à PostgreSQL Supabase.

Au lancement du frontend, le proxy de développement transmet `/api/**` au gateway `http://localhost:8087`. Le gateway route les appels Workspace et Meetings vers leurs services respectifs. Après connexion, la page protégée synchronise le profil via `POST /api/workspace/me`, avec le Bearer Supabase. Si le backend est indisponible, le compte reste connecté et un message permet de réessayer ; aucune synchronisation n’est affichée comme réussie à tort.

Pour un déploiement derrière Gateway (route ajoutée sur le port 8087), configurer `apiBaseUrl` dans `public/app-config.json`, ou servir les API sous la même origine. La base utilisée est celle du projet Supabase ; H2 ne sert qu’aux tests backend.

Audit lors de cet incrément : aucune vulnérabilité signalée pour les dépendances de production (`npm audit --omit=dev`). L’arbre des outils Angular CLI existants signale 16 alertes modérées ; leur correction proposée par npm entraîne un changement majeur de CLI. Aucun `audit fix --force` n’a été appliqué.
