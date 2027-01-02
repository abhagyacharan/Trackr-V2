import { A, Contact, LegalPage, P, Section } from './prose';

/**
 * The terms. Only what the M4 spec lists (docs/specs/m4-account-data.md, wp3): change the text
 * when the facts change, and the date in prose.tsx with it.
 */
export function Terms({ contact }: { contact: string | null }) {
  return (
    <LegalPage title="Terms">
      <Section title="Who you agree with">
        <P>
          Trackr is run by <b>Bhagya Charan Aela</b>. By using Trackr you agree to these terms.
        </P>
        <Contact email={contact}>To ask about them, email</Contact>
      </Section>

      <Section title="Free, as is">
        <P>
          Trackr is free. It is provided as is, with no warranty of any kind: it may have mistakes,
          and it may not always be available.
        </P>
      </Section>

      <Section title="Not medical advice">
        <P>Trackr is not medical advice.</P>
      </Section>

      <Section title="Your account">
        <P>One account per person.</P>
        <P>
          Bhagya Charan Aela may end an account that abuses the service. You can delete your account
          yourself at any time, from Settings.
        </P>
      </Section>

      <Section title="Your data">
        <P>
          The <A href="/privacy">privacy policy</A> says what Trackr stores, why, and what you can
          do about it.
        </P>
      </Section>

      <Section title="Law">
        <P>
          These terms are governed by the laws of India, and the courts of India decide any dispute
          about them. If you live somewhere else, you keep any rights your own law says you cannot
          give up.
        </P>
      </Section>
    </LegalPage>
  );
}
