import {
  Archive as LucideArchive,
  ArrowRightLeft as LucideArrowRightLeft,
  ChevronDown as LucideChevronDown,
  Copy as LucideCopy,
  Dumbbell as LucideDumbbell,
  Info as LucideInfo,
  Minus as LucideMinus,
  Moon as LucideMoon,
  Pencil as LucidePencil,
  PersonStanding as LucidePersonStanding,
  Share as LucideShare,
  SquarePlus as LucideSquarePlus,
  Trash2 as LucideTrash2,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { ICON_SIZE } from '@/components/icons';

// Lucide icons the M1 Today screens need that the shared set (src/components/icons.tsx) does
// not have yet, wrapped the same way: 20 px, stroke 2, decorative. Candidates to move there.
function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

export const Archive = token(LucideArchive); // 1e Archive
export const ArrowRightLeft = token(LucideArrowRightLeft); // Change day, Train anyway
export const ChevronDown = token(LucideChevronDown); // the date chip
export const Copy = token(LucideCopy); // 1f Copy link
export const Dumbbell = token(LucideDumbbell); // weights, an exercise with no muscle
export const Info = token(LucideInfo); // errors under the dials
export const Minus = token(LucideMinus); // steppers
export const Moon = token(LucideMoon); // rest day
export const Pencil = token(LucidePencil); // Edit split
export const PersonStanding = token(LucidePersonStanding); // bodyweight
export const Share = token(LucideShare); // 1f Safari's Share
export const SquarePlus = token(LucideSquarePlus); // 1f Add to Home Screen
export const Trash = token(LucideTrash2); // delete a set
