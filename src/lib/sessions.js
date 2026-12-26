// The session admin pages open with: the active one, or the most recent
export const defaultSessionId = (sessions = []) => (sessions.find((s) => s.status === "ACTIVE") || sessions[0])?.id || "";
