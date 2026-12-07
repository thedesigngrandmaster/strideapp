import type { ComponentPropsWithoutRef, ComponentType } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  AiChat02Icon,
  AppleIcon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  AttachmentIcon,
  Award01Icon,
  BellIcon,
  BookOpen01Icon,
  CameraIcon,
  EraserIcon,
  PencilIcon,
  VideoIcon,
  YoutubeIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  Cancel01Icon,
  Cards01Icon,
  CancelCircleIcon,
  CheckIcon,
  CheckmarkCircle02Icon,
  ChevronRightIcon,
  CircleIcon,
  Clock01Icon,
  CloudIcon,
  CloudOffIcon,
  Compass01Icon,
  DatabaseIcon,
  Download01Icon,
  ExternalLinkIcon,
  FileTextIcon,
  FlameIcon,
  FolderOpenIcon,
  GithubIcon,
  GlobeIcon,
  GraduationCapIcon,
  HardDriveIcon,
  House01Icon,
  InfoIcon,
  KeyRoundIcon,
  LaptopIcon,
  LibraryIcon,
  Link01Icon,
  ListChecksIcon,
  LoaderCircleIcon,
  LockIcon,
  Logout01Icon,
  Mail01Icon,
  Menu01Icon,
  MonitorIcon,
  Moon02Icon,
  PinIcon,
  PinOffIcon,
  PlayIcon,
  PlusSignIcon,
  QuoteIcon,
  RefreshCwIcon,
  RotateLeft01Icon,
  SaveIcon,
  School01Icon,
  Search01Icon,
  SendIcon,
  Settings01Icon,
  ShieldCheckIcon,
  SkipForwardIcon,
  SmartphoneIcon,
  SnowflakeIcon,
  SparklesIcon,
  Sun02Icon,
  Target01Icon,
  TrashIcon,
  TrendingUpIcon,
  TrophyIcon,
  Upload01Icon,
  UserIcon,
  Wifi01Icon,
  WifiOff01Icon,
  ZapIcon,
} from "@hugeicons/core-free-icons";

export type IconType = ComponentType<IconProps>;

type IconProps = Omit<ComponentPropsWithoutRef<typeof HugeiconsIcon>, "icon">;

function icon(source: IconSvgElement) {
  return function IconComponent(props: IconProps) {
    return <HugeiconsIcon icon={source} strokeWidth={1.5} {...props} />;
  };
}

export const Apple = icon(AppleIcon);
export const ArrowLeft = icon(ArrowLeft01Icon);
export const ArrowRight = icon(ArrowRight01Icon);
export const Attachment = icon(AttachmentIcon);
export const Award = icon(Award01Icon);
export const Bell = icon(BellIcon);
export const BookOpen = icon(BookOpen01Icon);
export const Camera = icon(CameraIcon);
export const Chat = icon(AiChat02Icon);
export const Eraser = icon(EraserIcon);
export const Pencil = icon(PencilIcon);
export const Video = icon(VideoIcon);
export const Youtube = icon(YoutubeIcon);
export const CalendarClock = icon(CalendarClockIcon);
export const CalendarDays = icon(CalendarDaysIcon);
export const Check = icon(CheckIcon);
export const Cards = icon(Cards01Icon);
export const CheckCircle2 = icon(CheckmarkCircle02Icon);
export const ChevronRight = icon(ChevronRightIcon);
export const Circle = icon(CircleIcon);
export const Clock = icon(Clock01Icon);
export const Cloud = icon(CloudIcon);
export const CloudOff = icon(CloudOffIcon);
export const Compass = icon(Compass01Icon);
export const Database = icon(DatabaseIcon);
export const Download = icon(Download01Icon);
export const ExternalLink = icon(ExternalLinkIcon);
export const FileText = icon(FileTextIcon);
export const Flame = icon(FlameIcon);
export const FolderOpen = icon(FolderOpenIcon);
export const Github = icon(GithubIcon);
export const Globe = icon(GlobeIcon);
export const GraduationCap = icon(GraduationCapIcon);
export const HardDrive = icon(HardDriveIcon);
export const House = icon(House01Icon);
export const Info = icon(InfoIcon);
export const KeyRound = icon(KeyRoundIcon);
export const Laptop = icon(LaptopIcon);
export const Library = icon(LibraryIcon);
export const LinkIcon = icon(Link01Icon);
export const ListChecks = icon(ListChecksIcon);
export const Loader2 = icon(LoaderCircleIcon);
export const Lock = icon(LockIcon);
export const LogOut = icon(Logout01Icon);
export const Mail = icon(Mail01Icon);
export const Menu = icon(Menu01Icon);
export const Monitor = icon(MonitorIcon);
export const Moon = icon(Moon02Icon);
export const Pin = icon(PinIcon);
export const PinOff = icon(PinOffIcon);
export const Play = icon(PlayIcon);
export const Plus = icon(PlusSignIcon);
export const Quote = icon(QuoteIcon);
export const RefreshCw = icon(RefreshCwIcon);
export const RotateCcw = icon(RotateLeft01Icon);
export const Save = icon(SaveIcon);
export const School = icon(School01Icon);
export const Search = icon(Search01Icon);
export const Send = icon(SendIcon);
export const Settings = icon(Settings01Icon);
export const ShieldCheck = icon(ShieldCheckIcon);
export const SkipForward = icon(SkipForwardIcon);
export const Smartphone = icon(SmartphoneIcon);
export const Snowflake = icon(SnowflakeIcon);
export const Sparkles = icon(SparklesIcon);
export const Sun = icon(Sun02Icon);
export const Target = icon(Target01Icon);
export const Trash2 = icon(TrashIcon);
export const TrendingUp = icon(TrendingUpIcon);
export const Trophy = icon(TrophyIcon);
export const Upload = icon(Upload01Icon);
export const User = icon(UserIcon);
export const Wifi = icon(Wifi01Icon);
export const WifiOff = icon(WifiOff01Icon);
export const X = icon(Cancel01Icon);
export const XCircle = icon(CancelCircleIcon);
export const Zap = icon(ZapIcon);
