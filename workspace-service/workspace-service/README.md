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

Les variables `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` permettent aussi de configurer le service **en l’absence du fichier local**. `WORKSPACE_LOCAL_CONFIG` permet de spécifier un autre fichier local, prioritaire. Le fichier de ce module est recherché depuis les trois répertoires de lancement du dépôt : la racine `SYNCMESH X`, le projet IntelliJ `SYNCMESH-X` et le dossier Maven `workspace-service/workspace-service`. L’URL par défaut utilise le Session Pooler fourni par l’équipe, avec son utilisateur qualifié ; elle ne dépend plus de l’ancienne adresse directe IPv6.

## API

Port local : **8086**.

| Méthode | Route | Fonction |
| --- | --- | --- |
| POST | `/api/workspace/me` | Créer/synchroniser le profil issu du JWT ; répétition sans doublon |
| GET | `/api/workspace/me` | Lire uniquement son propre profil |
| GET | `/actuator/health` | Santé du service |

L’identité provient exclusivement du `sub` signé, jamais d’un identifiant envoyé dans le corps ou la query string. La réponse contient `id`, `email`, `displayName`, `createdAt`, `updatedAt`, sans mot de passe ni token.

Le frontend appelle POST après la connexion. Il utilise le proxy Angular `/api/** → localhost:8086` en développement. La Gateway expose également `/api/workspace/** → workspace-service` sur le port 8087 ; utiliser son URL dans `frontend/public/app-config.json` pour passer par elle.

## Sécurité

- Signature asymétrique ES256/RS256, clés obtenues via le JWKS Supabase ; rotation des clés prise en charge par Spring Security.
- Validation de l’issuer exact, expiration, audience `authenticated`, rôle `authenticated`, subject UUID ; identités anonymes refusées.
- Authentification stateless par Bearer ; aucun login/password local ni session cookie.
- CORS limité à `FRONTEND_ORIGINS` (par défaut `http://localhost:4200`).
- CSRF désactivé uniquement parce que cette API utilise exclusivement un Bearer explicite, sans cookies d’authentification.
- Le nom affiché est une métadonnée utilisateur, jamais une source de rôle ou permission.

Les appartenances aux espaces, invitations et permissions métier seront implémentées dans les incréments Workspace suivants. Le profil personnel n’accorde aucun rôle propriétaire global.

## Tests

```powershell
.\mvnw.cmd test
```

H2 est limité au scope **test**. Les tests utilisent un schéma `workspace`, les vraies migrations Flyway et de vrais JWT signés face à un serveur JWKS local. Ils ne dépendent pas d’un compte Supabase ni d’un mot de passe réel et ne modifient pas la base distante.

Les appels réels et l’application de la migration dans Supabase nécessitent les paramètres PostgreSQL locaux. La réussite des tests H2 ne vaut pas vérification de la connexion Supabase.
