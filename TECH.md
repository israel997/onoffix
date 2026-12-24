# Référence technique — OOffix

Fichier vivant : design system, commandes, hébergement et workflow. À compléter au fur et à mesure qu'on ajoute des choses.

---

## 0. Fonctionnalités actuellement disponibles

### Comptes & authentification
- **Inscription avec vérification obligatoire par code (OTP)** : le formulaire d'inscription crée le compte + l'organisation mais **ne connecte pas** l'utilisateur — un code à 6 chiffres est envoyé par email (`EmailVerificationToken`, expire en 10 min), et `/verify-otp` doit être validé avant qu'une session ne soit ouverte. Objectif : empêcher la création de comptes avec des adresses email invalides/non possédées. Bouton "Resend code" avec cooldown de 60s.
- **Connexion** (`/login`) : si le compte n'est pas encore vérifié, `login()` refuse et redirige automatiquement vers `/verify-otp` (avec renvoi auto d'un code). JWT access 15 min + refresh 7 jours.
- **Sign in with Google** (OAuth) : flux redirect-based (`/auth/google` → Google → `/auth/google/callback`). Premier login = création auto de compte + organisation + Organizer personnel ; email considéré vérifié d'office (pas d'OTP, Google a déjà prouvé la possession de l'adresse).
- **Comptes invités** (via lien d'invitation) : idem, pas d'OTP requis — cliquer le lien envoyé à l'adresse invitée constitue déjà une preuve de possession.
- Mot de passe oublié / réinitialisation par email (réponse toujours silencieuse pour ne pas révéler si un email est enregistré).
- Champ mot de passe avec bouton afficher/masquer sur tous les formulaires auth.
- **Multi-organisation** : un même compte (email) peut appartenir à plusieurs organisations ; sélection de l'organisation au login si ambigu, bascule (`switch-organisation`) et création d'une organisation supplémentaire (limite 2 possédées) depuis un compte existant.
- **Modération de compte** (voir Panneau admin) : `banned` bloque toute connexion immédiatement (vérifié à chaque requête, même sur un token déjà émis) ; `restricted` limite le compte aux requêtes de lecture (GET) uniquement.

### Organisation & membres
- Page organisation (nom, logo).
- Créer une nouvelle organisation depuis un compte existant.
- **Liste des membres** avec rôles (Admin / Membre).
- **Inviter un membre avec un rôle choisi à l'invitation** (Admin ou Membre) : rattachement immédiat si un compte existe déjà pour cet email (avec le rôle choisi), sinon email d'invitation avec deux boutons — **Accept** (bleu, mène à `/accept-invite` : définir un mot de passe puis rejoindre) et **Decline** (rouge, mène à `/decline-invite` : supprime l'invitation). Expire après 7 jours.
- Annuler une invitation en attente (action côté organisation, différente du Decline côté invité).
- Changer le rôle d'un membre à tout moment (réservé au propriétaire de l'organisation), retirer un membre.
- Stats organisation : nombre de membres, nombre de tâches.

### Bureaux (offices)
- Créer / modifier / supprimer un bureau (limite : 10 par organisation), réordonner.
- **Ajout de membre à un bureau soumis à consentement** : un manager qui ajoute un collaborateur crée une `BureauInvitation` en attente (pas d'accès immédiat) — la personne reçoit un email + une notification in-app, et voit l'invitation sur `/offices` avec **Accept**/**Decline**. L'adhésion réelle (`UserBureau`) n'est créée qu'à l'acceptation. Le manager voit les invitations en attente dans la liste des membres du bureau (badge orange "Pending") et peut les annuler.
- Rôle par bureau (Manager / Collaborateur), changeable à tout moment par un manager.
- Paramètres du bureau : heure de déclaration quotidienne, délai de relance, visibilité du classement de fiabilité, couleur, photo.
- Chat d'équipe par bureau (temps réel, WebSocket, pièces jointes).

### Organizer (brain dump → tâches)
- Un Organizer personnel (privé, par utilisateur) + un Organizer par bureau.
- **Subjects** : plusieurs fils de discussion nommés par Organizer, chacun avec son propre chat et sa propre génération de tâches.
- Génération de tâches par IA (Google Gemini) : **chaque message déclenche son propre traitement**, quasi immédiatement (job BullMQ par message, pas d'accumulation ni de poll fixe) — un échec IA sur un message ne fait perdre que celui-là, pas tout un batch (retry automatique en plus, cf. §3).
- Ajout manuel d'une tâche dans un Organizer (sans passer par l'IA).
- **Plan structuré via IA** : à partir d'un Subject, l'IA suggère `{projetNom, tâches priorisées}` — aperçu affiché côté client, rien n'est persisté tant que l'utilisateur n'a pas explicitement validé la conversion (`/plan/convertir`), qui crée un **vrai Projet** + ses tâches.

### Tâches
- Cycle de vie : à faire → acceptée → en cours → déclarée → validée / à revoir.
- **Santé** (`sante`) : Normal / À surveiller / À risque / Bloquée — distincte du statut, reflète le risque.
- **Priorité** : Basse / Normale / Haute / Urgente.
- **Blocages** : type (tâche/personne/décision/client/ressource/externe) + cause + responsable ; ouvrir un blocage passe automatiquement la santé à Bloquée, le résoudre repasse la santé à Normal quand plus aucun blocage n'est actif.
- **Chronomètre** par tâche et par utilisateur (start/stop), alimente le temps réellement passé.
- Assignation / **réassignation** d'une tâche à un autre membre du bureau (manager).
- Modale de détail (santé, priorité, blocages, chrono, tag Subject d'origine), suppression (admin pour les tâches de bureau).
- "Mes tâches" : toutes les tâches assignées à l'utilisateur, tous bureaux + Organizer personnel confondus.

### Projets (réels) & Rapport de projet
- Un **vrai Projet** naît de la conversion d'un plan Organizer (pas de création manuelle dans l'UI actuellement). Liste consultable depuis l'onglet **Projects** d'un bureau.
- Stats projet : progression, temps prévu vs réel, tâches en retard, blocages, risques.
- **Rapport de projet complet** (`/offices/:id/projects/:projetId`) :
  - **Synthèse exécutive** : progression, tâches terminées/en retard, écart de temps (réel − estimé).
  - **Comparatif prévu vs réel** : dates de début/fin planifiées vs constatées, durée, écart en jours.
  - **Timeline rejouable, jour par jour** : reconstituée en rejouant chronologiquement les événements de tâches (créée/démarrée/déclarée/validée) et de blocages (ouvert/résolu) ; contrôle Play/Pause/Prev/Next + curseur, chaque événement est cliquable.
  - **Évolution quotidienne de l'équipe** : dérivée du même replay (tâches validées/démarrées cumulées, blocages actifs, jour par jour).
  - **Contribution par membre** : tâches assignées/terminées, temps loggé, blocages rencontrés.
  - **Blocages & dépendances** : historique complet (actifs et résolus) avec durée.
  - **Analyse narrative générée par IA** + **bilan** (points positifs / points à améliorer / recommandations) — best-effort, jamais bloquant si l'IA est indisponible.

### Alertes & dashboard
- **Détection automatique des tâches à risque** : santé À risque/Bloquée, blocage actif, échéance dépassée ou dans les 3 prochains jours. Portée : mes tâches + celles des bureaux que je manage (tout l'org pour un admin).
- Le **dashboard** sépare "Needs your attention" (liste avec badges de raison) de "tout va bien" (compteur "X tasks on track"), avec actions rapides par tâche : **View** (aller à la tâche), **Contact** (mailto vers l'assigné), **Reassign** (managers, sélecteur inline).

### Rituel quotidien (déclaration de progression)
- Vue "Aujourd'hui" : tâches du jour à déclarer (faites / pas faites).
- Déclaration de la journée par le collaborateur, notification aux managers/admins.
- Validation par le manager (OK / litige) le lendemain.
- Score de fiabilité par membre (calculé à partir des déclarations validées).
- **Daily Team Brief** par bureau : synthèse quotidienne (terminé/en cours/bloqué/à risque, blocages actifs, % de rituel complété) — remplace une partie du DSM traditionnel.

### Statistiques (3 niveaux)
- **Individuel** : tâches assignées/validées/à revoir, heures travaillées, taux de déclaration à temps, blocages rencontrés, respect des délais.
- **Équipe (bureau)** : progression, charge (membres actifs), tâches bloquées, respect des délais.
- **Organisation** : nombre de membres, nombre de tâches.
- Tout calculé en direct depuis Prisma (pas de table de snapshot/cache).

### Notifications
- Liste des notifications, compteur non-lues, marquer comme lue(s)/toutes lues.
- Types : assignation, acceptation, rappel de déclaration, relance de retard, validation à faire, tâche validée/à revoir, résumé quotidien, rapport hebdomadaire, invitation à un bureau.

### Panneau admin (super admin)
- Réservé au(x) email(s) listé(s) dans `SUPER_ADMIN_EMAILS` (défaut : `israellawani.pro@gmail.com`), protégé côté serveur (`SuperAdminGuard`) — pas seulement caché côté UI.
- **Organisations** : liste (propriétaire, nb membres, date de création), suppression (cascade + nettoyage des comptes devenus orphelins).
- **Membres** (tableau, toutes organisations confondues) : nom, email, organisation, rôle, date d'inscription, **pays auto-détecté via géolocalisation IP** à l'inscription (best-effort, jamais bloquant), statut (Active/Banned/Restricted).
- Actions : **promouvoir admin**, **restreindre** (lecture seule) / lever la restriction, **supprimer le compte** définitivement (cascade sur toutes ses adhésions). Actions destructrices confirmées par une modale simple (pas de mot de passe pour l'instant — retiré temporairement, à réintroduire plus tard).

### Chat
- Chat d'équipe par bureau, temps réel (WebSocket), envoi de fichiers.

### Profil & paramètres
- Modifier son profil (nom, poste, bio, photo).
- Paramètres de l'organisation (Admin).

### Polish / UX
- Toasts et modales de confirmation (remplacent `window.confirm`).
- Pages d'erreur stylées (404, 500).
- Animations d'entrée sobres (modales, toasts, menus), respectent `prefers-reduced-motion`.
- Images compressées (palette PNG) pour un chargement plus rapide.
- CORS multi-origine (`ALLOWED_ORIGINS`) pour supporter plusieurs domaines pendant une transition.

### Landing page publique
- Page marketing (`/`) avec démo visuelle du produit, comparatif, étapes, CTA.

---

## 1. Design system (apps/web)

### 1.1 Polices

| Usage | Police | Variable CSS | Où |
|---|---|---|---|
| App (dashboard, formulaires, etc.) | **Geist** | `--font-geist-sans` | `app/layout.tsx` |
| App — monospace | **Geist Mono** | `--font-geist-mono` | `app/layout.tsx` |
| Landing page — titres (h1/h2/h3) | **Space Grotesk** | `--font-display-src` → `--font-display` | `app/page.tsx` + `landing.css` |
| Landing page — corps de texte | **IBM Plex Sans** | `--font-body-src` → `--font-body` | `app/page.tsx` + `landing.css` |
| Landing page — mono (badges, labels, chiffres) | **IBM Plex Mono** | `--font-mono-src` → `--font-mono` | `app/page.tsx` + `landing.css` |

Toutes chargées via `next/font/google`. La landing page (`/`) a son propre système de polices, séparé du reste de l'app.

### 1.2 Couleurs — app (globals.css)

```
--background:        #eef0f6
--foreground:        #0a1440

--brand-navy:         #0a1440
--brand-navy-light:   #16225c
--brand-blue:         #0b63f6
--brand-blue-dark:    #0030a0
--brand-blue-light:   #eaf1ff

--surface:            #ffffff
--surface-muted:      #f2f4f8
--border:             #e3e7f0
--muted-foreground:   #5b6178

--status-todo:        #8a8fa3
--status-declared:    #d97706
--status-validated:   #16a34a
--status-review:      #dc2626
```

Exposées comme classes Tailwind (`bg-brand-blue`, `text-status-review`, etc.) via `@theme inline` dans `globals.css`.

### 1.3 Couleurs — landing page (landing.css, scope `.landing`)

```
--ink:            #0b1b3f   (texte principal)
--ink-2:          #16264d
--blue:           #2e5cff   (accent landing — différent de --brand-blue de l'app)
--blue-light:     #5b9bff
--lp-bg:          #f6f8fe
--lp-surface:     #ffffff
--slate:          #5b6478   (texte secondaire)
--slate-soft:     #8891a6   (texte tertiaire / labels)
--lp-line:        #e3e8f7   (bordures)
--success:        #17a05b
--success-bg:     #e8f7ef
--amber:          #e8a23d
--amber-bg:       #fbf1e2
```

⚠️ La landing page a sa **propre palette bleue** (`--blue: #2e5cff`), légèrement différente du `--brand-blue: #0b63f6` de l'app. Attention si on veut harmoniser.

### 1.4 Composants UI (apps/web/src/components/ui)

- **Button** (`button.tsx`) : variants `primary | secondary | ghost | danger`, tailles `sm | default | lg`. `rounded-lg`, transitions sur hover.
- **Badge** (`badge.tsx`) : tones `neutral | declared | validated | review | brand`, toujours `rounded-full`, `text-xs font-semibold`.
- **Card** (`card.tsx`) : `rounded-2xl border border-border bg-surface p-6 shadow-sm`. Sous-composants `CardHeader`, `CardTitle` (`text-lg font-bold`), `CardDescription` (`text-sm text-muted-foreground`).
- **Input / Label / Breadcrumbs** : voir fichiers correspondants, mêmes conventions (`border-border`, `rounded-lg`, focus ring `brand-blue/20`).

### 1.5 Conventions d'espacement / style

- Rayons : `rounded-lg` (boutons/inputs), `rounded-2xl` (cards), `rounded-full` (badges/pills landing).
- Landing : boutons en pills (`border-radius: 99px`), sections `padding: 100px 0`, container `max-width: 1180px` (`.wrap`).
- Ombres : `shadow-sm` (cards app), ombres portées plus marquées sur la landing (`0 24px 60px -30px rgba(11,27,63,.35)`).
- Titres landing en `clamp()` pour être responsive (ex. hero h1 : `clamp(38px, 4.6vw, 60px)`).

---

## 2. Commandes

### 2.1 Dev local

```bash
docker compose up -d              # Postgres (port 5434) + Redis (port 6379)
pnpm dev:api                      # API NestJS sur :3001 (nest start --watch)
pnpm dev:web                      # Web Next.js sur :3000
```

### 2.2 Build / qualité (racine, tourne sur les deux apps via pnpm -r)

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm format                       # prettier --write sur tout le repo
```

### 2.3 Base de données (apps/api)

```bash
pnpm --filter @onoffix/api prisma:generate   # régénère le client Prisma
pnpm --filter @onoffix/api prisma:migrate    # migration dev (crée + applique, interactif)
pnpm --filter @onoffix/api prisma:deploy     # applique les migrations existantes (prod/CI)
pnpm --filter @onoffix/api prisma:seed
```

### 2.4 Git / commit

- Hook **husky pre-commit** : lance lint + typecheck sur tout le monorepo (~2-4 min). Toujours committer avec un timeout long / en arrière-plan.
- Format de message de commit type : `feat: ...` / `fix: ...` / `style: ...`. **Pas de trailer `Co-Authored-By`** (retiré à la demande). Commits groupés par liste de tâches, push une seule fois à la fin plutôt qu'après chaque sous-tâche.
- Le hook applique aussi `prettier --fix` automatiquement → il arrive qu'un second commit `style: prettier formatting` soit nécessaire juste après si le hook a reformaté des fichiers post-staging.

---

## 3. Hébergement & services externes

| Service | Rôle | Notes |
|---|---|---|
| **Railway** | Héberge l'API NestJS + PostgreSQL + Redis (prod) | Déploiement auto sur push vers `main`. Start command lance `prisma migrate deploy` avant `node dist/main`. |
| **Vercel** | Héberge le frontend Next.js (prod), domaine `ooffix.site` | Déploiement auto sur push vers `main`. Root directory : `apps/web`. Env `NEXT_PUBLIC_API_URL` pointant vers l'API Railway. |
| **Cloudflare R2** | Stockage des fichiers (pièces jointes chat, logos) | S3-compatible, via `@aws-sdk/client-s3`. Variables encore nommées `SPACES_*` dans le code (héritage du nom "DigitalOcean Spaces" d'origine) mais pointent vers R2 en prod. |
| **Resend** | Envoi des emails transactionnels (OTP, invitations, reset password) | API HTTPS (`RESEND_API_KEY`) via `fetch` brut (pas de SDK), pas de SMTP — Railway bloque les ports SMTP sortants. Domaine `ooffix.site` vérifié. Remplace Brevo (lui-même un remplacement d'un essai SMTP Gmail initial). |
| **Google AI (Gemini)** | Classification des messages Organizer en tâches, plan structuré, analyse narrative des rapports de projet | Modèle configurable via `GOOGLE_AI_MODEL` (actuellement `gemini-flash-latest`). Toutes les méthodes sont best-effort : ne lèvent jamais, retournent un résultat vide/`null` si la clé est absente ou l'appel échoue. |
| **Google Cloud (OAuth)** | Sign in with Google | `passport-google-oauth20`, flux redirect. |
| **ip-api.com** | Géolocalisation IP → pays, à l'inscription (panneau admin) | Appel best-effort, jamais bloquant. |

URL prod actuelles :
- Web : `https://ooffix.site`
- API : `https://onoffix-production.up.railway.app`

---

## 4. Variables d'environnement (voir `.env.example`)

```
PORT, DATABASE_URL, REDIS_HOST/REDIS_PORT (ou REDIS_URL en prod)
JWT_ACCESS_SECRET, JWT_ACCESS_EXPIRES_IN, JWT_REFRESH_SECRET, JWT_REFRESH_EXPIRES_IN
FRONTEND_URL
ALLOWED_ORIGINS                   # CORS multi-domaine, séparés par des virgules ; repli sur FRONTEND_URL
RESEND_API_KEY, EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME
GOOGLE_AI_API_KEY, GOOGLE_AI_MODEL
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL   # Sign in with Google
SUPER_ADMIN_EMAILS                # emails autorisés sur /admin, séparés par des virgules
ORGANIZER_DEBOUNCE_SECONDS        # délai avant classification IA après le dernier message (défaut 30s)
SPACES_ENDPOINT, SPACES_REGION, SPACES_BUCKET, SPACES_KEY, SPACES_SECRET, SPACES_PUBLIC_URL
NEXT_PUBLIC_API_URL               # côté web
```

---

## 5. Workflow de développement d'une fonctionnalité

Le déroulé suivi pour chaque nouvelle fonctionnalité de ce projet :

1. **Cadrage** — si la fonctionnalité implique un choix de design/architecture (ex. modèle de données, découpage), on en discute et on valide l'approche avant de coder. Sinon, on part direct à l'implémentation.
2. **Schéma d'abord** — si la feature touche la base : modifier `schema.prisma`, générer la migration (`prisma migrate dev` en local), l'appliquer, régénérer le client.
3. **Backend** — implémenter service(s) + controller(s) + DTOs. Toujours **tester via `curl` en local avant de toucher au frontend** (register/login de test, appeler les nouveaux endpoints, vérifier les réponses et les cas d'erreur/permissions).
4. **Frontend** — implémenter les pages/composants, en consommant les endpoints déjà validés.
5. **Vérification** — `pnpm typecheck` sur les deux apps (une seule fois à la fin, pas à chaque fichier). Test end-to-end local si la feature a une partie asynchrone (queue, IA, email...).
6. **Commit + push** — `git commit` puis `git push origin main` (le hook husky prend 2-4 min, toujours en arrière-plan). Un second commit `style: prettier formatting` arrive parfois si le hook reformate après coup.
7. **Déploiement auto** — push sur `main` déclenche Railway (API, avec `prisma migrate deploy`) et Vercel (web) automatiquement. Pas de branche de staging à ce stade.
8. **Vérification en prod** — smoke test rapide (`curl` ou test réel via l'UI) sur la fonctionnalité déployée, pas juste "ça build".

Autres conventions :
- **Monorepo pnpm** : `apps/api` (NestJS) + `apps/web` (Next.js), gérés ensemble via `pnpm-workspace.yaml`.
- **Migrations Prisma** : jamais de modification manuelle de la base — tout passe par `schema.prisma` + une migration versionnée.
- **Env locale vs prod** : `.env.example` est la seule source commitée ; les vraies valeurs vivent dans `apps/api/.env` (local, gitignore) et dans les variables Railway/Vercel (prod).

---

## 6. À compléter au fil de l'eau

- [ ] Design tokens supplémentaires si on introduit un dark mode.
- [x] Rotation des secrets prod (JWT, Google AI, R2) faite le 2026-12-22. Reste à tester la nouvelle clé Gemini en prod.
- [ ] Réintroduire une confirmation par mot de passe avant Ban/Delete dans le panneau admin (retirée temporairement à la demande).
- [ ] Pas de création manuelle de Projet dans l'UI — un vrai Projet naît uniquement de la conversion d'un plan Organizer.
- [ ] Barre de recherche globale sur l'app connectée : icône dans la Topbar, style Cmd+K (champ + résultats groupés au fil de la frappe, dès 2 caractères). Périmètre v1 : tâches (titre), offices, membres, subjects du BrainDumper — chat exclu pour l'instant (portée et confidentialité plus lourdes). Un seul endpoint API interrogeant les 4 types, respectant les mêmes règles d'accès que le reste (Collaborator scoping par bureau, Authority org-wide).

## 7. Connecteur Claude (OOffix dans Claude)

Décidé le 2026-12-21. Objectif : tout utilisateur d'OOffix peut connecter son compte à Claude et gérer son travail depuis Claude (serveur MCP distant + connexion OAuth). On suit cette liste dans l'ordre et on coche au fur et à mesure.

Ordre : 1.1 et 1.2 d'abord, puis parties 2, 3 et 4 ensemble, puis 5 et 6, puis 7. Le pop-up n'est activé qu'après la bêta.

### 7.1 Préparation

- [x] **1.1 Sécuriser la prod** : changer les secrets JWT, Google AI et R2 (tout le monde devra se reconnecter une fois).
- [x] **1.2 Écrire à Anthropic** : mail envoyé le 2026-12-22 à marketing@anthropic.com. Réponse auto : le nom « Claude » en texte simple est autorisé s'il ne suggère ni sponsoring, ni soutien, ni affiliation ; logo et éléments de marque seulement avec accord écrit (Trademark Guidelines : anthropic.com/legal/trademark-guidelines). En attendant la réponse humaine : « Connect OOffix to Claude », sans logo, sans « Claude × OOffix ».
- [x] **1.3 Politique de confidentialité** : `/privacy` et `/fr/privacy`, lien dans le pied de page, section Claude incluse. Bouton « Delete my account » ajouté dans Profil (mot de passe + nom de l'organisation ; supprime aussi les organisations possédées). À compléter :
  - [ ] Créer `contact@ooffix.site` (renvoi vers le Gmail) : c'est l'adresse publiée dans la politique.
  - [ ] Passer la clé Gemini sur l'offre payante (la politique l'affirme déjà).
  - [x] Pas de `DEEPSEEK_API_KEY` sur Railway (vérifié le 2026-12-22). Si on l'active un jour : ajouter DeepSeek à la politique et prévenir les utilisateurs.
  - [ ] Nom de l'éditeur (personne ou société) et pays dans la politique.
  - [ ] Effacer les fichiers R2 d'un compte supprimé (aujourd'hui seules les lignes en base partent).

### 7.2 Connexion des comptes

- [x] **2.1 Connexion OAuth** : l'utilisateur ajoute OOffix dans Claude, se connecte avec son compte, puis autorise. OAuth 2.1 : découverte (`/.well-known/oauth-protected-resource` et `oauth-authorization-server`), enregistrement dynamique (`POST /oauth/register`, seules les URL de retour claude.ai/claude.com et localhost sont acceptées), PKCE S256 obligatoire, `POST /oauth/token`.
- [x] **2.2 Page d'autorisation** : `/oauth/authorize` (web). Si pas connecté, passage par le login puis retour automatique (OTP et Google compris).
- [x] **2.3 Accès** : jetons opaques stockés hachés, accès 1 h, refresh 60 jours qui change à chaque usage, code d'autorisation 10 min à usage unique. Une connexion couvre toutes les organisations du compte (décision du 2026-12-24, remplace C2) : chaque outil retrouve l'organisation du Space ou de la tâche et applique le rôle qu'y a l'utilisateur ; les listes fusionnent toutes les organisations.
- [x] **2.4 Base de données** : `oauth_clients`, `oauth_authorization_codes`, `claude_connections`, `claude_action_logs`, plus `taches.via_claude`.

### 7.3 Ce que Claude peut faire

- [x] **3.1 Serveur MCP** : `/mcp` dans `apps/api` (`src/claude/`), SDK officiel, transport Streamable HTTP sans état.
- [x] **3.2 Lecture** : list_spaces, list_space_members, list_my_tasks, list_space_tasks, get_task, list_alerts, list_tasks_to_review. Sujets et stats pas encore exposés.
- [x] **3.3 Création et modification** : create_task, update_task, assign_task.
- [x] **3.4 Avancement** : accept_task, start_task, pause_task, resume_task, declare_task_done, review_task, report_blocker.
- [x] **3.5 Exclu au départ** : aucun outil de suppression, membres, admin ou chat.

### 7.4 Sécurité

- [x] **4.1 Droits** : les outils passent par les mêmes services que l'app (TachesService, BureauxService, OrganizerService) ; les contrôles qui vivaient dans des guards sont refaits dans l'outil (appartenance au Space, manager pour assigner).
- [x] **4.2 Comptes bannis ou restreints** : banni = jeton refusé à chaque appel ; restreint = outils d'écriture refusés.
- [x] **4.3 Limite de requêtes** : 60 appels par minute et par connexion, en mémoire (à passer sur Redis si l'API tourne un jour sur plusieurs instances).
- [x] **4.4 Journal** : chaque écriture (réussie ou non) dans `claude_action_logs`, visible dans Profil > Claude.
- [ ] **4.5 Tests automatiques** : surtout qu'un membre ne puisse jamais voir une autre organisation.

### 7.5 Dans l'application

- [x] **5.1 Page « Connect to Claude »** (`/claude`, entrée dans la sidebar) : 3 étapes (copier l'adresse, ouvrir les connecteurs Claude, Allow), statut qui passe seul à Connected, exemples de demandes, dernières actions, Disconnect.
- [x] **5.2 Pop-up à la connexion** : « New: Connect OOffix to Claude », Connect (vers `/claude`) ou Later (reproposé après 7 jours). Jamais une fois connecté. Activé dès maintenant, avant la bêta (décision du 2026-12-24).
- [x] **5.3 Ordre des pop-ups** : l'annonce Claude passe en premier et seule ; sinon notifications, puis docs.
- [x] **5.4 Mention « via Claude »** sur les tâches créées ainsi (badge dans la liste).
- [x] **5.6 ChatGPT et Codex** (2026-12-24) : même serveur MCP. Adresses de retour acceptées : `chatgpt.com/connector_platform_oauth_redirect`, `chatgpt.com/connector/oauth/…` et localhost (Codex). Paramètre `iss` renvoyé (RFC 9207, exigé par ChatGPT). Page `/ai` « Connect to AI » avec onglets Claude / ChatGPT / Codex et badge New rouge dans la sidebar ; `/claude` redirige vers `/ai`. Mention « via Claude / ChatGPT / Codex » sur les tâches (`taches.via_assistant`). Politique de confidentialité mise à jour (OpenAI). À tester en vrai sur ChatGPT et Codex.
- [x] **5.5 App en français** (2026-12-24) : bouton EN | FR à côté de la cloche et en haut à droite des pages de connexion, choix mémorisé (`localStorage ooffix_lang`), langue du navigateur par défaut. Dictionnaire `apps/web/src/lib/i18n-fr.ts` (clé = phrase anglaise, `t()` via `useT()`, phrase absente = reste en anglais). Toute l'app traduite (~600 phrases). Règle désormais : chaque nouveau texte d'interface passe par `t()` et reçoit sa traduction FR dans le même commit. Restent : messages d'erreur de l'API (mélange FR/EN), quelques phrases coupées autour d'un chiffre ou d'un lien à reformuler au fil des retours. Landing et docs gardent leurs versions `/fr` séparées.

### 7.6 Démo et branding

- [ ] **6.1 Démo animée** : une phrase dans Claude à gauche, les tâches qui apparaissent dans OOffix à droite. Réutilisée dans le pop-up et sur le site.
- [ ] **6.2 Section sur la page d'accueil**, en anglais et en français.
- [ ] **6.3 Page dédiée** : démo, étapes, exemples de demandes par rôle.
- [ ] **6.4 Page d'aide** dans `/docs` : connexion, exemples, limites, déconnexion.

### 7.7 Lancement

- [ ] **7.1 Test réel** sur Claude web, desktop et mobile.
- [ ] **7.2 Bêta** avec 5 à 10 utilisateurs, puis corrections.
- [ ] **7.3 Ouverture à tous** : activer le pop-up et la page d'accueil.
- [ ] **7.4 Annuaire Claude** : soumettre OOffix (abonnement Claude payant, doc publique, icône, politique de confidentialité).
- [ ] **7.5 Suivi** : connexions, utilisateurs actifs, actions les plus demandées.

## 8. Spaces, pricing et paiements

Démarré le 2026-12-21. État du code au départ : les plans sont seulement affichés, aucun paiement, et les limites par plan (offices, sièges, BrainDumper, stockage) ne sont pas appliquées ; seul un plafond de 10 bureaux par organisation existe.

**Validé**

- « Office » devient « Space » (« Espace » en français). Pas de type Team ou Project (décidé le 2026-12-22) : un Space se nomme librement (« Finance », « Client Dupont »), quelle que soit la taille de l'équipe.
- Free : 1 seule organisation et 1 seul Space. Pour un deuxième Space : payer, ou supprimer le premier (et perdre ses données).
- Essai gratuit de 7 jours sur les plans payants, sans carte. Le 8e jour : il faut avoir payé pour garder le plan.
- Paiements à intégrer dans OOffix, via **FeexPay et KKiaPay** (pas FedaPay). Compte au nom de l'entreprise d'Israel (papiers à fournir).
- Tarifs (décidés le 2026-12-22), identiques pour tous les pays :
  - Free : 0 $, 1 Space, 3 membres.
  - First floor : prix normal 16 $/mois (peut-être 17 $), prix de lancement en promo 9 $/mois. 5 Spaces, membres illimités.
  - Second floor : prix normal 25 $/mois, prix de lancement à confirmer (proposé : 14 $, même réduction que le First floor). 10 Spaces, membres illimités.
  - Pas de Space supplémentaire payant au début : au-delà de la limite, on passe au plan supérieur.
- Fin d'essai sans paiement : passage en Free, le propriétaire choisit le Space qui reste actif, les autres passent en lecture seule, rien n'est supprimé.
- Le BrainDumper sort de la grille des prix ; à la place, mettre en avant le connecteur Claude quand il sera prêt.

**À confirmer**

- Prix de lancement du Second floor.
- Les abonnés au prix de lancement gardent-ils ce prix quand il remonte ?

### 8.1 Spaces

- [x] **1.1 Renommer « office » en « Space »** dans l'app, le site et la doc (EN et FR). Le code et la base gardent `Bureau`.
- [x] **1.2 Renommer « My Space » en « Personal »** pour éviter la confusion.
- [x] ~~**1.3 Choix Team ou Project**~~ : abandonné le 2026-12-22, un Space suffit.
- [ ] **1.5 Sections** (décidé le 2026-12-22) : sortir les Subjects du BrainDumper pour en faire les sous-sections de chaque Space (ex. Space « Management » → « Volet RH », « Volet Budget »). Visibles par tous les membres du Space (pas de section réservée au départ) ; filtre dans Tasks, choix de la section à la création d'une tâche, gestion dans les réglages du Space.
- [ ] **1.6 BrainDumper en option** (décidé le 2026-12-22) : fonctionnalité activable et désactivable, indépendante des Sections. Activé ou désactivé par l'admin dans les réglages de l'organisation, pour toute l'organisation. Désactivé par défaut pour les nouvelles organisations, laissé actif pour celles qui l'utilisent déjà. Son avenir se décidera avec le connecteur Claude (dicter ses tâches à Claude remplace en grande partie le BrainDumper) : si presque personne ne l'utilise après le lancement, on le supprime.
- [x] **1.4 Adresses** : passer de `/offices` à `/spaces`, avec redirection des anciens liens (notifications et emails compris). Reste : les captures d'écran de la doc montrent encore « Offices » et « My Space ».

### 8.2 Plans et essai

- [ ] **2.1 Choix au départ** : demander combien d'espaces la personne veut gérer. Un seul : Free. Plusieurs : essai de 7 jours du plan adapté, sans carte.
- [ ] **2.2 Abonnement en base** : plan, statut, fin d'essai, prochaine échéance. Un seul essai par compte.
- [ ] **2.3 Appliquer les limites** de chaque plan côté API : espaces, sièges, BrainDumper, stockage, fonctions réservées.
- [ ] **2.4 Fin d'essai** : rappels avant l'échéance (app et email), puis passage en Free sans perte de données.
- [ ] **2.5 Organisations existantes** : elles gardent leurs espaces actuels.

### 8.3 Paiements

- [x] **3.1 Choisir le prestataire** : FeexPay et KKiaPay (décidé le 2026-12-22). FedaPay exclu.
- [ ] **3.2 Compte marchand** : ouverture et vérification d'identité ou d'entreprise (à faire par Israel). Au nom de l'entreprise ; Israel va voir FeexPay pour l'intégrer à ce projet.
- [ ] **3.3 Payer un plan** : page de paiement, prix du premier mois puis prix normal affichés clairement.
- [ ] **3.4 Confirmation côté serveur** : le plan n'est activé que sur confirmation signée du prestataire, une seule fois par paiement.
- [ ] **3.5 Renouvellement** : automatique si possible, sinon rappel et paiement mensuel, avec quelques jours de tolérance.
- [ ] **3.6 Page Billing** : plan actuel, échéance, historique, reçus, changer de plan, annuler. Réservée au propriétaire.
- [ ] **3.7 Suivi admin** : abonnements actifs, essais en cours, paiements échoués.
- [ ] **3.8 Conditions de vente et remboursement** sur le site.
- [ ] **3.9 Tests** : paiement réussi, échoué, en double, annulé, puis un vrai petit paiement.

### 8.4 Page pricing

- [ ] **4.1 Nouveaux prix et espaces** sur le site, dans l'app et dans la doc (EN et FR).
- [x] ~~**4.2 Prix selon le pays**~~ : abandonné le 2026-12-22, même prix pour tous.
