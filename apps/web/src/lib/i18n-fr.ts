// Traductions françaises. La clé est la phrase anglaise exacte passée à t().
// Une clé absente reste en anglais : on peut traduire écran par écran sans rien casser.
// Les marqueurs **gras** et les variables {name} doivent être conservés.
export const FR: Record<string, string> = {
  // Navigation et en-tête
  Dashboard: 'Tableau de bord',
  Spaces: 'Espaces',
  Performance: 'Performance',
  Validations: 'Validations',
  Members: 'Membres',
  Notifications: 'Notifications',
  Chat: 'Messages',
  Calendar: 'Calendrier',
  Reporting: 'Rapports',
  Personal: 'Personnel',
  'Connect to AI': "Connecter à l'IA",
  'Organisation settings': "Paramètres de l'organisation",
  Profile: 'Profil',
  'Platform admin': 'Admin plateforme',
  New: 'Nouveau',
  Soon: 'Bientôt',
  'Help & docs': 'Aide et docs',
  'Help & documentation': 'Aide et documentation',
  'Expand sidebar': 'Déplier le menu',
  'Collapse sidebar': 'Replier le menu',
  'Open menu': 'Ouvrir le menu',
  'Close menu': 'Fermer le menu',
  'Log out': 'Se déconnecter',
  Authority: 'Autorité',
  Manager: 'Manager',
  Collaborator: 'Collaborateur',
  'Organisation Authority': "Autorité de l'organisation",
  'No space yet': "Pas encore d'espace",

  // Pop-ups d'accueil
  'Connect OOffix to your AI': 'Connectez OOffix à votre IA',
  'Just ask Claude, ChatGPT or Codex, and it creates, assigns and moves your tasks forward in OOffix. Set up in one minute.':
    'Demandez simplement à Claude, ChatGPT ou Codex : il crée, assigne et fait avancer vos tâches dans OOffix. Prêt en une minute.',
  'Try: ': 'Essayez : ',
  'Create an urgent task for Marc in the Sales space, due Friday':
    "Crée une tâche urgente pour Marc dans l'espace Ventes, pour vendredi",
  'Connect now': 'Connecter maintenant',
  Later: 'Plus tard',
  'Turn on push notifications': 'Activez les notifications push',
  'Get notified the moment a task is assigned to you, mentioned, or waiting for your validation, even when OOffix is closed.':
    "Soyez prévenu dès qu'une tâche vous est assignée, qu'on vous mentionne ou qu'une tâche attend votre validation, même OOffix fermé.",
  'Enable notifications': 'Activer les notifications',
  'Enabling…': 'Activation…',
  'Push notifications enabled': 'Notifications push activées',
  'Could not enable push notifications': "Impossible d'activer les notifications push",
  'Not now': 'Pas maintenant',
  'New here?': 'Nouveau ici ?',
  'Take two minutes to read the guide. It walks you through spaces, tasks and Check-In so you find your way around fast.':
    'Prenez deux minutes pour lire le guide. Il vous présente les espaces, les tâches et le Check-In pour vous repérer vite.',
  'Read the guide': 'Lire le guide',
  'Maybe later': 'Plus tard',

  // Page Connecter à l'IA
  'Ask Claude, ChatGPT or Codex to create, assign and move your tasks forward, right from a conversation. One connection covers all your organisations, and the assistant acts with your role, never more.':
    "Demandez à Claude, ChatGPT ou Codex de créer, assigner et faire avancer vos tâches, directement depuis une conversation. Une seule connexion couvre toutes vos organisations, et l'assistant agit avec votre rôle, jamais plus.",
  'Connect in 3 steps': 'Se connecter en 3 étapes',
  'Takes one minute. Pick the assistant you use.': "Une minute suffit. Choisissez l'assistant que vous utilisez.",
  'Connect another assistant': 'Connecter un autre assistant',
  'Connected assistants': 'Assistants connectés',
  Connected: 'Connecté',
  Copy: 'Copier',
  Copied: 'Copié',
  'Copy your OOffix address': 'Copiez votre adresse OOffix',
  'Add OOffix in Claude': 'Ajoutez OOffix dans Claude',
  'In the left menu of Claude, click **Plug-ins**': 'Dans le menu de gauche de Claude, cliquez sur **Plug-ins**',
  'Click **Add** (top right), then **Custom connector**':
    'Cliquez sur **Ajouter** (en haut à droite), puis **Connecteur personnalisé**',
  'Paste the address, name it **OOffix**, leave the rest as is and click **Add**':
    "Collez l'adresse, nommez-le **OOffix**, laissez le reste tel quel et cliquez sur **Ajouter**",
  'Open Claude in a new tab': 'Ouvrir Claude dans un nouvel onglet',
  'Click "Connect" in Claude, then "Allow" on OOffix':
    'Cliquez sur « Connecter » dans Claude, puis sur « Autoriser » dans OOffix',
  'Sign in to OOffix if asked. After Allow you go straight back to Claude, already connected.':
    'Connectez-vous à OOffix si on vous le demande. Après « Autoriser », vous revenez directement dans Claude, déjà connecté.',
  'Add OOffix in ChatGPT': 'Ajoutez OOffix dans ChatGPT',
  'In ChatGPT, open **Settings**, then **Apps**': 'Dans ChatGPT, ouvrez **Paramètres**, puis **Apps**',
  'In **Advanced settings**, turn on **Developer mode**':
    'Dans **Paramètres avancés**, activez le **Mode développeur**',
  'Click **Create app**, name it **OOffix**, paste the address as the MCP server URL, choose **OAuth** and click **Create**':
    "Cliquez sur **Créer une app**, nommez-la **OOffix**, collez l'adresse comme URL du serveur MCP, choisissez **OAuth** et cliquez sur **Créer**",
  'Open ChatGPT in a new tab': 'Ouvrir ChatGPT dans un nouvel onglet',
  'Sign in to OOffix and click "Allow"': 'Connectez-vous à OOffix et cliquez sur « Autoriser »',
  'Then, in a chat, pick OOffix from the **+** menu to use it.':
    'Ensuite, dans une conversation, choisissez OOffix dans le menu **+** pour l’utiliser.',
  'Add OOffix to Codex: run this in your terminal': 'Ajoutez OOffix à Codex : lancez ceci dans votre terminal',
  'Sign in: run this, then click Allow in the browser':
    'Connectez-vous : lancez ceci, puis cliquez sur Autoriser dans le navigateur',
  'Ask Codex': 'Demandez à Codex',
  'For example: **"List my OOffix tasks"**. Works in the Codex CLI, the IDE extension and the Codex app, which share the same settings.':
    "Par exemple : **« Liste mes tâches OOffix »**. Fonctionne dans le CLI Codex, l'extension IDE et l'app Codex, qui partagent les mêmes réglages.",
  'Waiting for {name}. This page updates by itself.': 'En attente de {name}. Cette page se met à jour toute seule.',
  'Your assistant': 'Votre assistant',
  '{name} is connected': '{name} est connecté',
  Disconnect: 'Déconnecter',
  'Disconnect {name}?': 'Déconnecter {name} ?',
  '{name} will lose access to OOffix right away. You can connect again later.':
    "{name} perdra immédiatement l'accès à OOffix. Vous pourrez le reconnecter plus tard.",
  '{name} disconnected': '{name} déconnecté',
  'Since {date}': 'Depuis le {date}',
  ', last used {date}': ', dernière utilisation le {date}',
  'Try asking:': 'Essayez de demander :',
  'Recent actions by your assistants': 'Actions récentes de vos assistants',
  ' (failed)': ' (échec)',
  'Needs a paid Claude plan (Pro, Max, Team or Enterprise).':
    'Nécessite un abonnement Claude payant (Pro, Max, Team ou Enterprise).',
  'Needs a paid ChatGPT plan with Developer mode. Menu names can change slightly in ChatGPT.':
    'Nécessite un abonnement ChatGPT payant avec le Mode développeur. Les noms des menus peuvent varier légèrement dans ChatGPT.',
  'Needs the Codex CLI installed and signed in.': 'Nécessite le CLI Codex installé et connecté.',
  'What are my tasks for today on OOffix?': "Quelles sont mes tâches du jour sur OOffix ?",
  'Create an urgent task "Send the quote" in my Sales space, due Friday':
    'Crée une tâche urgente « Envoyer le devis » dans mon espace Ventes, pour vendredi',
  'Start my task "Send the quote"': 'Démarre ma tâche « Envoyer le devis »',
  'Which tasks are blocked or late in my spaces?': 'Quelles tâches sont bloquées ou en retard dans mes espaces ?',

  // Écran d'autorisation
  'This connection link is incomplete. Start again from your AI assistant.':
    'Ce lien de connexion est incomplet. Recommencez depuis votre assistant IA.',
  'Connection not possible': 'Connexion impossible',
  'OOffix is connected to {name}': 'OOffix est connecté à {name}',
  'Taking you back to {name}. You can start asking right away.':
    'Retour vers {name}. Vous pouvez commencer à demander tout de suite.',
  'Connect OOffix to {name}': 'Connecter OOffix à {name}',
  '{name} is asking to work in OOffix on your behalf. It acts with your role, never more.':
    '{name} demande à travailler dans OOffix en votre nom. Il agit avec votre rôle, jamais plus.',
  'Access to all your organisations: ': 'Accès à toutes vos organisations : ',
  'Organisation: ': 'Organisation : ',
  '{name} will be able to:': '{name} pourra :',
  'See your spaces, their members and tasks': 'Voir vos espaces, leurs membres et leurs tâches',
  'Create tasks and change their title, priority or due date':
    "Créer des tâches et modifier leur titre, leur priorité ou leur échéance",
  'Assign tasks, if you are a manager': 'Assigner des tâches, si vous êtes manager',
  'Start, pause and declare your tasks done, and report blockers':
    'Démarrer, mettre en pause et déclarer vos tâches terminées, et signaler des blocages',
  'Review declared tasks, if you are a manager': 'Valider les tâches déclarées, si vous êtes manager',
  'It cannot delete anything, manage members, change settings or read your chats.':
    'Il ne peut rien supprimer, ni gérer les membres, ni modifier les paramètres, ni lire vos messages.',
  Cancel: 'Annuler',
  Allow: 'Autoriser',
  'Connecting...': 'Connexion...',
  'You can disconnect {name} at any time from "Connect to AI" in the sidebar.':
    "Vous pouvez déconnecter {name} à tout moment depuis « Connecter à l'IA » dans le menu.",

  // Connexion et inscription
  'Something went wrong': 'Une erreur est survenue',
  'Log in': 'Se connecter',
  'Log in to connect your AI': 'Connectez-vous pour relier votre IA',
  'Sign in to OOffix, then allow your assistant. You will go straight back to it.':
    'Connectez-vous à OOffix, puis autorisez votre assistant. Vous y reviendrez directement.',
  'Welcome back to your office.': 'Bon retour dans votre bureau.',
  Email: 'E-mail',
  Password: 'Mot de passe',
  'Forgot password?': 'Mot de passe oublié ?',
  'Logging in…': 'Connexion…',
  or: 'ou',
  'No organisation yet?': "Pas encore d'organisation ?",
  'Create one': 'Créez-en une',
  'Invalid credentials': 'Identifiants invalides',
  'Choose an organisation': 'Choisissez une organisation',
  'Your account belongs to more than one.': 'Votre compte appartient à plusieurs organisations.',
  Back: 'Retour',
  'Continue with Google': 'Continuer avec Google',
  'Create your organisation': 'Créez votre organisation',
  'Set up OOffix for your team in a minute.': 'Installez OOffix pour votre équipe en une minute.',
  'Organisation name': "Nom de l'organisation",
  'Your name': 'Votre nom',
  'Confirm password': 'Confirmer le mot de passe',
  'At least 8 characters, with an uppercase, a lowercase, a number and a special character.':
    'Au moins 8 caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial.',
  'At least 8 characters, with an uppercase, a lowercase, a number and a special character':
    'Au moins 8 caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial',
  'At least 8 characters, with an uppercase letter, a lowercase letter, a number and a special character':
    'Au moins 8 caractères, avec une majuscule, une minuscule, un chiffre et un caractère spécial',
  'Already have an account?': 'Vous avez déjà un compte ?',
  'Passwords do not match': 'Les mots de passe ne correspondent pas',
  'Creating…': 'Création…',
  'Create organisation': "Créer l'organisation",
  'Forgot password': 'Mot de passe oublié',
  "We'll email you a link to reset it.": 'Nous vous enverrons un lien par e-mail pour le réinitialiser.',
  'Check your email': 'Vérifiez vos e-mails',
  'If an account exists for {email}, a reset link is on its way.':
    'Si un compte existe pour {email}, un lien de réinitialisation est en route.',
  'Back to login': 'Retour à la connexion',
  'Sending…': 'Envoi…',
  'Send reset link': 'Envoyer le lien',
  'Reset password': 'Réinitialiser le mot de passe',
  'Choose a new password for your account.': 'Choisissez un nouveau mot de passe pour votre compte.',
  'New password': 'Nouveau mot de passe',
  'Missing reset token.': 'Jeton de réinitialisation manquant.',
  'Saving…': 'Enregistrement…',
  'Signing you in…': 'Connexion en cours…',
  'One moment.': 'Un instant.',
  'Missing email': 'E-mail manquant',
  'Go back and register or log in again.': 'Revenez en arrière et inscrivez-vous ou reconnectez-vous.',
  'Confirm your email': 'Confirmez votre e-mail',
  'Enter the 6-digit code we sent to {email}.': 'Saisissez le code à 6 chiffres envoyé à {email}.',
  'Verification code': 'Code de vérification',
  'Verifying…': 'Vérification…',
  Verify: 'Vérifier',
  'Resend code': 'Renvoyer le code',
  'Resend code ({n}s)': 'Renvoyer le code ({n} s)',
};
