import {
  ChevronLeft as LucideChevronLeft,
  Clock as LucideClock,
  Ellipsis as LucideEllipsis,
  Pause as LucidePause,
  Pencil as LucidePencil,
  Play as LucidePlay,
  Square as LucideSquare,
  Trash2 as LucideTrash2,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { ICON_SIZE } from '@/components/icons';

// Lucide icons 3c and 3d need that the shared set (src/components/icons.tsx) does not have,
// wrapped the same way: 20 px, stroke 2, decorative. Prototype names in comments.
function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

export const ChevronLeft = token(LucideChevronLeft); // left: Set before
export const Clock = token(LucideClock); // clock: Edit times
export const Ellipsis = token(LucideEllipsis); // more
export const Pause = token(LucidePause); // pause
export const Pencil = token(LucidePencil); // pencil: Rename
export const Play = token(LucidePlay); // play: Resume
export const Stop = token(LucideSquare); // stop: Finish
export const Trash = token(LucideTrash2); // trash: Delete activity
