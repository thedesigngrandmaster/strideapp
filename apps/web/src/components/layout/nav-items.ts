import {
  Compass,
  House,
  Library,
  ListChecks,
  Sparkles,
  TrendingUp,
  type IconType,
} from "@/components/icons";
import { routeSeo } from "@/lib/seo";

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: IconType;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/today/",
    label: "Today",
    shortLabel: "Today",
    icon: House,
    description: "Your daily stride",
  },
  {
    href: "/ask/",
    label: "Ask your library",
    shortLabel: "Ask",
    icon: Sparkles,
    description: "Grounded answers",
  },
  {
    href: "/library/",
    label: "Library",
    shortLabel: "Library",
    icon: Library,
    description: "Drive documents",
  },
  {
    href: "/study/",
    label: "Study path",
    shortLabel: "Study",
    icon: Compass,
    description: "What to do next",
  },
  {
    href: "/quiz/",
    label: "Quizzes",
    shortLabel: "Quiz",
    icon: ListChecks,
    description: "Practice weak topics",
  },
  {
    href: "/progress/",
    label: "Progress",
    shortLabel: "Progress",
    icon: TrendingUp,
    description: "Mastery & streaks",
  },
];

export const MOBILE_NAV_ITEMS = [
  NAV_ITEMS[0],
  NAV_ITEMS[2],
  NAV_ITEMS[1],
  NAV_ITEMS[3],
  NAV_ITEMS[5],
];

export function pageTitle(pathname: string): string {
  return routeSeo(pathname).label;
}
