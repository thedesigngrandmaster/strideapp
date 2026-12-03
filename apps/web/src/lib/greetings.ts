export interface GreetingParts {
  lead: string;
  tail: string;
}

const TIRED_GREETINGS = [
  "You made it back",
  "Look who showed up",
  "The comeback is live",
  "Low battery, high courage",
  "Tiny session, real progress",
  "Still here, still moving",
  "A gentle five minutes counts",
];

const DAY_GREETINGS = ["Good morning", "Good afternoon", "Good evening"];

function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86_400_000);
}

/**
 * A small, stable rotation so the greeting varies by day and hour without
 * changing on every render. The name is rendered separately in the primary
 * colour.
 */
export function greetingFor(options: {
  date?: Date;
  studiedToday: boolean;
  streak: number;
}): GreetingParts {
  const date = options.date ?? new Date();
  const hour = date.getHours();
  const index = (dayOfYear(date) * 7 + hour + options.streak) % TIRED_GREETINGS.length;

  if (options.studiedToday) {
    const base = hour < 12 ? DAY_GREETINGS[0] : hour < 18 ? DAY_GREETINGS[1] : DAY_GREETINGS[2];
    return { lead: base, tail: "." };
  }

  if (hour >= 22 || hour < 5) {
    return { lead: TIRED_GREETINGS[index], tail: "." };
  }

  return { lead: TIRED_GREETINGS[index], tail: "." };
}
