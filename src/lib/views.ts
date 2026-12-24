export const CONTENT_VIEWS = ["notes", "scripts", "cards", "tasks"] as const;
export type ContentView = (typeof CONTENT_VIEWS)[number];

export type View =
  | "today"
  | "calendar"
  | "progress"
  | "home"
  | "roadmap"
  | "settings"
  | "literature"
  | ContentView;
