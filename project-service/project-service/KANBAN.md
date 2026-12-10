# Kanban du projet

Le module appartient à Project Service et au schéma PostgreSQL `project`. Aucun nouveau service ni accès aux tables Workspace n’est ajouté. La migration Flyway V4 crée les tableaux, colonnes, tâches, responsables, commentaires, activités, références de ressources et événements Outbox. Les projets existants conservent leurs données ; le tableau principal est initialisé lors du premier accès.

## Accès et concurrence

L’authentification existante est conservée : JWT Supabase vérifié par Spring Security (signature, issuer, audience, expiration et identité UUID). Aucun serveur Keycloak supplémentaire n’est requis.

| Rôle réel dans Workspace | Lire | Créer/commenter | Modifier/déplacer/archiver | Colonnes/affectations | Suppression définitive |
|---|---|---|---|---|---|
| OWNER / ADMIN | Oui | Oui | Toutes les tâches | Oui | Tâche archivée, titre exact requis |
| MEMBER affecté au projet | Oui | Oui | Ses tâches créées ou attribuées | Non | Non |
| VIEWER affecté au projet | Oui | Non | Non | Non | Non |
| Non affecté au projet | Non | Non | Non | Non | Non |

OWNER/ADMIN conservent leur accès automatique aux projets. Les espaces et projets archivés sont en lecture seule. PROJECT_MANAGER n’existe pas actuellement et n’est pas inventé dans le JWT. Les responsables doivent être des membres actifs du projet (ou ses administrateurs), avec une adhésion actuelle au Workspace ; VIEWER n’est pas un responsable éligible.

Chaque requête réévalue les permissions via WorkspaceClient avec le JWT du demandeur. Le projectId et le workspaceId de la route sont vérifiés, puis les taskId/columnId sont recherchés dans ce projet/tableau uniquement. Une ancienne adhésion ne redonne pas accès après départ/réinscription.

Toutes les commandes portent `boardVersion` ; les commandes sur une tâche existante portent aussi `version`. Les commentaires possèdent leur propre version pour leur modification/suppression. Un verrou transactionnel sur le projet sérialise l’initialisation et les changements d’ordre ; @Version détecte les révisions périmées (HTTP 409). Les positions sont recalculées atomiquement. Les contraintes SQL interdisent un tableau principal en double, une colonne d’un autre tableau et un tableau d’un autre projet.

## Contrat REST

Préfixe commun : `/api/workspaces/{workspaceId}/projects/{projectId}/kanban`. Il passe déjà par la route Project Service de la Gateway.

