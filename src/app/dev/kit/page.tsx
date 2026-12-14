import { notFound } from 'next/navigation';
import { KitClient } from './kit-client';

export const metadata = { title: 'Kit (dev)', robots: { index: false } };

/** Every component of the kit, in both themes (toggle at the top). Dev only. */
export default function KitPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <KitClient />;
}
