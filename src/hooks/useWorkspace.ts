import { useCallback, useEffect, useState } from "react";
import {
  api,
  type Note,
  type SaveOutcome,
  type SearchFilters,
  type SearchHit,
  type WorkspaceInfo,
} from "../lib/api";

export function useWorkspace() {
  const [info, setInfo] = useState<WorkspaceInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [noteLoading, setNoteLoading] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await api.workspaceInfo();
      setInfo(next);
      setError(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const handleFocus = () => {
      void refresh();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refresh]);

  const openNote = useCallback(async (path: string) => {
    setNoteLoading(true);
    try {
      const next = await api.readNote(path);
      setNote(next);
      setError(null);
    } catch (cause) {
      setError(String(cause));
    } finally {
      setNoteLoading(false);
    }
  }, []);

  const closeNote = useCallback(() => setNote(null), []);

  const createSemester = useCallback(
    async (
      programDir: string,
      term: string,
      year: number,
      number: number | null,
    ) => {
      const semester = await api.createSemester(programDir, term, year, number);
      await refresh();
      return semester;
    },
    [refresh],
  );

  const createProgram = useCallback(
    async (
      title: string,
      degree: string,
      start: number | null,
      area: "studium" | "schule" = "studium",
      schoolType: string | null = null,
    ) => {
      const program = await api.createProgram(
        title,
        degree,
        start,
        undefined,
        area,
        schoolType,
      );
      await refresh();
      return program;
    },
    [refresh],
  );

  const reorderPrograms = useCallback(
    async (dirs: string[]) => {
      await api.reorderPrograms(dirs);
      await refresh();
    },
    [refresh],
  );

  const reorderSemesters = useCallback(
    async (programDir: string, dirs: string[]) => {
      await api.reorderSemesters(programDir, dirs);
      await refresh();
    },
    [refresh],
  );

  const reorderCourses = useCallback(
    async (semesterDir: string, dirs: string[]) => {
      await api.reorderCourses(semesterDir, dirs);
      await refresh();
    },
    [refresh],
  );

  const reorderLectures = useCallback(
    async (courseDir: string, dirs: string[]) => {
      await api.reorderLectures(courseDir, dirs);
      await refresh();
    },
    [refresh],
  );

  const updateCourse = useCallback(
    async (
      courseDir: string,
      title: string,
      lecturer: string | null,
      credits: number | null,
      color: string | null,
      level?: string | null,
      hours?: number | null,
    ) => {
      await api.updateCourse(
        courseDir,
        title,
        lecturer,
        credits,
        color,
        level,
        hours,
      );
      await refresh();
    },
    [refresh],
  );

  const updateNotebook = useCallback(
    async (notebookDir: string, title: string, color: string | null) => {
      await api.updateNotebook(notebookDir, title, color);
      await refresh();
    },
    [refresh],
  );

  const updateProgram = useCallback(
    async (
      programDir: string,
      title: string,
      degree: string,
      start: number,
      schoolType?: string | null,
    ) => {
      await api.updateProgram(
        programDir,
        title,
        degree,
        start,
        undefined,
        schoolType,
      );
      await refresh();
    },
    [refresh],
  );

  const updateSemester = useCallback(
    async (
      semesterDir: string,
      term: string,
      year: number,
      number: number | null,
    ) => {
      await api.updateSemester(semesterDir, term, year, number);
      await refresh();
    },
    [refresh],
  );

  const createCourse = useCallback(
    async (
      semesterDir: string,
      title: string,
      lecturer?: string,
      level?: string | null,
      hours?: number | null,
    ) => {
      const course = await api.createCourse(
        semesterDir,
        title,
        lecturer,
        level,
        hours,
      );
      await refresh();
      return course;
    },
    [refresh],
  );

  const createLecture = useCallback(
    async (courseDir: string, title: string, template?: string | null) => {
      const created = await api.createLecture(courseDir, title, template);
      await refresh();
      setNote(created);
      return created;
    },
    [refresh],
  );

  const createNotebook = useCallback(
    async (title: string) => {
      const notebook = await api.createNotebook(title);
      await refresh();
      return notebook;
    },
    [refresh],
  );

  const createPersonalNote = useCallback(
    async (notebookDir: string, title: string) => {
      const created = await api.createPersonalNote(notebookDir, title);
      await refresh();
      setNote(created);
      return created;
    },
    [refresh],
  );

  const createDailyNote = useCallback(
    async (notebookDir: string) => {
      const created = await api.createDailyNote(notebookDir);
      await refresh();
      setNote(created);
      return created;
    },
    [refresh],
  );

  const saveNote = useCallback(
    async (args: Parameters<typeof api.saveNote>[0]): Promise<SaveOutcome> => {
      const outcome = await api.saveNote(args);
      if (!outcome.conflict && outcome.note) {
        const saved = outcome.note;
        setNote((current) =>
          current && current.path === saved.path ? saved : current,
        );
        void refresh();
      }
      return outcome;
    },
    [refresh],
  );

  const moveNote = useCallback(
    async (notePath: string, targetDir: string) => {
      const moved = await api.moveNote(notePath, targetDir);
      setNote(moved);
      await refresh();
      return moved;
    },
    [refresh],
  );

  const deleteEntry = useCallback(
    async (path: string) => {
      await api.deleteEntry(path);
      setNote((current) => {
        if (!current) {
          return current;
        }
        return current.path === path || current.path.startsWith(`${path}/`)
          ? null
          : current;
      });
      await refresh();
    },
    [refresh],
  );

  const changeWorkspace = useCallback(async (path: string) => {
    const next = await api.setWorkspace(path);
    setInfo(next);
    setNote(null);
    setError(null);
  }, []);

  const search = useCallback(
    (query: string, filters?: SearchFilters): Promise<SearchHit[]> =>
      api.searchNotes(query, 20, filters),
    [],
  );

  const listTags = useCallback((): Promise<string[]> => api.listTags(), []);

  return {
    info,
    loading,
    error,
    note,
    noteLoading,
    refresh,
    openNote,
    closeNote,
    createSemester,
    createProgram,
    reorderPrograms,
    reorderSemesters,
    reorderCourses,
    reorderLectures,
    updateCourse,
    updateNotebook,
    updateProgram,
    updateSemester,
    createCourse,
    createLecture,
    createNotebook,
    createPersonalNote,
    createDailyNote,
    saveNote,
    moveNote,
    deleteEntry,
    changeWorkspace,
    search,
    listTags,
  };
}
