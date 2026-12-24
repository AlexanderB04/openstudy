export type StudyArea = "studium" | "schule";

export type CreateTarget =
  | {
      kind: "course";
      semesterDir: string;
      semesterTitle: string;
      area?: string;
    }
  | {
      kind: "lecture";
      courseDir: string;
      courseTitle: string;
      area?: string;
    }
  | { kind: "notebook" }
  | { kind: "personalNote"; notebookDir: string; notebookTitle: string };

export type StudyTarget =
  | { kind: "program"; area?: StudyArea }
  | {
      kind: "semester";
      programDir: string;
      programTitle: string;
      area?: StudyArea;
    };

export type SidebarTarget = CreateTarget | StudyTarget;
