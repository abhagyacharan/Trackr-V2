import {
  ChevronDown as LucideChevronDown,
  Clock as LucideClock,
  Pause as LucidePause,
  Play as LucidePlay,
  Trash2 as LucideTrash2,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { ICON_SIZE } from '@/components/icons';

// Lucide icons 3a (and M8's Start and running bar) needs that the shared set (src/components/icons.tsx) does not have, wrapped
// the same way: 20 px, stroke 2, decorative. Prototype names in comments.
function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

export const Trash = token(LucideTrash2); // trash: disconnect deletes the synced data
export const ChevronDown = token(LucideChevronDown); // the metric menu
export const Clock = token(LucideClock); // running bar
export const Pause = token(LucidePause); // running bar, paused
export const Play = token(LucidePlay); // Start activity
