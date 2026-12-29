import * as React from 'react';
import {
  Activity as LucideActivity,
  ArrowLeft as LucideArrowLeft,
  Calendar as LucideCalendar,
  Check as LucideCheck,
  ChevronRight as LucideChevronRight,
  CircleAlert as LucideCircleAlert,
  CircleCheck as LucideCircleCheck,
  CloudOff as LucideCloudOff,
  Download as LucideDownload,
  FileText as LucideFileText,
  Globe as LucideGlobe,
  KeyRound as LucideKeyRound,
  Minus as LucideMinus,
  ShieldCheck as LucideShieldCheck,
  Trash2 as LucideTrash2,
  Vibrate as LucideVibrate,
  Volume2 as LucideVolume2,
  VolumeX as LucideVolumeX,
  Eye as LucideEye,
  EyeOff as LucideEyeOff,
  Mail as LucideMail,
  Plus as LucidePlus,
  RefreshCw as LucideRefreshCw,
  SlidersHorizontal as LucideSlidersHorizontal,
  SunMoon as LucideSunMoon,
  Smartphone as LucideSmartphone,
  TrendingUp as LucideTrendingUp,
  TriangleAlert as LucideTriangleAlert,
  X as LucideX,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react';

/** Icon sizes in px: 20 everywhere, 24 in the tab island (DESIGN.md). Stroke is always 2. */
export const ICON_SIZE = { md: 20, island: 24 } as const;

function token(Icon: LucideIcon) {
  function TokenIcon({ size = ICON_SIZE.md, strokeWidth = 2, ...rest }: LucideProps) {
    // Decorative by default: the label lives in text or in the button's aria-label.
    return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} {...rest} />;
  }
  TokenIcon.displayName = Icon.displayName ?? 'Icon';
  return TokenIcon;
}

// Names follow Lucide; the comment says where the prototypes use it.
export const Calendar = token(LucideCalendar); // Today tab
export const TrendingUp = token(LucideTrendingUp); // Progress tab
export const Activity = token(LucideActivity); // Activity tab
export const SlidersHorizontal = token(LucideSlidersHorizontal); // Settings tab
export const Plus = token(LucidePlus);
export const ArrowLeft = token(LucideArrowLeft); // back
export const Check = token(LucideCheck);
export const X = token(LucideX);
export const ChevronRight = token(LucideChevronRight);
export const CloudOff = token(LucideCloudOff); // offline
export const TriangleAlert = token(LucideTriangleAlert); // warning
export const CircleAlert = token(LucideCircleAlert); // info and field errors
export const CircleCheck = token(LucideCircleCheck);
export const Mail = token(LucideMail);
export const Eye = token(LucideEye);
export const EyeOff = token(LucideEyeOff);
export const RefreshCw = token(LucideRefreshCw); // Try again
export const Smartphone = token(LucideSmartphone); // install hint
export const Download = token(LucideDownload); // 4h Export
export const FileText = token(LucideFileText); // 4a Terms
export const Globe = token(LucideGlobe); // 4a Time zone
export const KeyRound = token(LucideKeyRound); // 4a Change password
export const Minus = token(LucideMinus); // 4a days stepper
export const ShieldCheck = token(LucideShieldCheck); // 4a Privacy policy
export const Trash2 = token(LucideTrash2); // 4a, 4i Delete
export const Vibrate = token(LucideVibrate); // 4a Haptics
export const SunMoon = token(LucideSunMoon); // 4a Theme
export const Volume2 = token(LucideVolume2); // the website's sound switch, on
export const VolumeX = token(LucideVolumeX); // and off
