# Project Service — SyncMesh X

Java 21, Spring Boot, JWT Supabase, PostgreSQL et Flyway. MVC : controller → service/impl → repository → entity ; contrats dans dto, appel Workspace dans client. H2 est limité aux tests.

## Démarrage depuis IntelliJ

1. Conserver Config Service (8888) et Eureka (8761) en fonctionnement.
2. Relancer Workspace Service (8086) pour charger le nouveau contrat de permissions.
3. Relancer Gateway Service (8087) pour charger la route prioritaire des projets.
4. Lancer ProjectServiceApplication sur 8085 avec Java 21 ou supérieur.
5. Dans Angular : ouvrir un espace, puis **Projets** dans la sidebar.

Aucun service permanent n’est lancé par les scripts de vérification. Les services doivent être démarrés par l’utilisateur.

Le fichier local application-local.properties est déjà préparé à partir de la connexion Supabase du Workspace et exclu de Git. Il est recherché depuis la racine SYNCMESH X, le dossier IntelliJ SYNCMESH-X et le dossier Maven du service. PROJECT_LOCAL_CONFIG permet de remplacer ce chemin. Ne jamais versionner un mot de passe.

Sans fichier local : DB_URL, DB_USERNAME, DB_PASSWORD ; WORKSPACE_SERVICE_URL vaut http://localhost:8086 par défaut ; CONFIG_SERVER_URL vaut http://localhost:8888. En déploiement, utiliser HTTPS et un réseau privé pour WORKSPACE_SERVICE_URL.

Le pooler Supabase utilise le port 6543 avec prepareThreshold=0. Pool Hikari : maximum 2 connexions, minimum inactif 0, libération après environ 30–60 secondes d’inactivité. Le schéma propriétaire est **project**, dans la même base PostgreSQL que les autres services. La migration V1__project_management.sql crée uniquement project.projects et ses index. Aucun lien JPA ou SQL vers les tables Workspace/Auth.

## Contrat API

Toutes les requêtes passent par la Gateway avec le Bearer JWT de l’utilisateur.

| Méthode | Chemin | Usage |
| --- | --- | --- |
| GET | /api/workspaces/{workspaceId}/projects | Liste paginée, ACTIVE par défaut |
| POST | /api/workspaces/{workspaceId}/projects | Création, HTTP 201 et Location |
| GET | /api/workspaces/{workspaceId}/projects/{projectId} | Détails |
| PATCH | /api/workspaces/{workspaceId}/projects/{projectId} | Modification partielle et version obligatoire |
| PATCH | /api/workspaces/{workspaceId}/projects/{projectId}/archive | Archivage, corps {"version":0} |
| PATCH | /api/workspaces/{workspaceId}/projects/{projectId}/restore | Restauration, version obligatoire |
| DELETE | /api/workspaces/{workspaceId}/projects/{projectId} | Refus contrôlé : suppression définitive désactivée |

Création : {"name":"SyncMesh X","description":"Plateforme collaborative"}. Le serveur impose workspaceId à partir de la route et createdBy à partir du JWT signé. Un createdBy dans le corps ne peut pas changer le créateur.

Modification : {"name":"Nouveau nom","description":"","version":0}. Un champ absent ou null conserve sa valeur ; une description vide la supprime. Un nom vide est invalide. Les noms sont limités à 120 caractères, les descriptions à 1000.

Liste : search, status=ACTIVE|ARCHIVED, page (base 0), size (1–100, défaut 12), sort=updatedAt,desc|updatedAt,asc|createdAt,desc|createdAt,asc|name,asc|name,desc. Les jokers de recherche sont traités littéralement. Réponse stable : content, number, size, totalElements, totalPages, canManage, workspaceArchived. Le tri ajoute l’UUID comme second critère pour stabiliser la pagination.

## Permissions et isolation

À chaque requête, WorkspaceClient appelle GET /internal/workspaces/{workspaceId}/permissions sur Workspace Service et transmet le JWT signé de l’utilisateur. Workspace valide lui-même le JWT, puis lit uniquement ses propres adhésions. La réponse doit correspondre au workspaceId et au subject demandés. Aucune autorisation n’est mise en cache, aucun rôle fourni dans le corps ou la query string n’est accepté. Délais bornés et refus si Workspace est indisponible.

- OWNER / ADMIN : création, modification, archivage, restauration.
- MEMBER / VIEWER : lecture uniquement des projets explicitement affectés.
- Espace archivé : lecture uniquement, même pour OWNER/ADMIN.
- Non-membre : 403. Espace ou projet absent : 404. Projet d’un autre espace : 404.
- Jeton absent/invalide/expiré : 401. Conflit de version : 409. Dépendance indisponible : 503.
- Le DELETE vérifie l’accès et l’existence, puis refuse. Aucune ressource d’un autre microservice n’est effacée ; aucune action Supprimer n’est exposée dans l’interface. L’archivage est l’action sûre prévue pour cette version.

