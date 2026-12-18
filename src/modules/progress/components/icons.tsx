import {
  ArrowDown as LucideArrowDown,
  MoveRight as LucideMoveRight,
  Moon as LucideMoon,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';
import { ICON_SIZE } from '@/components/icons';

// Lucide icons the Progress screens need that the shared set (src/components/icons.tsx) does
// not have, wrapped the same way: 20 px, stroke 2, decorative. Prototype names in comments.
function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

export const ArrowDown = token(LucideArrowDown); // down1: change over 4 weeks went down
export const MoveRight = token(LucideMoveRight); // flat: change over 4 weeks is the same
export const Moon = token(LucideMoon); // moon: Sleep and this lift
