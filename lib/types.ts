export type ManualImage = {
  id: string;
  source: string;
  page: number;
  kind: string;
  url: string;
  caption: string;
  reason?: string;
};

export type ManualChunk = {
  id: string;
  source: string;
  page: number;
  section: string;
  text: string;
  image_ids: string[];
  visual_keywords: string[];
  annotation?: boolean;
};

export type ManualPage = {
  source: string;
  page: number;
  section: string;
  text: string;
  tables: string[];
  images: string[];
  visual_keywords: string[];
};

export type ManualIndex = {
  version: number;
  generated_by: string;
  sources: string[];
  pages: ManualPage[];
  chunks: ManualChunk[];
  images: ManualImage[];
};

export type Citation = {
  source: string;
  page: number;
  section: string;
};

export type EvidenceSnippet = {
  source: string;
  page: number;
  section: string;
  snippets: string[];
};

export type VisualHelper =
  | {
      type: "wiring";
      title: string;
      process: string;
      positive: string;
      negative: string;
      notes: string[];
    }
  | {
      type: "duty-cycle";
      title: string;
      process: string;
      inputVoltage: string;
      amperage: number;
      dutyCyclePercent: number;
      weldMinutes: number;
      restMinutes: number;
      citation: Citation;
    }
  | {
      type: "flowchart";
      title: string;
      issue: string;
      steps: string[];
      citation?: Citation;
    }
  | {
      type: "selection-chart";
      title: string;
      source: string;
      page: number;
      reason: string;
      citation: Citation;
    };

export type AgentAnswer = {
  answer: string;
  steps: string[];
  safetyWarning?: string;
  citations: Citation[];
  evidence: EvidenceSnippet[];
  images: ManualImage[];
  visualHelpers: VisualHelper[];
  confidence: "high" | "medium" | "low";
};
