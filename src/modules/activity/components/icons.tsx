import { Trash2 as LucideTrash2, type LucideIcon, type LucideProps } from 'lucide-react';
import { ICON_SIZE } from '@/components/icons';

// Lucide icons 3a needs that the shared set (src/components/icons.tsx) does not have, wrapped
// the same way: 20 px, stroke 2, decorative. Prototype names in comments.
function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

export const Trash = token(LucideTrash2); // trash: disconnect deletes the synced data
