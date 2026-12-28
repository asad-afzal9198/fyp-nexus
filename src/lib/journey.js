// The FYP journey: the visual signature of the app.
// Each station covers one or more backend group statuses.
export const STATIONS = [
  { key: "group", label: "Form group", statuses: ["FORMING"] },
  { key: "supervisor", label: "Find supervisor", statuses: ["SEEKING_SUPERVISOR"] },
  { key: "proposal", label: "Proposal", statuses: ["SUPERVISOR_ASSIGNED", "PROPOSAL_SUBMITTED", "REVISION_REQUIRED"] },
  { key: "build", label: "Build", statuses: ["IN_DEVELOPMENT"] },
  { key: "evaluation", label: "Evaluation", statuses: ["MID_EVALUATION", "FINAL_EVALUATION"] },
  { key: "archive", label: "Archive", statuses: ["COMPLETED", "ARCHIVED"] },
];

// Position of a group on the journey
export function stationIndex(status) {
  const i = STATIONS.findIndex((s) => s.statuses.includes(status));
  return i === -1 ? 0 : i;
}

// Status names as the user sees them
export const STATUS_LABEL = {
  FORMING: "Forming group",
  SEEKING_SUPERVISOR: "Looking for a supervisor",
  SUPERVISOR_ASSIGNED: "Supervisor assigned",
  PROPOSAL_SUBMITTED: "Proposal under review",
  REVISION_REQUIRED: "Proposal needs revision",
  IN_DEVELOPMENT: "In development",
  MID_EVALUATION: "Mid evaluation",
  FINAL_EVALUATION: "Final evaluation",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};