| Méthode | Chemin après le préfixe | Usage |
|---|---|---|
| GET / POST | racine | Charger / initialiser sans doublon |
| PATCH | racine | Renommer : name, boardVersion |
| POST | /columns | Ajouter : name, color (#RRGGBB), completed, boardVersion |
| PATCH | /columns/{columnId} | Modifier les mêmes champs |
| PATCH | /columns/reorder | columnIds (permutation complète), boardVersion |
| DELETE | /columns/{columnId} | boardVersion, targetColumnId si la colonne contient des tâches |
| GET | /tasks | page, size (1–100), search, priority, assignee, due, archived |
| POST | /tasks | Créer une tâche |
| GET / PATCH / DELETE | /tasks/{taskId} | Détail / modification / suppression contrôlée |
| PATCH | /tasks/{taskId}/move | columnId, position, version, boardVersion |
| PATCH | /tasks/{taskId}/assignees | userIds, version, boardVersion (remplace la sélection) |
| PATCH | /tasks/{taskId}/archive ou /restore | version, boardVersion |
| GET / POST | /tasks/{taskId}/comments | Liste paginée / ajout |
| PATCH / DELETE | /tasks/{taskId}/comments/{commentId} | content, version, boardVersion |
| GET | /tasks/{taskId}/activities | Historique paginé, plus récent d’abord |

Les mutations renvoient le tableau à sa nouvelle version. La création renvoie HTTP 201. Suppression de tâche : tâche déjà archivée, OWNER/ADMIN, `confirmation` en query égale au titre exact, et versions dans le corps. Les références de ressources externes ne sont jamais supprimées dans leurs services.

Corps de création/modification de tâche :

```json
{
  "boardVersion": 0,
  "title": "Préparer la livraison",
  "description": "Étapes et critères de validation",
  "columnId": "UUID",
  "priority": "MEDIUM",
  "dueDate": null,
  "assigneeIds": [],
  "labels": []
}
```

Pour modifier, ajouter la version de la tâche. Titre : 200 caractères ; description : 10 000 ; 8 étiquettes de 32 caractères ; 50 responsables au maximum ; 30 colonnes au maximum. `completed` définit une colonne terminée indépendamment de son nom, et l’arrivée de l’échéance ne déplace aucune tâche. Filtres due : ALL, OVERDUE, SOON (3 jours), NONE, DONE.

## Angular

Route : `/workspaces/:workspaceId/projects/:projectId/kanban`, sous ProjectLayout existant. Angular CDK 20.1.4 assure le glisser-déposer des colonnes et des tâches ; les menus offrent aussi le déplacement des colonnes à gauche/droite. Une tâche peut changer de colonne depuis son formulaire.

Les filtres combinent titre, responsable, priorité, échéance, « Mes tâches » et archivage. Le glisser-déposer est désactivé pendant le filtrage pour éviter de réordonner accidentellement des tâches masquées. Une erreur réseau annule l’affichage optimiste ; un conflit recharge le tableau et conserve la saisie du formulaire afin de la réappliquer après vérification.

Les composants réutilisent les couleurs, avatars, icônes Lucide, dialogues et la navigation MeshX. Les dialogues natifs gèrent le focus et Escape. Le tableau défile horizontalement ; le détail reste dans un panneau adapté au mobile. Les ressources liées affichent uniquement leur intégration à venir.

## Notifications

RabbitMQ n’est pas configuré dans les services actuels. Les mutations enregistrent leurs événements réels dans `kanban_outbox`, dans la même transaction que les données. Les destinataires sont les responsables autorisés ; l’auteur de l’action est exclu. Les événements restent en attente tant qu’aucun `KanbanEventPublisher` n’est fourni.

`KanbanOutboxDispatcher.dispatchPending()` est le point de branchement d’un futur worker. L’adaptateur doit attendre la confirmation du broker et utiliser event.id pour la déduplication (livraison au moins une fois). Aucun événement n’est marqué livré en l’absence de broker. TASK_ASSIGNED, TASK_UNASSIGNED, TASK_CREATED, TASK_UPDATED et TASK_COMMENTED sont alimentés par les actions réelles. Un planificateur TASK_DUE_SOON et la distribution finale par Notification Service restent à connecter lorsque cette infrastructure sera disponible.

## Vérification et démarrage

- Backend : `mvn test`.
- Frontend : `npm run test:kanban`, `npm run test:workspaces`, `npm run build`.
- Redémarrer manuellement Project Service dans IntelliJ pour charger les nouvelles classes et appliquer V4. La connexion locale PostgreSQL reste dans application-local.properties, ignoré par Git.
- Conserver Workspace Service, Gateway et le frontend existants. Aucun nouveau port n’est nécessaire.

Les tests API utilisent H2 uniquement pour les tests ; l’application utilise PostgreSQL Supabase. Les tests couvrent les permissions, l’isolation, les affectations multiples, les colonnes, les positions, commentaires, historique, archivage/restauration, suppression contrôlée, conflits et événements. Deux tests supplémentaires vérifient des transactions HTTP indépendantes et une initialisation/modification concurrente.

Vérifications effectuées : 52 tests backend, 43 tests de régression Workspace et 12 tests Angular Kanban réussis ; compilation Angular de production réussie. V4 a été appliquée et validée sur Supabase PostgreSQL. Les contraintes d’unicité, clés étrangères entre projet/tableau/colonne, écritures de tâches, déplacements, responsables, commentaires, historique et Outbox ont été vérifiés dans une transaction annulée. Hibernate a également validé les mappings des entités contre cette base réelle. Aucune donnée de démonstration n’a été conservée. Le frontend sert les nouveaux composants ; aucun navigateur utilisateur ni service permanent supplémentaire n’a été lancé.
