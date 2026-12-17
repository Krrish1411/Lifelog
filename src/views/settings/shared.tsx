import type React from "react";
import type { Settings } from "../../types";

export type RenderSectionFn = (
  title: string,
  sub: string,
  body: React.ReactNode,
  span?: boolean,
  className?: string,
  isPro?: boolean,
  previewBadge?: string
) => React.ReactNode;

export type PatchSettingsFn = (p: Partial<Settings>) => void;
