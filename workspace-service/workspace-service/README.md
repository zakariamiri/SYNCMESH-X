# Workspace Service — identité et profil

Java 21 / Spring Boot 4.1.2. Supabase gère l’inscription, les mots de passe et Google/Facebook/X. Le backend ne reçoit jamais les mots de passe : il vérifie les JWT Supabase et conserve le profil métier dans `workspace.profiles`.

## Architecture MVC et couches

```text
org.sid.workspace_service/
├── controller/   # Contrôleurs REST : réception des requêtes et réponses JSON
├── entity/       # Modèle persistant : entités JPA du schéma workspace
├── service/      # Cas d’usage, règles métier et transactions
├── repository/   # Accès aux données via Spring Data JPA
├── dto/          # Données d’entrée applicatives et réponses d’API
├── mapper/       # Conversion principal authentifié / DTO / modèle
├── config/       # Configuration Spring et sécurité JWT/CORS
└── exception/    # Exceptions applicatives et traduction HTTP centralisée
```

La vue est le frontend Angular, qui consomme les réponses JSON des contrôleurs Spring MVC. Le chemin des appels est `Controller → Service → Repository → Entity`. Le package `entity` porte le modèle persistant de MVC. Les contrôleurs n’accèdent pas directement aux repositories et les entités JPA ne sont pas exposées dans les réponses HTTP. La couche service reçoit une identité applicative, sans dépendre de JWT ni des classes HTTP ; les mappers assurent cette conversion à la frontière du contrôleur.

## Base commune Supabase

Tous les microservices utilisent la même base PostgreSQL. Chaque service possède son schéma. Ce service ne crée que `workspace`, sa table de migrations Flyway et `workspace.profiles`. Aucun accès à `auth.users`, aucune clé service_role, aucune jointure interservices.

1. Dans Supabase, ouvrir **Connect → JDBC**. Utiliser la connexion directe si IPv6 fonctionne ; sinon préférer **Session Pooler**. Le compte du pooler inclut généralement la référence du projet dans son nom : recopier exactement les paramètres fournis.
2. Compléter `application-local.properties` dans ce dossier avec `spring.datasource.url`, `spring.datasource.username` et `spring.datasource.password`. Ce fichier est exclu de Git et n’est pas copié dans le JAR. Ne jamais y mettre la clé publishable à la place du mot de passe PostgreSQL.
3. L’utilisateur SQL doit pouvoir créer/gérer le schéma `workspace`. En production, utiliser un compte limité à ce schéma, avec un rôle de migration séparé si nécessaire. Ne pas exposer `workspace` aux rôles publics via PostgREST.
4. Lancer depuis ce dossier avec un JDK 21 ou supérieur :

```powershell
.\mvnw.cmd spring-boot:run
```

Si Maven global est déjà installé : `mvn spring-boot:run`.

Au démarrage, Flyway applique `V1__workspace_profiles.sql`. Hibernate valide le schéma au lieu de le recréer. Aucune donnée de production n’est effacée automatiquement.

Les variables `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` permettent aussi de configurer le service **en l’absence du fichier local**. `WORKSPACE_LOCAL_CONFIG` permet de spécifier un autre fichier local, prioritaire. Le fichier de ce module est recherché depuis les trois répertoires de lancement du dépôt : la racine `SYNCMESH X`, le projet IntelliJ `SYNCMESH-X` et le dossier Maven `workspace-service/workspace-service`. L’URL par défaut utilise le Transaction Pooler IPv4 sur le port 6543, avec son utilisateur qualifié et `prepareThreshold=0`. Le schéma reste `workspace` dans la même base PostgreSQL Supabase. Les migrations actuelles utilisent des tables qualifiées par schéma et les verrous transactionnels PostgreSQL de Flyway ; ne pas introduire de dépendance à un état de session avec ce mode.

## API

Port local : **8086**.

| Méthode | Route | Fonction |
| --- | --- | --- |
| POST | `/api/workspace/me` | Créer/synchroniser le profil issu du JWT ; répétition sans doublon |
| GET | `/api/workspace/me` | Lire uniquement son propre profil |
| GET | `/actuator/health` | Santé du service |

L’identité provient exclusivement du `sub` signé, jamais d’un identifiant envoyé dans le corps ou la query string. La réponse contient `id`, `email`, `displayName`, `createdAt`, `updatedAt`, sans mot de passe ni token.

Le frontend appelle POST après la connexion. Son proxy transmet `/api/**` à la Gateway sur `8087`,
qui route `/api/workspace/**` et `/api/workspaces/**` vers ce service sur `8086`.

## Sécurité

- Signature asymétrique ES256/RS256, clés obtenues via le JWKS Supabase ; rotation des clés prise en charge par Spring Security.
- Validation de l’issuer exact, expiration, audience `authenticated`, rôle `authenticated`, subject UUID ; identités anonymes refusées.
- Authentification stateless par Bearer ; aucun login/password local ni session cookie.
- CORS limité à `FRONTEND_ORIGINS` (par défaut `http://localhost:4200`).
- CSRF désactivé uniquement parce que cette API utilise exclusivement un Bearer explicite, sans cookies d’authentification.
- Le nom affiché est une métadonnée utilisateur, jamais une source de rôle ou permission.

