export type PromptAgentId = "Mastermind" | "Workhorse" | "Devil's Advocate";

export type PromptTemplateId =
  | "college-festivals"
  | "weddings"
  | "corporate-events"
  | "technical-workshops"
  | "birthday-parties";

export interface MastermindSimpleConfig {
  planningStyle: "Balanced" | "Detailed" | "Fast";
  taskDetail: "Basic" | "Detailed";
  priorityApproach: "Balanced" | "Deadline-focused";
  focusAreas: string[];
}

export interface WorkhorseSimpleConfig {
  budgetApproach: "Cost-conscious" | "Balanced" | "Quality-focused";
  scheduleDetail: "Standard" | "Detailed";
  resourcePlanning: "Essential" | "Comprehensive";
  focusAreas: string[];
}

export interface DevilsAdvocateSimpleConfig {
  reviewStrictness: "Standard" | "Strict" | "Very Strict";
  riskAssessment: "Standard" | "Comprehensive";
  budgetVerification: "Standard" | "Strict";
  focusAreas: string[];
}

export type AgentSimpleConfig =
  | MastermindSimpleConfig
  | WorkhorseSimpleConfig
  | DevilsAdvocateSimpleConfig;

export interface PromptVersionRecord {
  promptId: string;
  agent: PromptAgentId;
  eventId: string;
  userId?: string;
  versionNumber: number;
  promptContent: string;
  customInstructions: string;
  simpleConfig: AgentSimpleConfig;
  templateId?: PromptTemplateId;
  createdAt: string;
  updatedAt: string;
  author: string;
  changeNote?: string;
  isActive: boolean;
}

export interface AgentPromptState {
  agent: PromptAgentId;
  activeVersion: PromptVersionRecord;
  versions: PromptVersionRecord[];
}

export interface EventPromptBundle {
  eventId: string;
  mastermind: AgentPromptState;
  workhorse: AgentPromptState;
  devilsAdvocate: AgentPromptState;
}

export interface RuntimeAgentPromptConfig {
  agent: PromptAgentId;
  promptContent: string;
  customInstructions: string;
  simpleConfig: AgentSimpleConfig;
  versionNumber: number;
  templateId?: PromptTemplateId;
}

export interface RuntimePromptBundle {
  mastermind?: RuntimeAgentPromptConfig;
  workhorse?: RuntimeAgentPromptConfig;
  devilsAdvocate?: RuntimeAgentPromptConfig;
}

export interface PromptTemplateDefinition {
  id: PromptTemplateId;
  name: string;
  description: string;
  mastermind: {
    simpleConfig: MastermindSimpleConfig;
    promptContent: string;
    customInstructions: string;
  };
  workhorse: {
    simpleConfig: WorkhorseSimpleConfig;
    promptContent: string;
    customInstructions: string;
  };
  devilsAdvocate: {
    simpleConfig: DevilsAdvocateSimpleConfig;
    promptContent: string;
    customInstructions: string;
  };
}

export interface PromptTestResult {
  agent: PromptAgentId;
  mode: "live-ai" | "demo-engine" | "fallback-demo";
  modeReason: string;
  executionStatus: "Passed" | "Needs Correction" | "Failed";
  validationResult: {
    valid: boolean;
    message: string;
  };
  durationMs: number;
  testInput: unknown;
  agentOutput: unknown;
  systemPromptPreview: string;
  error?: string;
}
