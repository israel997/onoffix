'use client';

import Link from 'next/link';
import { LegalShell } from '@/components/legal/legal-shell';

const CONTACT = 'contact@ooffix.site';

export default function PrivacyPageFr() {
  return (
    <LegalShell>
      <h1>Politique de confidentialité</h1>
      <p className="legal-updated">Dernière mise à jour : 24 décembre 2026</p>
      <p>
        Cette page explique quelles données OOffix collecte, pourquoi, avec qui elles sont partagées et ce que vous
        pouvez faire. Elle est courte et décrit le fonctionnement réel du produit. Une question :{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>Ce que nous collectons</h2>
      <ul>
        <li>
          <strong>Votre compte</strong> : nom, adresse email et mot de passe. Les mots de passe sont stockés sous forme
          chiffrée (hachée), jamais en clair. Si vous vous connectez avec Google, Google nous transmet votre nom et votre
          email.
        </li>
        <li>
          <strong>Votre profil</strong> : ce que vous choisissez de remplir (photo, poste, courte bio, hiérarchie,
          anniversaire, ce que vous aimez ou non). Il est visible par les membres de votre organisation.
        </li>
        <li>
          <strong>Le travail de votre équipe</strong> : organisations, espaces, tâches, déclarations quotidiennes,
          rapports, calendrier, messages et fichiers partagés. C&apos;est le contenu que vous et votre équipe mettez dans
          OOffix.
        </li>
        <li>
          <strong>Pays</strong> : à l&apos;inscription, nous déduisons le pays de votre adresse IP. Nous gardons le pays,
          pas l&apos;adresse IP.
        </li>
        <li>
          <strong>Notifications</strong> : si vous activez les notifications push, votre navigateur nous donne une adresse
          technique pour vous les envoyer.
        </li>
        <li>
          <strong>Votre session</strong> : votre navigateur garde un jeton de connexion dans son stockage local pour que
          vous restiez connecté. Nous n&apos;utilisons ni cookies publicitaires ou de suivi, ni outil d&apos;analyse tiers.
        </li>
      </ul>

      <h2>Pourquoi nous les utilisons</h2>
      <p>
        Uniquement pour faire fonctionner OOffix : vous connecter, montrer le travail de votre équipe aux bonnes personnes,
        envoyer les emails nécessaires (codes de vérification, invitations, réinitialisation de mot de passe), envoyer les
        notifications et sécuriser le service. Nous ne vendons pas vos données et ne les utilisons pas pour de la
        publicité.
      </p>

      <h2>Qui peut les voir</h2>
      <p>
        Votre travail est visible dans votre organisation, selon les rôles et les espaces : un membre voit les espaces
        dont il fait partie, les managers et administrateurs en voient davantage. Personne en dehors de votre
        organisation ne peut le voir, sauf les prestataires ci-dessous, et seulement pour la tâche qu&apos;ils font pour
        nous.
      </p>
      <p>
        Les fichiers partagés (pièces jointes, photos, logos) sont stockés derrière des liens longs et impossibles à
        deviner. Toute personne qui a le lien peut ouvrir le fichier : ne le partagez qu&apos;avec des personnes de
        confiance.
      </p>

      <h2>Prestataires</h2>
      <ul>
        <li>
          <strong>Railway</strong> : héberge nos serveurs et notre base de données.
        </li>
        <li>
          <strong>Vercel</strong> : héberge le site.
        </li>
        <li>
          <strong>Cloudflare</strong> : stocke les fichiers envoyés.
        </li>
        <li>
          <strong>Resend</strong> : envoie nos emails.
        </li>
        <li>
          <strong>Google</strong> : la connexion avec Google, et les fonctions d&apos;IA (Gemini) qui transforment des
          messages en tâches et rédigent les synthèses de rapports. Nous utilisons l&apos;API payante de Google, avec
          laquelle Google n&apos;utilise pas vos contenus pour entraîner ses modèles.
        </li>
        <li>
          <strong>ip-api.com</strong> : trouve le pays de votre adresse IP à l&apos;inscription.
        </li>
        <li>
          <strong>Le service push de votre navigateur</strong> (Google, Mozilla ou Apple selon le navigateur) : achemine
          les notifications push.
        </li>
      </ul>
      <p>
        Ces prestataires peuvent traiter des données hors de votre pays, notamment aux États-Unis et dans l&apos;Union
        européenne.
      </p>

      <h2>OOffix et les assistants IA (Claude, ChatGPT, Codex)</h2>
      <p>
        Vous pouvez connecter OOffix à Claude (créé par Anthropic) ou à ChatGPT et Codex (créés par OpenAI). Si vous
        choisissez de connecter votre compte :
      </p>
      <ul>
        <li>
          Vous vous connectez à OOffix et approuvez vous-même la connexion. Rien n&apos;est connecté sans votre accord.
        </li>
        <li>
          Quand vous demandez quelque chose à votre assistant sur votre travail, il peut lire ce que vous voyez dans
          OOffix (vos espaces, tâches, membres et alertes) dans les organisations dont vous êtes membre, et agir dans la
          limite de vos droits dans chacune (créer ou modifier des tâches, déclarer un avancement). Il ne peut jamais voir
          une organisation dont vous n&apos;êtes pas membre, et il ne peut ni supprimer de données ni gérer les membres.
        </li>
        <li>
          Ce que l&apos;assistant lit est envoyé à son éditeur pour vous répondre, et relève de la{' '}
          <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener noreferrer">
            politique de confidentialité d&apos;Anthropic
          </a>{' '}
          ou de{' '}
          <a href="https://openai.com/policies/privacy-policy" target="_blank" rel="noopener noreferrer">
            celle d&apos;OpenAI
          </a>
          , et de vos réglages dans cet assistant.
        </li>
        <li>
          OOffix ne reçoit pas vos conversations avec l&apos;assistant, seulement les demandes qu&apos;il envoie à OOffix.
        </li>
        <li>
          Nous gardons un journal des actions faites via un assistant, pour que vous sachiez ce qui s&apos;est passé et
          quand.
        </li>
        <li>Vous pouvez vous déconnecter à tout moment, depuis « Connect to AI » dans OOffix ou depuis l&apos;assistant.</li>
      </ul>
      <p>
        OOffix est un produit indépendant, sans lien d&apos;affiliation avec Anthropic ou OpenAI ni soutien de leur part.
      </p>

      <h2>Durée de conservation</h2>
      <p>
        Nous gardons vos données tant que votre compte existe. Quand vous supprimez votre compte, votre compte, votre
        profil et vos adhésions sont supprimés immédiatement, ainsi que les organisations dont vous êtes propriétaire. Des
        copies peuvent rester un temps limité dans les sauvegardes. Les fichiers envoyés peuvent rester dans le stockage
        après la suppression : écrivez-nous et nous les effacerons.
      </p>

      <h2>Vos droits</h2>
      <ul>
        <li>
          <strong>Consulter et corriger</strong> vos données : la plupart sont modifiables dans l&apos;app, à commencer par
          votre <Link href="/profile">profil</Link>.
        </li>
        <li>
          <strong>Supprimer</strong> votre compte : dans votre profil, choisissez <em>Delete my account</em>.
        </li>
        <li>
          <strong>Obtenir une copie</strong> de vos données, ou vous opposer à leur utilisation : écrivez à{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </li>
      </ul>
      <p>
        Nous répondons sous 30 jours. Vous pouvez aussi saisir l&apos;autorité de protection des données de votre pays.
      </p>

      <h2>Sécurité</h2>
      <p>
        Tous les échanges sont chiffrés (HTTPS), les mots de passe sont hachés, les sessions expirent, et l&apos;accès aux
        données est vérifié à chaque requête selon votre organisation et votre rôle.
      </p>

      <h2>Enfants</h2>
      <p>OOffix est un outil de travail et ne s&apos;adresse pas aux moins de 16 ans.</p>

      <h2>Modifications</h2>
      <p>
        Si nous modifions cette politique, nous mettons à jour la date en haut de cette page. Pour les changements
        importants, nous vous prévenons dans l&apos;app avant qu&apos;ils s&apos;appliquent.
      </p>
    </LegalShell>
  );
}
