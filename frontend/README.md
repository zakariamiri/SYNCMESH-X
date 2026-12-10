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
- **GitHub** : créer une OAuth App dans GitHub → Settings → Developer settings → OAuth Apps → New OAuth App. Nom : `MeshX` ; Homepage URL : `http://localhost:4200` ; Authorization callback URL : l’URL Supabase ci-dessous. Copier le Client ID et générer un Client Secret, puis les renseigner dans Supabase → Authentication → Sign In / Providers → GitHub et activer le fournisseur. L’application demande uniquement le profil et l’adresse email, sans accès aux dépôts.

Dans chaque console Google / GitHub, l’URL de retour OAuth pointe vers **Supabase**, et non directement vers Angular :

```text
https://ndcunemopvpdwvuvxanm.supabase.co/auth/v1/callback
```

Les secrets de ces applications se saisissent uniquement dans le tableau de bord Supabase. Une clé publique ne permet pas d’activer ces fournisseurs. Le frontend vérifie leur disponibilité et affiche un message si le fournisseur n’est pas activé.


Le remplacement de X par GitHub est effectué dans Angular. L’activation distante de GitHub nécessite les identifiants de son application OAuth ; aucun compte ni fournisseur distant n’est créé automatiquement.

Pour l’email, aligner la politique serveur de mots de passe sur le formulaire : au moins 8 caractères, une majuscule, une minuscule et un chiffre. Le contrôle client améliore l’expérience ; la politique serveur reste obligatoire.

## Parcours livrés

- `/` : landing page publique, aperçu illustratif interactif, FAQ et accès aux parcours existants. Les fonctionnalités en développement sont signalées. Le CTA final ouvre l’éditeur de création d’espace existant pour un utilisateur connecté, via `/workspaces?create=1`.
- `/auth/login` : email/mot de passe et Google/GitHub, gestion des erreurs et visibilité du mot de passe.
- `/auth/register` : nom complet, email, mot de passe, confirmation d’email et renvoi de confirmation.
- `/auth/forgot-password` : demande de réinitialisation avec réponse neutre concernant l’existence d’un compte.
- `/auth/reset-password` : nouveau mot de passe à partir d’un lien valide.
- `/auth/callback` : retour OAuth ou confirmation d’email, traitement de session PKCE par le SDK.
- `/workspace` : redirection de compatibilité vers `/workspaces`.

Les sessions sont restaurées et renouvelées par Supabase ; la déconnexion d’un autre onglet met à jour l’interface. Aucune fausse session ni compte de démonstration n’est créé. Le tableau sur la page d’authentification est une illustration explicitement identifiée, pas un espace de travail connecté.

## Workspace Management

- `/workspaces` : espaces de l’utilisateur, recherche, tri, vues cartes/liste, archives et invitations reçues.
- `/workspaces/:workspaceId` : vue d’ensemble, propriétaire, membres et dates réelles.
- `/workspaces/:workspaceId/members` : membres, rôles et invitations.
- `/workspaces/:workspaceId/settings` : identité, informations, archivage, restauration, suppression ou départ.

Après une connexion email ou OAuth, l’utilisateur arrive sur `/workspaces`. Les composants standalone,
le client HttpClient/RxJS, les formulaires réactifs, les styles et Inter sont chargés avec cette fonctionnalité.
La palette reste vert/beige/orange, avec le logo fourni et un thème clair permanent. Le formulaire propose 12 couleurs et 10 symboles, avec un aperçu de chaque icône à côté de son libellé.
Les données métier restent dans PostgreSQL : aucun espace ou membre fictif n’est injecté dans l’interface.

Les routes passent par le Gateway sur `8087`, puis Workspace Service sur `8086`. Redémarrer ces deux
services après intégration pour charger les nouveaux endpoints et la migration Flyway `V2__workspace_management.sql`.
Chaque utilisateur voit uniquement ses appartenances ; les permissions sont vérifiées par le backend.

Les invitations sont créées pour une adresse email, visibles à la connexion de ce compte et partageables
par un lien. Elles expirent après 7 jours. Aucun envoi d’email n’est simulé : un transport email devra être
configuré pour une livraison automatique. Le lien seul ne permet pas de rejoindre un espace avec une autre adresse.

```powershell
npm run build
npm run test:workspaces
```

`test:workspaces` exécute les tests de contrats API dans Node, sans lancer de navigateur.
Le contrôle TypeScript des tests existants reste disponible avec `npx tsc -p tsconfig.spec.json --noEmit`.
Le seuil d’erreur CSS est porté de 12 à 16 kB pour accepter la feuille Réunions de 15,35 kB déjà présente
après le pull. Le seuil d’avertissement de 8 kB est conservé ; aucun comportement du module Réunions n’est modifié.

## Architecture du projet

Supabase remplace Keycloak pour l’identité dans cet incrément, conformément au choix de l’équipe. Les données métier restent organisées dans **une seule base PostgreSQL avec un schéma appartenant à chaque microservice** (`workspace`, `project`, `document`, `file`, `meeting`, `notification`). Le schéma `auth` est géré par Supabase. Le schéma workspace et les API de profil Spring sont implémentés dans cet incrément ; les autres schémas métier seront ajoutés par leurs services.

