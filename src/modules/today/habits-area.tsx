const H2 =
  'font-display text-lg leading-[var(--leading-lg)] font-extrabold tracking-[.01em] uppercase';

/** "Habits" heading and, until M2 brings habits, the empty state without a link (1a, `nohabits`). */
export function HabitsArea() {
  return (
    <>
      <div className="mx-1 mt-5 mb-2 flex items-baseline justify-between gap-3">
        <h2 className={H2}>Habits</h2>
      </div>
      <div className="grid justify-items-start gap-1 rounded-md px-4 py-5 shadow-[inset_0_0_0_2px_var(--hairline)]">
        <p className="text-base font-extrabold">No habits yet</p>
        <p className="text-sm text-muted">Creatine, protein, water: tick them off here each day.</p>
      </div>
    </>
  );
}
