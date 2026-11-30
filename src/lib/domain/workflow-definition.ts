export const WORKFLOW_OWNERS = ["NTX", "AMZ"] as const;
export type Owner = (typeof WORKFLOW_OWNERS)[number];

export const WORKFLOW_OWNER_LABEL: Record<Owner, string> = { NTX: "Netex", AMZ: "Cliente" };

export interface WorkflowStep {
  key: string;
  name: string;
  owner: Owner;
  offset: number;
}

export interface WorkflowStage {
  steps: WorkflowStep[];
}

export const STANDARD_WORKFLOW: WorkflowStage[] = [
  { steps: [{ key: "amz_storyboard", owner: "AMZ", name: "Storyboard", offset: 0 }] },
  {
    steps: [
      { key: "ntx_ready_to_script", owner: "NTX", name: "Ready to script", offset: 0 },
      { key: "ntx_script_drafting", owner: "NTX", name: "Script drafting", offset: 10 },
      { key: "ntx_script_review", owner: "NTX", name: "Script review", offset: 0 },
      { key: "amz_script_review", owner: "AMZ", name: "Script review", offset: 2 },
      { key: "ntx_internal_validation", owner: "NTX", name: "Internal validation", offset: 0 },
    ],
  },
  {
    steps: [
      { key: "ntx_dg_ready", owner: "NTX", name: "DG ready to produce", offset: 0 },
      { key: "ntx_dg_production", owner: "NTX", name: "DG production", offset: 10 },
      { key: "ntx_lms_ready_qa", owner: "NTX", name: "LMS ready to QA", offset: 0 },
      { key: "ntx_qa_review", owner: "NTX", name: "QA review", offset: 2 },
      { key: "ntx_qa_fixing", owner: "NTX", name: "QA fixing", offset: 3 },
    ],
  },
  {
    steps: [
      { key: "amz_production_review", owner: "AMZ", name: "Production review", offset: 2 },
      { key: "ntx_final_corrections", owner: "NTX", name: "Final corrections", offset: 5 },
      { key: "amz_final_validation", owner: "AMZ", name: "Final validation", offset: 1 },
      { key: "ntx_ready_to_publish", owner: "NTX", name: "Ready to publish", offset: 2 },
    ],
  },
];
