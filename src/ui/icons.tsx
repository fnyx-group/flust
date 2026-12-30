import type { LucideIcon } from 'lucide-react-native';
import Archive from 'lucide-react-native/icons/archive';
import AppWindow from 'lucide-react-native/icons/app-window';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import Ban from 'lucide-react-native/icons/ban';
import Bell from 'lucide-react-native/icons/bell';
import BookOpen from 'lucide-react-native/icons/book-open';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ExternalLink from 'lucide-react-native/icons/external-link';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import FileText from 'lucide-react-native/icons/file-text';
import Globe from 'lucide-react-native/icons/globe';
import HeartHandshake from 'lucide-react-native/icons/heart-handshake';
import House from 'lucide-react-native/icons/house';
import Info from 'lucide-react-native/icons/info';
import KeyRound from 'lucide-react-native/icons/key-round';
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole';
import LockOpen from 'lucide-react-native/icons/lock-open';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Minus from 'lucide-react-native/icons/minus';
import Orbit from 'lucide-react-native/icons/orbit';
import Phone from 'lucide-react-native/icons/phone';
import Plus from 'lucide-react-native/icons/plus';
import Share from 'lucide-react-native/icons/share';
import Shield from 'lucide-react-native/icons/shield';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Signpost from 'lucide-react-native/icons/signpost';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import SquarePen from 'lucide-react-native/icons/square-pen';
import SunMoon from 'lucide-react-native/icons/sun-moon';
import Timer from 'lucide-react-native/icons/timer';
import TriangleExclamationPoint from 'lucide-react-native/icons/triangle-exclamation-point';
import UserRound from 'lucide-react-native/icons/user-round';
import X from 'lucide-react-native/icons/x';
import type { ComponentType } from 'react';

import { sizes } from '@/ui/theme';

export type IconProps = {
  color: string;
  size?: number;
};

export type Icon = ComponentType<IconProps>;

// One stroke for every icon, on the 24 unit grid they are drawn on.
const STROKE_WIDTH = 1.75;

// The icons of the app, named after what they are for, so that a use changes its drawing here only.
// Each drawing is imported from its own file: the package's index would put its few thousand icons
// in the bundle. ESLint refuses the package anywhere else (docs/decisions/0066-lucide-icons.md).
function icon(Drawing: LucideIcon): Icon {
  return function LineIcon({ color, size = sizes.icon }: IconProps) {
    return <Drawing color={color} size={size} strokeWidth={STROKE_WIDTH} />;
  };
}

// Navigation.
export const BackIcon = icon(ArrowLeft);
export const CloseIcon = icon(X);
export const OpenIcon = icon(ChevronRight);
export const ExpandIcon = icon(ChevronDown);
export const LeaveIcon = icon(ArrowUpRight);
export const PreviousMonthIcon = icon(ChevronLeft);
export const NextMonthIcon = icon(ChevronRight);
export const HomeIcon = icon(House);
export const JournalIcon = icon(BookOpen);
export const RanksIcon = icon(Orbit);
export const SettingsIcon = icon(SlidersHorizontal);

// Actions.
export const PlusIcon = icon(Plus);
export const MinusIcon = icon(Minus);
export const CheckIcon = icon(Check);
export const ShareIcon = icon(Share);
export const DirectoryIcon = icon(ExternalLink);
export const PhoneIcon = icon(Phone);
export const MessageIcon = icon(MessageCircle);

// What a row, a card or a tag is about.
export const CheckInIcon = icon(SquarePen);
export const CountdownIcon = icon(Timer);
export const CalendarIcon = icon(CalendarDays);
export const ReasonsIcon = icon(Signpost);
export const TrustedPersonIcon = icon(UserRound);
export const RemindersIcon = icon(Bell);
export const HiddenIcon = icon(EyeOff);
export const ShownIcon = icon(Eye);
export const LockIcon = icon(LockKeyhole);
export const UnlockedIcon = icon(LockOpen);
export const DiscreetIcon = icon(AppWindow);
export const LanguageIcon = icon(Globe);
export const ThemeIcon = icon(SunMoon);
export const FilterIcon = icon(Shield);
export const FilterOnIcon = icon(ShieldCheck);
export const BlocksIcon = icon(Ban);
export const SupportIcon = icon(HeartHandshake);
export const InfoIcon = icon(Info);
export const DataIcon = icon(Archive);
export const LicenseIcon = icon(FileText);
export const PassphraseIcon = icon(KeyRound);
export const WarningIcon = icon(TriangleExclamationPoint);
