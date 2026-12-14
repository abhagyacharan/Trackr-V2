import type { TestUser } from './lift-kit';

/** Who the mocked session answers as in action integration tests. */
export const acting: { user: TestUser | null } = { user: null };

/** The value the mocked `getUser` returns for the acting user. */
export const sessionUser = () =>
  acting.user && {
    id: acting.user.userId,
    email: `${acting.user.userId}@example.com`,
    name: 'Test',
    emailVerified: true,
    image: null,
  };