La gestion des projets reste indépendante des documents, fichiers et réunions. Le module Kanban est maintenant décrit dans [KANBAN.md](KANBAN.md) : tâches, colonnes, équipes, historique et navigation du projet.

## Validation

mvn test : 30 tests couvrent l’API et la persistance H2 avec les migrations réelles, la séparation entre deux Workspaces, la pagination, la recherche, la persistance entre requêtes indépendantes, les versions, les rôles, l’archivage/restauration, le refus de suppression, les erreurs de dépendance, le contrat HTTP/Bearer et la vérification cryptographique JWT (issuer, audience, rôle, UUID, expiration, signature et identités anonymes).

La Gateway a un test de priorité sur les chemins imbriqués. Workspace teste le nouveau contrat de permissions sans modifier le comportement de ses API existantes. Le frontend inclut les tests des chemins par workspaceId, versions, pagination, erreurs et changements de route (npm run test:workspaces).

La migration a été appliquée et validée sur PostgreSQL Supabase. Les vérifications de lecture/écriture, isolation et version ont été exécutées dans une transaction annulée, sans conserver de projets fictifs. Le parcours utilisateur authentifié dans le navigateur reste à vérifier après démarrage manuel des services ; aucun navigateur utilisateur n’a été ouvert.


## Équipes et accès par projet

La migration V2__project_memberships.sql ajoute project.project_memberships, sans jointure ni relation JPA vers Workspace. Chaque affectation conserve projectId, userId, la date d’adhésion au Workspace, assignedBy et assignedAt. Le couple projectId/userId est unique. La date d’adhésion lie l’autorisation à l’adhésion actuelle : quitter puis rejoindre à nouveau l’espace ne réactive pas silencieusement les anciens accès. Les propriétaires et administrateurs conservent automatiquement accès à tous les projets.

GET /api/workspaces/{workspaceId}/projects/{projectId}/members renvoie le projet à sa version actuelle et les membres actifs du Workspace, avec leurs états assigned et automaticAccess. POST sur ce chemin affecte un membre avec un corps {"userId":"UUID","version":0}. DELETE sur /members/{userId}, avec {"version":1}, retire uniquement cette affectation. Ces trois opérations sont réservées à OWNER/ADMIN ; les écritures sont bloquées pour les projets et espaces archivés. Les mutations renvoient la nouvelle version du projet et son équipe.

WorkspaceClient réutilise GET /api/workspaces/{workspaceId}/members et transmet le JWT signé. Une personne absente de cet annuaire (invitation non acceptée ou autre espace) ne peut pas être affectée. La liste de projets applique le filtre d’affectation dans SQL avant calcul des pages et compteurs. Les détails refusent un membre non affecté avec 403. Les contrôles sont réévalués à chaque requête, sans cache d’autorisation. Les projets existants restent accessibles aux administrateurs ; leurs autres membres doivent être affectés explicitement.

Migration V2 appliquée et validée dans PostgreSQL Supabase ; vérifications SQL d’affectation, de génération d’adhésion et de retrait effectuées dans une transaction annulée. Les tests couvrent deux équipes distinctes, un membre commun, le refus par URL directe, les versions concurrentes, le retrait limité à un projet, les départs/réadhésions et les dépendances indisponibles. Les modules futurs devront également appeler une vérification d’accès au projet avant de retourner leurs ressources.


## Avancement et aperçu d’équipe des cartes

V3__project_progress.sql ajoute une colonne progress facultative, contrainte de 0 à 100. La création accepte progress ; la modification accepte progress ou clearProgress:true pour revenir à une valeur non renseignée. Une modification partielle sans ces champs conserve la progression. Les droits OWNER/ADMIN, les états archivés et le contrôle optimiste de version continuent de s’appliquer. L’avancement est déclaré manuellement, sans calcul à partir de tâches.

La réponse de liste inclut teams, un dictionnaire indexé par projectId avec totalMembers et members (au plus trois objets userId/displayName). Seuls les projets présents dans la page autorisée sont inclus. L’annuaire Workspace est chargé une seule fois pour la page et les affectations sont lues en lot ; seules les adhésions courantes correspondent. Les propriétaires/administrateurs ne sont pas ajoutés aux aperçus sans affectation explicite. Leurs droits automatiques de gestion restent inchangés. Aucune adresse email n’est renvoyée dans les aperçus.

Relancer Project Service après ce changement. La migration de la colonne et sa persistance ont été vérifiées sur Supabase dans une transaction de test annulée ; aucun pourcentage de démonstration n’est attribué aux projets existants.
