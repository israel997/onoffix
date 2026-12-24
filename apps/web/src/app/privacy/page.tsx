'use client';

import Link from 'next/link';
import { LegalShell } from '@/components/legal/legal-shell';

const CONTACT = 'contact@ooffix.site';

export default function PrivacyPage() {
  return (
    <LegalShell>
      <h1>Privacy policy</h1>
      <p className="legal-updated">Last updated: December 24, 2026</p>
      <p>
        This page explains what data OOffix collects, why, who it is shared with, and what you can do about it. We
        keep it short and specific to how the product actually works. Questions:{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your account</strong>: name, email address and password. Passwords are stored hashed, never in plain
          text. If you sign in with Google, we receive your name and email from Google.
        </li>
        <li>
          <strong>Your profile</strong>: what you choose to fill in (photo, title, short bio, who you report to,
          birthday, likes and dislikes). It is visible to the members of your organisation.
        </li>
        <li>
          <strong>Your team&apos;s work</strong>: organisations, spaces, tasks, daily check-ins, reports, calendar
          entries, chat messages and the files you share. This is the content you and your team put into OOffix.
        </li>
        <li>
          <strong>Country</strong>: when you sign up, we look up the country of your IP address. We keep the country,
          not the IP address.
        </li>
        <li>
          <strong>Notifications</strong>: if you turn on push notifications, your browser gives us a technical address
          to send them to.
        </li>
        <li>
          <strong>Your session</strong>: your browser keeps a sign-in token in its local storage so you stay signed in.
          We use no advertising or tracking cookies, and no third-party analytics.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <p>
        Only to run OOffix: sign you in, show your team&apos;s work to the right people, send the emails you need
        (verification codes, invitations, password resets), send notifications, and keep the service secure. We do not
        sell your data and we do not use it for advertising.
      </p>

      <h2>Who can see it</h2>
      <p>
        Your work is visible inside your organisation, according to roles and spaces: a member sees the spaces they
        belong to, managers and admins see more. Nobody outside your organisation can see it, except the service
        providers below, and only for the task they perform for us.
      </p>
      <p>
        Files you share (chat attachments, photos, logos) are stored behind long, unguessable links. Anyone who has a
        link can open the file, so only share a link with people you trust.
      </p>

      <h2>Service providers</h2>
      <ul>
        <li>
          <strong>Railway</strong>: hosts our servers and database.
        </li>
        <li>
          <strong>Vercel</strong>: hosts the website.
        </li>
        <li>
          <strong>Cloudflare</strong>: stores the files you upload.
        </li>
        <li>
          <strong>Resend</strong>: sends our emails.
        </li>
        <li>
          <strong>Google</strong>: Sign in with Google, and the AI features (Gemini) that turn messages into tasks and
          write report summaries. We use Google&apos;s paid API, under which Google does not use your content to train
          its models.
        </li>
        <li>
          <strong>ip-api.com</strong>: finds the country of your IP address at sign up.
        </li>
        <li>
          <strong>Your browser&apos;s push service</strong> (Google, Mozilla or Apple, depending on your browser):
          delivers push notifications.
        </li>
      </ul>
      <p>These providers may process data outside your country, including in the United States and the European Union.</p>

      <h2>OOffix and AI assistants (Claude, ChatGPT, Codex)</h2>
      <p>
        You can connect OOffix to Claude (made by Anthropic) or to ChatGPT and Codex (made by OpenAI). If you choose to
        connect your account:
      </p>
      <ul>
        <li>You sign in to OOffix and approve the connection yourself. Nothing is connected without your approval.</li>
        <li>
          When you ask your assistant something about your work, it can read what you can see in OOffix (your spaces,
          tasks, members and alerts) in the organisations you belong to, and act within your own permissions in each of
          them (create or update tasks, report progress). It can never see an organisation you are not a member of, and
          it cannot delete data or manage members.
        </li>
        <li>
          What the assistant reads is sent to its maker to answer you, and is handled under{' '}
          <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noopener noreferrer">
            Anthropic&apos;s privacy policy
          </a>{' '}
          or{' '}
          <a href="https://openai.com/policies/privacy-policy" target="_blank" rel="noopener noreferrer">
            OpenAI&apos;s privacy policy
          </a>
          , and your settings in that assistant.
        </li>
        <li>OOffix does not receive your conversations with the assistant, only the requests it makes to OOffix.</li>
        <li>We keep a log of actions done through an assistant, so you can see what happened and when.</li>
        <li>You can disconnect at any time, from &quot;Connect to AI&quot; in OOffix or from the assistant.</li>
      </ul>
      <p>OOffix is an independent product. It is not affiliated with or endorsed by Anthropic or OpenAI.</p>

      <h2>How long we keep it</h2>
      <p>
        We keep your data as long as your account exists. When you delete your account, your account, profile and
        memberships are deleted right away, along with the organisations you own. Copies may remain in backups for a
        limited time. Files you uploaded may stay in storage after deletion: write to us and we will erase them.
      </p>

      <h2>Your rights</h2>
      <ul>
        <li>
          <strong>See and correct</strong> your data: most of it is editable in the app, starting with your{' '}
          <Link href="/profile">profile</Link>.
        </li>
        <li>
          <strong>Delete</strong> your account: in your profile, choose <em>Delete my account</em>.
        </li>
        <li>
          <strong>Get a copy</strong> of your data, or object to how we use it: write to{' '}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </li>
      </ul>
      <p>We answer within 30 days. You can also complain to the data protection authority of your country.</p>

      <h2>Security</h2>
      <p>
        All traffic is encrypted (HTTPS), passwords are hashed, sessions expire, and access to data is checked on every
        request according to your organisation and role.
      </p>

      <h2>Children</h2>
      <p>OOffix is a work tool and is not meant for people under 16.</p>

      <h2>Changes</h2>
      <p>
        If we change this policy, we update the date at the top of this page. For important changes, we will tell you in
        the app before they apply.
      </p>
    </LegalShell>
  );
}
