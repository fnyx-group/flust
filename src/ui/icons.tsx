import type { LucideIcon } from 'lucide-react-native';
import Archive from 'lucide-react-native/icons/archive';
import ArchiveArrowUp from 'lucide-react-native/icons/archive-arrow-up';
import AppWindow from 'lucide-react-native/icons/app-window';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import AudioLines from 'lucide-react-native/icons/audio-lines';
import Bell from 'lucide-react-native/icons/bell';
import BellOff from 'lucide-react-native/icons/bell-off';
import BookOpen from 'lucide-react-native/icons/book-open';
import Bug from 'lucide-react-native/icons/bug';
import ChartNoAxesColumn from 'lucide-react-native/icons/chart-no-axes-column';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Clock from 'lucide-react-native/icons/clock';
import CodeXml from 'lucide-react-native/icons/code-xml';
import Download from 'lucide-react-native/icons/download';
import ExternalLink from 'lucide-react-native/icons/external-link';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import FileBraces from 'lucide-react-native/icons/file-braces';
import FileLock from 'lucide-react-native/icons/file-lock';
import FileText from 'lucide-react-native/icons/file-text';
import Files from 'lucide-react-native/icons/files';
import Focus from 'lucide-react-native/icons/focus';
import FolderOpen from 'lucide-react-native/icons/folder-open';
import Globe from 'lucide-react-native/icons/globe';
import HardDrive from 'lucide-react-native/icons/hard-drive';
import Heart from 'lucide-react-native/icons/heart';
import HeartHandshake from 'lucide-react-native/icons/heart-handshake';
import House from 'lucide-react-native/icons/house';
import Info from 'lucide-react-native/icons/info';
import KeyRound from 'lucide-react-native/icons/key-round';
import Link2Off from 'lucide-react-native/icons/link-2-off';
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole';
import LockOpen from 'lucide-react-native/icons/lock-open';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Minus from 'lucide-react-native/icons/minus';
import Moon from 'lucide-react-native/icons/moon';
import Orbit from 'lucide-react-native/icons/orbit';
import PenLine from 'lucide-react-native/icons/pen-line';
import Phone from 'lucide-react-native/icons/phone';
import Plus from 'lucide-react-native/icons/plus';
import Quote from 'lucide-react-native/icons/quote';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import Settings from 'lucide-react-native/icons/settings';
import Shapes from 'lucide-react-native/icons/shapes';
import Share from 'lucide-react-native/icons/share';
import Shield from 'lucide-react-native/icons/shield';
import ShieldAlert from 'lucide-react-native/icons/shield-alert';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Signpost from 'lucide-react-native/icons/signpost';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Sprout from 'lucide-react-native/icons/sprout';
import SquarePen from 'lucide-react-native/icons/square-pen';
import Sun from 'lucide-react-native/icons/sun';
import SunMoon from 'lucide-react-native/icons/sun-moon';
import Timer from 'lucide-react-native/icons/timer';
import Trash from 'lucide-react-native/icons/trash';
import TriangleExclamationPoint from 'lucide-react-native/icons/triangle-exclamation-point';
import Undo2 from 'lucide-react-native/icons/undo-2';
import Users from 'lucide-react-native/icons/users';
import Video from 'lucide-react-native/icons/video';
import WavesHorizontal from 'lucide-react-native/icons/waves-horizontal';
import X from 'lucide-react-native/icons/x';
import Zap from 'lucide-react-native/icons/zap';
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
export const NextIcon = icon(ArrowRight);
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
export const UrgeIcon = icon(AudioLines);
export const WriteIcon = icon(PenLine);
export const DownloadIcon = icon(Download);
export const FolderIcon = icon(FolderOpen);
export const RestoreDataIcon = icon(RotateCcw);
export const UndoIcon = icon(Undo2);
export const RestartIcon = icon(RefreshCw);
export const ShareIcon = icon(Share);
export const DirectoryIcon = icon(ExternalLink);
export const TrashIcon = icon(Trash);
export const PhoneIcon = icon(Phone);
export const MessageIcon = icon(MessageCircle);

// What a row, a card or a tag is about.
export const CheckInIcon = icon(SquarePen);
export const EveningIcon = icon(Moon);
export const QuoteIcon = icon(Quote);
export const ClockIcon = icon(Clock);
export const CountdownIcon = icon(Timer);
export const CalendarIcon = icon(CalendarDays);
export const CollectionIcon = icon(Shapes);
export const StatisticsIcon = icon(ChartNoAxesColumn);
export const ReasonsIcon = icon(Signpost);
export const RemindersIcon = icon(Bell);
export const RemindersOffIcon = icon(BellOff);
export const HiddenIcon = icon(EyeOff);
export const ShownIcon = icon(Eye);
export const DeviceIcon = icon(Smartphone);
export const LockIcon = icon(LockKeyhole);
export const UnlockedIcon = icon(LockOpen);
export const DiscreetIcon = icon(AppWindow);
export const LanguageIcon = icon(Globe);
export const ThemeIcon = icon(SunMoon);
export const LightThemeIcon = icon(Sun);
export const DarkThemeIcon = icon(Moon);
export const FilterIcon = icon(Shield);
export const FilterOnIcon = icon(ShieldCheck);
export const VideoIcon = icon(Video);
export const SystemSettingsIcon = icon(Settings);
export const SupportIcon = icon(HeartHandshake);
export const InfoIcon = icon(Info);
export const DataIcon = icon(Archive);
export const BackupIcon = icon(FileLock);
export const RestoreIcon = icon(ArchiveArrowUp);
export const ExportIcon = icon(FileBraces);
export const LicensesIcon = icon(Files);
export const LicenseIcon = icon(FileText);
export const ErrorReportIcon = icon(Bug);
export const CodeIcon = icon(CodeXml);
export const PassphraseIcon = icon(KeyRound);
export const WarningIcon = icon(TriangleExclamationPoint);
export const StorageIcon = icon(HardDrive);
export const NoLinkIcon = icon(Link2Off);
export const FilterLeftIcon = icon(ShieldAlert);
export const WaveIcon = icon(WavesHorizontal);

// The reasons to quit.
export const LovedOnesIcon = icon(Users);
export const EnergyIcon = icon(Zap);
export const SelfEsteemIcon = icon(Heart);
export const SleepIcon = icon(Moon);
export const FocusIcon = icon(Focus);
export const RelationshipIcon = icon(HeartHandshake);
export const ConfidenceIcon = icon(Sprout);
