export const STATUSES = ["backlog", "todo", "in_progress", "in_review", "done", "canceled"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = {
  backlog: "Backlog", todo: "Todo", in_progress: "In progress", in_review: "In review", done: "Done", canceled: "Canceled",
};
export const OPEN_STATUSES: Status[] = ["backlog", "todo", "in_progress", "in_review"];

export const PRIORITIES = [0, 1, 2, 3, 4] as const;
export const PRIORITY_LABEL = ["No priority", "Urgent", "High", "Medium", "Low"];

export const PROJECT_STATUSES = ["planned", "active", "paused", "completed"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: "Planned", active: "Active", paused: "Paused", completed: "Completed",
};

export const COLORS = ["#2f7d5b", "#3b6fb6", "#b8622b", "#8a4fa3", "#d1453b", "#a08019", "#2b8a94", "#6b7280"];
export const PAGE_SIZE = 50;
