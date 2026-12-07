import {
  currentTier,
  eventTime,
  type LogEntry,
  type Stage,
  type Ticket,
  type Tier,
} from "./prototype.ts";

export interface FeedbackContext {
  environment: string;
  impact: string;
  expectation: string;
}
export interface StoredFile {
  id: string;
  name: string;
  size: number;
  type: string;
}
export type MaterialFile = File | StoredFile;
export interface MaterialBatch {
  id: string;
  action: string;
  stage: Stage;
  tier: Tier;
  actor: string;
  at: string;
  description: string;
  files: MaterialFile[];
}
export function blankContext(): FeedbackContext {
  return { environment: "", impact: "", expectation: "" };
}
export function excerpt(text: string, length = 150) {
  return text.length > length ? text.slice(0, length) + "…" : text;
}
export function fileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
export function fileCount(t: Ticket) {
  if (t.summary) return t.attachmentCount || 0;
  return (t.materials || []).reduce((n, b) => n + b.files.length, 0);
}
export function attachMaterials(
  t: Ticket,
  entry: LogEntry,
  description: string,
  files: MaterialFile[],
) {
  if (!description && !files.length) return;
  const batch: MaterialBatch = {
    id: t.id + "-M" + ((t.materials?.length || 0) + 1),
    action: entry.action,
    actor: entry.actor,
    at: entry.at,
    stage:
      entry.action === "收件登记"
        ? "一线初筛"
        : entry.flow
          ? entry.flow.from.stage === "待接单"
            ? entry.flow.to.stage
            : entry.flow.from.stage
          : t.stage,
    tier: entry.tier || currentTier(t),
    description,
    files: [...files],
  };
  const batches = (t.materials ??= []);
  batches.push(batch);
  entry.materialId = batch.id;
}
export function supplement(
  t: Ticket,
  actor: string,
  description: string,
  files: MaterialFile[],
) {
  if (!description && !files.length) return;
  const entry: LogEntry = {
    at: eventTime(),
    tier: currentTier(t),
    actor,
    action: "补充反馈材料",
    detail: excerpt(description) || "补充附件 " + files.length + " 份",
  };
  attachMaterials(t, entry, description, files);
  t.logs.push(entry);
}
