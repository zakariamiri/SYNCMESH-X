# Diagrammes métier — SyncMesh X

Ces diagrammes sont dérivés de l'architecture fournie : espace de travail, documents et collaboration CRDT, projets/Kanban, fichiers, réunions, notifications et assistance IA. Le domaine réunion inclut également des connexions OAuth 2.0 à Microsoft Teams, Google Meet et Zoom, ainsi que l'import de réunions ou d'enregistrements.

- [Diagramme de classes](class-diagram.puml) : modèle métier logique. Les packages indiquent le microservice propriétaire ; les liens inter-services correspondent à des références UUID ou des événements, et non à des relations JPA distribuées.
- [Diagramme de cas d'utilisation](use-case-diagram.puml) : acteurs et fonctionnalités visibles côté produit.
- [Diagramme de composants](component-diagram.puml) : interactions entre le client, les microservices et l'infrastructure.
- [Diagramme de séquence — compte rendu](meeting-minutes-sequence.puml) : traitement asynchrone d'un enregistrement jusqu'à la notification.
- [Diagramme de séquence — coédition](document-collaboration-sequence.puml) : propagation et sauvegarde d'une modification collaborative.
- [Diagramme de séquence — attribution de tâche](task-assignment-sequence.puml) : création, événement métier et notification.
- [Diagramme de séquence — Kanban et tâche](kanban-task-management-sequence.puml) : création, déplacement et mise à jour d'une tâche.
- [Diagramme de séquence — fournisseur de réunion](meeting-provider-import-sequence.puml) : connexion OAuth 2.0 et import depuis Teams, Meet ou Zoom.
- [Diagramme de séquence — upload de fichier](file-upload-sequence.puml) : validation, stockage MinIO et notification de partage.
- [Diagramme de déploiement](deployment-diagram.puml) : vue simplifiée des nœuds d'exécution et des dépendances externes.

Les fichiers sont au format PlantUML afin de rester éditables. Pour les générer localement, ouvrez-les avec l'extension PlantUML de votre IDE ou utilisez un serveur/CLI PlantUML.