Workspace Service valide maintenant les JWT Supabase (issuer, signature, audience, expiration) et isole chaque profil par son subject signé. Les futurs endpoints métier vérifieront aussi les droits sur leurs ressources. Une garde Angular ne remplace pas ces contrôles. L’identité UUID est une référence logique ; ne pas ajouter de relation ORM traversant les schémas des microservices.

## Références

- https://supabase.com/docs/guides/auth
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/social-sign-in/auth-github
- https://supabase.com/docs/guides/auth/redirect-urls
- https://tailwindcss.com/docs/installation/framework-guides/angular

## Backend Workspace de cet incrément

Le backend est désormais implémenté dans `../workspace-service/workspace-service` : validation JWT Supabase, profil personnel authentifié, migration Flyway du schéma `workspace`. Voir son README pour la connexion à PostgreSQL Supabase.

Au lancement du frontend, le proxy de développement transmet `/api/**` au gateway `http://localhost:8087`. Le gateway route les appels Workspace et Meetings vers leurs services respectifs. Après connexion, la page protégée synchronise le profil via `POST /api/workspace/me`, avec le Bearer Supabase. Si le backend est indisponible, le compte reste connecté et un message permet de réessayer ; aucune synchronisation n’est affichée comme réussie à tort.

Pour un déploiement derrière Gateway (route ajoutée sur le port 8087), configurer `apiBaseUrl` dans `public/app-config.json`, ou servir les API sous la même origine. La base utilisée est celle du projet Supabase ; H2 ne sert qu’aux tests backend.

Audit lors de cet incrément : aucune vulnérabilité signalée pour les dépendances de production (`npm audit --omit=dev`). L’arbre des outils Angular CLI existants signale 16 alertes modérées ; leur correction proposée par npm entraîne un changement majeur de CLI. Aucun `audit fix --force` n’a été appliqué.

## Gestion des projets

La section Projets utilise la sidebar et le Workspace Switcher existants. Routes : /workspaces/:workspaceId/projects et /workspaces/:workspaceId/projects/:projectId. Une section de projets réels apparaît dans la vue d’ensemble du Workspace. Les requêtes passent par la Gateway vers Project Service (8085).

Liste paginée, recherche, filtre actif/archivé, tri, création et modification par Reactive Forms, confirmations d’archivage et restauration. Les informations de créateur, dates et statuts proviennent de l’API. Aucune statistique ou ressource fictive n’est ajoutée. La suppression définitive est désactivée côté serveur et absente de l’interface.

Relancer Workspace et Gateway, puis lancer Project Service avant d’utiliser cette section. Le fichier project-service/project-service/README.md détaille le contrat et les tests.

## Navigation interne des projets

Ouvrir /workspaces/:workspaceId redirige vers la liste projects. La vue d’ensemble historique du Workspace reste disponible sous /workspaces/:workspaceId/overview. La sidebar principale affiche uniquement Projets, Membres et Paramètres de l’espace.

ProjectLayoutComponent est le parent de /workspaces/:workspaceId/projects/:projectId. Il conserve le breadcrumb, le nom, la description, le statut, les actions ; son router-outlet affiche la page interne. Le ProjectContextStore est fourni par chaque instance du layout et ne mélange pas les données de projets ou comptes différents. Les réponses tardives sont annulées ou rejetées. Les modifications des métadonnées actualisent le contexte partagé et donc le header et les pages internes.

Routes enfants : vue d’ensemble (chemin vide), kanban, documents, files, meetings, settings. Vue d’ensemble et Paramètres utilisent Project Service. Documents et Réunions chargent les pages existantes des collègues dans le layout du projet, avec une route de détail meetings/:meetingId. Kanban et Fichiers affichent encore « Fonctionnalité à venir ».

Les futurs clients de modules devront utiliser ProjectContextStore.scope() : un ProjectScope validé contenant workspaceId ET projectId, ou null lorsque le contexte n’est pas disponible. Le futur backend de chaque module devra vérifier ces deux références et les permissions, sans accéder directement aux tables d’un autre service. Project Service reste limité aux métadonnées des projets ; aucune migration ni table Document/Fichier/Réunion/Tâche n’est ajoutée ici.

Les tests frontend vérifient les routes imbriquées, le layout commun, la page d’entrée du Workspace, les placeholders et l’isolation du contexte (projet, espace et compte).

### Navigation par niveau

Hors projet, la sidebar affiche Projets, Membres et Paramètres de l’espace. Dans un projet, elle devient la navigation contextuelle de ce projet. Les anciens chemins /workspaces/:workspaceId/documents et /meetings (avec ou sans meetingId) redirigent vers la sélection de projet. Le code des anciens modules reste conservé pour une intégration ultérieure contrôlant workspaceId et projectId.

Un seul breadcrumb est affiché dans le header partagé : Espaces → Workspace → Projets → Projet. WorkspaceNavigation est fourni par le layout Workspace et reçoit uniquement le projet validé du layout enfant. Il est actualisé après modification et effacé à la sortie du projet ; aucun second breadcrumb n’est rendu dans le contenu du projet.

