"use client";

import { createContext, useContext } from "react";

// The workspace layout loads the group once and shares it with every tab
export const WorkspaceContext = createContext(null);
export const useWorkspace = () => useContext(WorkspaceContext);
