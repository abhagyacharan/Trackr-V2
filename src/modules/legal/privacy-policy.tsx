import { A, Contact, LegalPage, List, P, Section } from './prose';

export const USER_DATA_POLICY_URL =
  'https://developers.google.com/terms/api-services-user-data-policy';

/**
 * The privacy policy. Only facts from the M4 spec (docs/specs/m4-account-data.md, wp3): change
 * the text when the facts change, and the date in prose.tsx with it.
 */
export function PrivacyPolicy({ contact }: { contact: string | null }) {
  return (
    <LegalPage title="Privacy policy">
      <Section title="Who runs Trackr">
        <P>
          Trackr is a gym tracker. <b>Bhagya Charan Aela</b> runs it and is responsible for your
          data (the Data Fiduciary, in India&apos;s data protection law).
        </P>
        <Contact email={contact}>To ask about your data, email</Contact>
      </Section>

      <Section title="What Trackr stores">
        <List>
          <li>
            <b>Your account:</b> your email address, your name, how you sign in and, if you use
            Google sign-in, your Google profile picture&apos;s address.
          </li>
          <li>
            <b>Your sessions:</b> the IP address and browser of each device you are signed in on,
            and the IP addresses that recently tried to sign in or sign up.
          </li>
          <li>
            <b>Your training:</b> your lifts and sets, the activities you time (what, when, the
            pauses and the name you give one), your split, your habits and your preferences, such as
            units and time zone.
          </li>
          <li>
            <b>Your Fitbit activity, sleep and heart, if you connect Fitbit:</b> steps, active
            minutes, calories and distance for each day; if you allow it, your sleep (time asleep,
            stages, and bed and wake times) and your resting heart rate and heart rate variability
            (HRV), once a day each, and your heart rate and active calories during the activities
            you time in Trackr; the ID Google gives your Fitbit account, and the keys that let
            Trackr read it (encrypted). Trackr keeps these only while Fitbit is connected.
          </li>
          <li>
            <b>On your phone or computer:</b> a copy of your training, so Trackr works without a
            signal. Signing out or deleting your account removes it.
          </li>
        </List>
      </Section>

      <Section title="Why">
        <P>
          To show it to you, and, for sessions and IP addresses, to keep your account secure (for
          example, to limit repeated sign-in attempts). That is the only use Trackr makes of your
          data. Trackr has no ads, does not sell your data and does not use it to train AI.
        </P>
      </Section>

      <Section title="Where it is kept">
        <P>
          On a server Trackr runs on Oracle Cloud. A backup is made every night. Backups are
          encrypted and kept for 30 days.
        </P>
      </Section>

      <Section title="Who else sees it">
        <P>No one else sees your data. These services handle parts of it for Trackr:</P>
        <List>
          <li>
            <b>Resend</b> sends Trackr&apos;s emails, such as the link to confirm your email
            address.
          </li>
          <li>
            <b>Google</b> runs Google sign-in, if you use it, and supplies your Fitbit data, if you
            connect Fitbit.
          </li>
          <li>
            <b>Cloudflare</b> carries every request between your device and Trackr&apos;s server.
          </li>
          <li>
            <b>Oracle Cloud</b> runs the server and stores the encrypted backups.
          </li>
        </List>
        <P>
          Trackr uses only the cookies it needs to work: one keeps you signed in, one gives a new
          account your time zone, and short-lived ones (minutes) protect the Google sign-in and the
          Fitbit connection while they happen. There are no cookies for ads or analytics.
        </P>
      </Section>

      <Section title="Data from Google">
        <P>
          When you connect Fitbit, Trackr reads your daily activity from Google, read-only. If you
          allow it on Google&apos;s page, it also reads your sleep, and your resting heart rate and
          HRV, once a day each. If you time an activity in Trackr, it reads your heart rate and
          active calories from its start to its end, to show them next to what you did. It never
          reads your heart rate for the rest of the day. You can untick any of these on
          Google&apos;s page, and Trackr stops reading them. It uses that data only to show it to
          you. It does not pass it on to anyone, except when you ask, for example when you export
          your data.
        </P>
        <P>
          Trackr&apos;s use and transfer of information received from Google APIs to any other app
          will adhere to the <A href={USER_DATA_POLICY_URL}>Google API Services User Data Policy</A>
          , including the Limited Use requirements.
        </P>
        <P>
          When you disconnect Fitbit, Trackr deletes all the Fitbit data it holds about you, at
          once.
        </P>
      </Section>

      <Section title="Take it or delete it">
        <P>You can export all your data at any time, from Settings, as JSON or CSV files.</P>
        <P>
          Deleting your account, also from Settings, deletes your account and all your data at once.
          Copies in backups are gone within 30 days, when those backups age out.
        </P>
      </Section>

      <Section title="Your rights">
        <P>
          Trackr is run from India and follows India&apos;s Digital Personal Data Protection Act,
          2023. You can:
        </P>
        <List>
          <li>see the data Trackr holds about you, and who handles it (access)</li>
          <li>have it corrected, completed or updated</li>
          <li>have it deleted</li>
          <li>take back your consent, by disconnecting Fitbit or deleting your account</li>
          <li>name someone to use these rights for you if you die or cannot act yourself</li>
          <li>complain, and get an answer</li>
        </List>
        <Contact email={contact}>To use any of these rights, or to complain, email</Contact>
        <P>
          If the answer does not settle it, you can take your complaint to the Data Protection Board
          of India.
        </P>
        <P>
          If you live somewhere else, such as the UK or the EU, you also keep the rights your own
          law gives you, and you can complain to the data protection authority there.
        </P>
      </Section>
    </LegalPage>
  );
}
