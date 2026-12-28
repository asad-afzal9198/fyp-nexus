// Where each role lands after login, and how it is described in the UI
export const ROLE_HOME = {
  STUDENT: "/student/dashboard",
  SUPERVISOR: "/supervisor/dashboard",
  DEPT_ADMIN: "/admin/dashboard",
  SUPER_ADMIN: "/admin/dashboard",
  RECTOR: "/leadership/overview",
  DEAN: "/leadership/overview",
  HOD: "/leadership/overview",
};

// Role names as the user sees them
export const ROLE_LABEL = {
  STUDENT: "Student",
  SUPERVISOR: "Supervisor",
  DEPT_ADMIN: "FYP coordinator",
  SUPER_ADMIN: "Super admin",
  RECTOR: "Rector",
  DEAN: "Dean",
  HOD: "Head of department",
};

// Which top-level area each role may open
export const AREA_ROLES = {
  student: ["STUDENT"],
  supervisor: ["SUPERVISOR"],
  admin: ["DEPT_ADMIN", "SUPER_ADMIN"],
  leadership: ["RECTOR", "DEAN", "HOD", "SUPER_ADMIN"],
};

// True if this role may open this address
export function canOpen(role, pathname) {
  if (pathname.startsWith("/admin/organization")) return role === "SUPER_ADMIN";
  // "/student/group" gives "student"
  const area = pathname.split("/")[1];
  const allowed = AREA_ROLES[area];
  return !allowed || allowed.includes(role);
}
