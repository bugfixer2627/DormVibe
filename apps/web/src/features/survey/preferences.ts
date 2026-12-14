import type { SurveyAnswer } from "@/shared/types";

export const preferenceFields = {
  vibe: { label: ["Room atmosphere", "房间氛围"], options: {
    cozy: ["Cozy", "温馨"], minimal: ["Minimal", "极简"], social: ["Social", "社交"],
  } },
  activity: { label: ["Main activity", "主要活动"], options: {
    study: ["Study & work", "学习与工作"], rest: ["Rest & recover", "休息与放松"], hangout: ["Hang out", "聚会与娱乐"],
  } },
  palette: { label: ["Colour palette", "配色"], options: {
    warm: ["Warm", "暖色"], cool: ["Cool", "冷色"], bold: ["Bold & mixed", "大胆混搭"], neutral: ["Neutral", "中性色"],
  } },
  density: { label: ["Furniture density", "家具密度"], options: {
    sparse: ["Open and uncluttered", "简洁开阔"], full: ["Full and layered", "丰富有层次"],
  } },
  lighting: { label: ["Lighting", "照明"], options: {
    bright: ["Bright", "明亮"], ambient: ["Ambient", "氛围照明"],
  } },
  budget: { label: ["Budget", "预算"], options: {
    flexible: ["Flexible", "灵活"], low: ["Essential", "基础"], mid: ["Mid-range", "中档"],
    high: ["Premium", "高端"], luxury: ["Luxury", "奢华"],
  } },
} as const;

export type PreferenceField = keyof typeof preferenceFields;
export type RoomPreferences = { [Field in PreferenceField]: keyof (typeof preferenceFields)[Field]["options"] };

export const defaultPreferences: RoomPreferences = {
  vibe: "minimal", activity: "rest", palette: "neutral", density: "sparse", lighting: "bright", budget: "flexible",
};

export function isPreference<Field extends PreferenceField>(field: Field, value: string): value is RoomPreferences[Field] {
  return Object.prototype.hasOwnProperty.call(preferenceFields[field].options, value);
}

export function readPreferences(answers: SurveyAnswer[]): RoomPreferences {
  const selected = new Map(answers.map(({ questionId, optionId }) => [questionId, optionId]));
  function option<Field extends PreferenceField>(field: Field): RoomPreferences[Field] {
    const value = selected.get(field);
    return value && isPreference(field, value) ? value : defaultPreferences[field];
  }
  return {
    vibe: option("vibe"), activity: option("activity"), palette: option("palette"),
    density: option("density"), lighting: option("lighting"), budget: option("budget"),
  };
}

export function roomDnaCode(preferences: RoomPreferences): string {
  const palette = { warm: "W", cool: "C", bold: "B", neutral: "N" }[preferences.palette];
  const budget = { flexible: "", low: "E", mid: "M", high: "P", luxury: "L" }[preferences.budget];
  return `${preferences.vibe === "social" ? "S" : "C"}${preferences.density === "full" ? "F" : "O"}${palette}${budget}`;
}