### Sidebar contextuelle du projet

Dans la liste des projets et les pages de gestion du Workspace, la sidebar conserve Projets / Membres / Paramètres de l’espace. Dès qu’un projet est sélectionné, elle affiche exclusivement Vue d’ensemble / Kanban / Documents / Fichiers / Réunions / Membres / Paramètres du projet, avec son nom et un retour à la liste des projets. Le Workspace Switcher reste disponible et le changement de Workspace revient à sa liste de projets. Les onglets horizontaux ont été supprimés.

L’entrée Membres est affichée uniquement quand les permissions vérifiées autorisent la gestion du projet (OWNER/ADMIN dans un Workspace actif). L’accès direct à /workspaces/:workspaceId/projects/:projectId/members est aussi contrôlé par un guard qui relit les permissions via Project Service. La page Membres permet désormais de rechercher les personnes ayant rejoint l’espace, puis de les affecter ou de les retirer du projet courant. Le propriétaire et les administrateurs disposent d’un accès automatique clairement indiqué. Une confirmation précède le retrait ; les erreurs, conflits et doubles soumissions sont gérés.


### Affectation des membres aux projets

Parcours administrateur : inviter une personne dans Membres de l’espace → attendre son acceptation → ouvrir un projet → Membres → Affecter. Une personne peut être affectée à plusieurs projets, avec des équipes différentes pour chaque projet. Retirer une affectation ne supprime ni son adhésion au Workspace ni les autres affectations. Les membres et lecteurs voient uniquement les projets qui leur sont affectés ; les propriétaires et administrateurs voient tous les projets de leur espace. Les projets existants ne sont pas automatiquement partagés avec tous les membres.

Les affectations sont persistées par Project Service dans PostgreSQL Supabase, schéma project. La liste est filtrée côté serveur avant pagination, et les accès directs aux détails sont contrôlés. Relancer Workspace Service puis Project Service pour charger le nouveau contrat de permissions et les contrôles. Aucun port supplémentaire ni système de notification n’est ajouté.


### Réaffichage des modules des collègues

Les pages DocumentsPage, MeetingsPage et MeetingDetailsPage existantes sont réutilisées sous /workspaces/:workspaceId/projects/:projectId. DashboardShell détecte le layout parent et ne génère pas une seconde sidebar. Le formulaire Réunions utilise le projet courant en lecture seule, la liste masque les réunions des autres projets et le détail rejette un projectId différent. Le retour de la connexion Google reprend le projet initiateur quand le stockage de session est disponible. Les brouillons de documents restent locaux et sont séparés par utilisateur, Workspace et projet ; les anciennes données sans projet sont conservées sans attribution automatique.

Cette intégration ne change pas les API ni les backends Documents/Réunions. L’API Réunions actuelle reste centrée sur le créateur ; le filtrage frontend ne remplace pas les autorisations serveur. Les collègues doivent implémenter les droits et le partage par workspaceId/projectId dans leurs services, notamment pour les membres affectés, avant de considérer ces modules comme sécurisés et collaboratifs au niveau projet. Aucun nouveau module métier n’a été développé ici.


### Cartes : équipe et avancement

Chaque carte affiche les personnes explicitement affectées au projet, avec trois avatars d’initiales, un indicateur +N et le nombre total. Le créateur n’est pas ajouté automatiquement à cette équipe. Les personnes ayant quitté le Workspace ou dont l’adhésion a changé sont exclues. Project Service renvoie les aperçus avec la page, sans requête HTTP par carte et sans exposer les emails dans ces aperçus.

L’avancement est un pourcentage manuel facultatif, persisté dans PostgreSQL. Le propriétaire ou un administrateur peut le renseigner dans Nouveau projet / Modifier le projet, entre 0 et 100, ou vider le champ. Une valeur absente affiche À renseigner. La barre ne prétend pas calculer une progression à partir de tâches qui ne sont pas encore implémentées. Les animations d’apparition et de survol ainsi que les ombres respectent la préférence de réduction des mouvements.


Les cartes peuvent compléter les aperçus d’équipe des anciennes réponses de liste à partir de /projects/{projectId}/members, uniquement pour un administrateur autorisé, avec trois requêtes simultanées au maximum. Les réponses doivent correspondre au Workspace et au projet demandés. Une réponse en erreur ne crée pas de membres fictifs. Quand la liste inclut déjà teams, aucun appel par carte n’est ajouté. Les lecteurs continuent d’utiliser les aperçus filtrés de la version actuelle de Project Service.


Les avatars utilisent désormais la photo HTTPS fournie par le compte Google/Supabase (avatar_url ou picture). Le compte connecté peut aussi lire sa photo depuis ses identités liées. Une image absente ou inaccessible garde les initiales. Le profil propre est synchronisé par Workspace Service, puis sa photo est transmise aux membres et aux aperçus de projets. Après mise à jour des services, actualiser la page pour synchroniser sa photo ; les autres personnes doivent également actualiser leur session pour enregistrer leur photo.
