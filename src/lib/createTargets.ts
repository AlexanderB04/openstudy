export type CreateTarget =
  | { kind: "course"; semesterDir: string; semesterTitle: string }
  | { kind: "lecture"; courseDir: string; courseTitle: string }
  | { kind: "notebook" }
  | { kind: "personalNote"; notebookDir: string; notebookTitle: string };

export type StudyTarget =
  | { kind: "program" }
  | { kind: "semester"; programDir: string; programTitle: string };

export type SidebarTarget = CreateTarget | StudyTarget;
