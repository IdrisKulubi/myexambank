/**
 * Real examples for the sign-in "live search" demo (from the papers table,
 * Nov 2026): course, its three most recent sittings, and how many papers it has.
 * Keep these truthful — they're shown to students as what the app contains.
 * (Mirrors apps/native/src/lib/demo-papers.ts.)
 */
export type DemoCourse = {
  code: string;
  name: string;
  sittings: [string, string, string];
  paperCount: number;
};

export const DEMO_COURSES: DemoCourse[] = [
  {
    code: "BCM 2206",
    name: "Financial Management II",
    sittings: ["May 2026", "December 2024", "April 2024"],
    paperCount: 40,
  },
  {
    code: "ICS 3102",
    name: "Mobile application development",
    sittings: ["April 2026", "December 2024", "April 2024"],
    paperCount: 9,
  },
  {
    code: "MAT 1105",
    name: "Introduction to Mathematics",
    sittings: ["December 2024", "October 2024", "August 2024"],
    paperCount: 17,
  },
  {
    code: "CNS 3105",
    name: "Network security",
    sittings: ["April 2026", "July 2024", "July 2023"],
    paperCount: 4,
  },
];

/** Library totals shown on the sign-in page. */
export const LIBRARY_TOTALS = { papers: 15923, courses: 1481 };
