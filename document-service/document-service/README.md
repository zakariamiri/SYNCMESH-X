# Document Service · SyncMesh X

Document Service gère les documents d’un espace et leur rattachement facultatif à un projet. L’éditeur Angular conserve sa navigation, son identité visuelle et les brouillons locaux. Dans un espace, le tableau de bord affiche également les documents partagés, leur recherche et les favoris personnels.

## Exécuter localement

1. Sur la base PostgreSQL Supabase, appliquer dans l’ordre les scripts V1 à V6 du dossier `src/main/resources/db/migration`. Le module n’exécute pas les migrations au démarrage. Le rôle JDBC doit avoir accès aux tables privées et l’application contrôle chaque opération avant de l’autoriser.
2. Configurer `SUPABASE_DOCUMENT_JDBC_URL`, `SUPABASE_DOCUMENT_DB_USER` et `SUPABASE_DOCUMENT_DB_PASSWORD` dans l’environnement du serveur. En cas de changement de projet Supabase, renseigner aussi `SUPABASE_JWT_ISSUER` et `SUPABASE_JWKS_URI`.
3. Démarrer Workspace Service et Project Service. Les URL locales par défaut sont `http://localhost:8086` et `http://localhost:8085`. Les variables `WORKSPACE_SERVICE_URL` et `PROJECT_SERVICE_URL` permettent de les remplacer.
4. Lancer `mvnw.cmd spring-boot:run` et redémarrer Angular pour charger le proxy. Depuis un espace ou un projet, ouvrir **Documents**. **Créer dans l’espace** envoie le titre et le contenu saisis. Cliquer ensuite sur le document pour l’ouvrir dans l’éditeur.

## Accès et historique

- Les JWT Supabase restent des jetons utilisateurs. Document Service transmet le jeton aux contrats de Workspace Service et Project Service et refuse l’action si les droits ne sont pas disponibles.
- Les propriétaires et administrateurs peuvent limiter les droits d’un membre sur un document. La lecture seule et le retrait d’accès réduisent les droits de l’espace, sans accorder de droits sur un projet. Un lien de partage conserve ces contrôles.
- Chaque changement du titre ou du contenu conserve l’état précédent. Restaurer une ancienne version conserve également l’état qu’elle remplace. Les écritures de l’éditeur transmettent la version lue pour détecter les changements concurrents.
- Les réponses et la résolution s’appliquent aux fils de commentaires du document. Les favoris sont personnels.

Pour activer Swagger en développement, définir `DOCUMENT_SWAGGER_ENABLED=true`, puis ouvrir `http://localhost:8081/swagger-ui.html`. Le bouton **Authorize** accepte un jeton JWT Supabase d’utilisateur.

Dans Angular, **Ouvrir l’éditeur** mène à la page du document dans le projet ou l’espace courant. Le détail du document renvoie `canEdit`, calculé à partir des droits de l’utilisateur et des restrictions du document. Le serveur vérifie à nouveau les droits lors de chaque écriture.

## Stockage et collaboration

File Service possède les API de dépôt, téléchargement et corbeille, avec une séparation entre fichiers personnels et fichiers de projet. Son implémentation actuelle utilise encore le client MinIO et n’expose pas d’URL signée. Pour transférer les fichiers vers Supabase Storage sans dupliquer le stockage, faire évoluer ou valider ce contrat dans File Service. Une cible S3 compatible doit être testée avec les opérations de corbeille et de purge, notamment la vérification du versionnement. Les clés de stockage sont destinées au serveur.

La V1 de ce module conserve le stockage des images dans les brouillons locaux. Les images des documents partagés attendent le raccordement du stockage privé. Le contrat à ajouter doit autoriser le dépôt et la lecture par document et permettre le nettoyage d’un objet si la transaction des métadonnées échoue.

Dans l’éditeur Yjs, IndexedDB conserve les modifications locales par compte et par document. Quand l’éditeur est connecté, le serveur WebSocket fusionne chaque lot et appelle `PATCH /api/documents/{id}/collaboration` avec le jeton de l’utilisateur, la version lue, le contenu fusionné et les changements de texte. Document Service attribue ces changements à l’utilisateur authentifié et enregistre le contenu, l’état précédent et les entrées d’historique dans la même transaction PostgreSQL. Le WebSocket confirme le lot après cette écriture.

Appliquer `V6__document_collaboration_history.sql` après V5 avant de démarrer les nouvelles versions de Document Service et du WebSocket. Si le service utilise un rôle JDBC distinct du propriétaire des tables, ce rôle doit pouvoir lire et insérer dans la table V6 et utiliser sa séquence d’identité conformément aux règles RLS du projet. À l’ouverture, `GET /api/documents/{id}/collaboration/changes` fournit les 100 derniers changements du document accessible à l’utilisateur. Les anciennes entrées restent consultables tant que le fichier local du serveur est disponible. V6 crée la table des nouvelles entrées.

Après une coupure, l’éditeur renvoie automatiquement les modifications conservées dès la reconnexion, y compris après la réouverture du document. Une requête répétée pour un contenu déjà enregistré ne crée aucune révision supplémentaire. Le bouton **Enregistrer dans l’espace** reste disponible pour demander une sauvegarde immédiate.

## Vérification

Les tests ciblés `DocumentCreationAccessTest` et `RemoteWorkspaceAccessCheckerTest` s’exécutent sans connexion à la base partagée. Le test `DocumentPostgresIntegrationTest` nécessite une base PostgreSQL de test dédiée, migrée avec les scripts V1 à V6. Il s’active avec `DOCUMENT_IT_JDBC_URL`, `DOCUMENT_IT_DB_USER` et `DOCUMENT_IT_DB_PASSWORD` et annule ses écritures en fin de test.

## Docker

Depuis le dossier contenant le `Dockerfile`, construire l’image avec `docker build -t syncmesh-document-service .`. Injecter la configuration serveur à l’exécution, par exemple avec `docker run --rm --env-file document-service.env -p 8081:8081 syncmesh-document-service`. Utiliser le DNS du réseau Docker pour joindre les services en conteneurs, ou `host.docker.internal` s’ils tournent sur l’hôte Docker Desktop. Garder le fichier d’environnement hors de Git.
