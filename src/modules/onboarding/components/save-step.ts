import { saveOnboarding } from '@/modules/onboarding/actions';

type Input = Parameters<typeof saveOnboarding>[0];

export type SaveFailure = { title: string; detail: string };

/**
 * Saves one step. Returns the step to go to (null: finished), or why it did not work, in words:
 * a refused save shows the action's message, a network failure says the answers are still here.
 */
export async function saveStep(
  input: Input,
): Promise<
  { ok: true; nextStep: string | null } | { ok: false; failure: SaveFailure; hasEdits?: boolean }
> {
  try {
    const res = await saveOnboarding(input);
    if (res.ok) return { ok: true, nextStep: res.data.nextStep };
    return {
      ok: false,
      hasEdits: res.error === 'has_edits',
      failure: {
        title: "Couldn't save",
        detail:
          res.error === 'invalid'
            ? 'That step is out of date. Reload the page to carry on.'
            : res.error,
      },
    };
  } catch {
    return {
      ok: false,
      failure: {
        title: "Couldn't save",
        detail: 'Check your connection and try again. Your answers are still here.',
      },
    };
  }
}
