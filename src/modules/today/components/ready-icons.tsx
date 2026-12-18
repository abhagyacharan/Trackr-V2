import {
  ArrowDown as LucideArrowDown,
  ArrowUp as LucideArrowUp,
  Clock as LucideClock,
  MoveRight as LucideMoveRight,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { ICON_SIZE } from '@/components/icons';

// Lucide icons the M7 Ready card and sheet need (1a, 1g), wrapped like the other icon sets:
// 20 px, stroke 2, decorative. Prototype names in comments.
function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

export const ArrowUp = token(LucideArrowUp); // up1: above your normal
export const ArrowDown = token(LucideArrowDown); // down1: below your normal
export const MoveRight = token(LucideMoveRight); // flat: normal
export const Clock = token(LucideClock); // clock: waiting for last night's sleep