Le profil personnel n’accorde aucun rôle propriétaire global. Un rôle appartient à une adhésion dans un espace précis.

## Gestion des espaces

La migration `V2__workspace_management.sql` ajoute `workspaces`, `memberships` et `invitations`
dans le schéma `workspace` de la base commune. Elle sera appliquée au prochain démarrage du service.

| Méthode | Route | Fonction |
| --- | --- | --- |
| GET / POST | `/api/workspaces` | Liste de ses espaces / création comme propriétaire |
| GET / PUT / DELETE | `/api/workspaces/{id}` | Consultation / modification versionnée / suppression avec `confirmationName` |
| POST | `/api/workspaces/{id}/archive` ou `/restore` | Archivage réversible, propriétaire uniquement |
| POST | `/api/workspaces/{id}/leave` | Quitter, sauf propriétaire |
| GET | `/api/workspaces/{id}/members` | Membres de l’espace |
| PATCH / DELETE | `/api/workspaces/{id}/members/{userId}/role` / `/members/{userId}` | Rôle / retrait d’un membre |
| GET / POST | `/api/workspaces/{id}/invitations` | Invitations en attente / nouvelle invitation |
| DELETE | `/api/workspaces/{id}/invitations/{invitationId}` | Annuler une invitation |
| GET | `/api/workspaces/invitations` | Invitations de l’adresse email signée du compte connecté |
| POST | `/api/workspaces/invitations/{id}/accept` ou `/decline` | Accepter / décliner |

OWNER gère l’espace et ses administrateurs. ADMIN gère les informations, les membres et lecteurs,
mais ne peut ni promouvoir un administrateur, ni modifier le propriétaire, ni archiver/supprimer l’espace.
MEMBER et VIEWER consultent les informations et peuvent quitter l’espace. Le propriétaire ne peut pas
quitter son espace ni être retiré. Les espaces archivés restent consultables ; leur modification nécessite une restauration.

Les mutations sont sérialisées par espace ; la modification générale exige la `version` reçue à la lecture.
L’acceptation d’une invitation exige l’adresse email issue du JWT, une invitation encore en attente et non expirée.
Les invitations durent 7 jours et apparaissent dans l’application ; aucun transport email n’est configuré dans cet incrément.

## Tests

```powershell
.\mvnw.cmd test
```

H2 est limité au scope **test**. Les tests utilisent un schéma `workspace`, les vraies migrations Flyway et de vrais JWT signés face à un serveur JWKS local. Ils ne dépendent pas d’un compte Supabase ni d’un mot de passe réel et ne modifient pas la base distante.

Les appels réels et l’application de la migration dans Supabase nécessitent les paramètres PostgreSQL locaux. La réussite des tests H2 ne vaut pas vérification de la connexion Supabase.

## Saturation des connexions Supabase

L’erreur `EMAXCONNSESSION ... pool_size: 15` signifie que le Session Pooler (port 5432) a atteint sa limite. Workspace utilise le Transaction Pooler (6543) avec `prepareThreshold=0`, conformément au réglage JDBC Supabase. Le pool Hikari reste limité à 2 connexions, sans connexion inactive minimale, et libère les connexions inutilisées après environ 30 à 60 secondes. Aucun réglage ne termine les sessions des autres applications.

Après modification, relancer Workspace depuis IntelliJ : les changements de propriétés ne reconfigurent pas une instance déjà lancée. Le fichier `application-local.properties` a priorité sur l’URL par défaut.


Le contrat interne de permissions pour Project Service inclut joinedAt (date de l’adhésion courante). Il permet de révoquer les anciennes affectations lorsqu’un membre quitte puis rejoint à nouveau un espace. L’annuaire existant /api/workspaces/{id}/members reste la source des personnes ayant accepté leur invitation ; Project Service conserve uniquement ses propres affectations.


La migration V3__profile_avatar.sql ajoute avatar_url au profil, dans le schéma workspace. La synchronisation du profil extrait avatar_url/picture des métadonnées du JWT vérifié ; seules les URL HTTPS sans identifiants intégrés et de longueur maximale 2048 sont conservées. La photo est incluse dans les réponses de profil et de membres. Aucun appel à Gmail ni nouvelle permission OAuth ne sont nécessaires.

Lorsque Google est lié à un compte créé par email, sa photo peut se trouver uniquement dans identity_data. Le frontend transmet alors cette photo publique dans le corps facultatif de POST /api/workspace/me : {"avatarUrl":"https://…"} ; l’identifiant du profil reste exclusivement celui du JWT. Une synchronisation sans photo conserve la photo enregistrée, même avec un ancien jeton. Le corps reste facultatif et les anciens clients restent compatibles. Les photos Google déjà liées ont été rapprochées des profils existants par leur userId, sans modifier les identités Supabase.
