import {
  LayoutDashboard, Users, Compass, Send, FileText, FolderKanban, Award, Bell, Megaphone,
  Inbox, ClipboardCheck, Settings, UserCog, CalendarRange, Scale, Trophy, Archive,
  BarChart3, Building2, AlertTriangle, MessagesSquare, GitBranch, Network, CircleUser, SlidersHorizontal, CalendarDays, Clock, GitPullRequestArrow, Presentation, Bot, BookOpen, Database,
} from "lucide-react";

// Sidebar items for each role
export const NAV = {
  STUDENT: [
    { label: "Dashboard", href: "/student/dashboard", icon: LayoutDashboard },
    { label: "My group", href: "/student/group", icon: Users },
    { label: "Find a supervisor", href: "/student/supervisors", icon: Compass },
    { label: "Supervisor requests", href: "/student/requests", icon: Send },
    { label: "Proposal", href: "/student/proposal", icon: FileText },
    { label: "Workspace", href: "/student/workspace", icon: FolderKanban },
    { label: "FYP assistant", href: "/assistant", icon: Bot },
    { label: "My schedule", href: "/schedule", icon: CalendarDays },
    { label: "Results", href: "/student/results", icon: Award },
  ],
  SUPERVISOR: [
    { label: "My groups", href: "/supervisor/dashboard", icon: LayoutDashboard },
    { label: "Supervision requests", href: "/supervisor/requests", icon: Inbox },
    { label: "Group requests", href: "/supervisor/change-requests", icon: GitPullRequestArrow },
    { label: "My schedule", href: "/schedule", icon: CalendarDays },
    { label: "Office hours", href: "/supervisor/office-hours", icon: Clock },
    { label: "Evaluations", href: "/supervisor/evaluations", icon: ClipboardCheck },
    { label: "FYP assistant", href: "/assistant", icon: Bot },
    { label: "Broadcast", href: "/supervisor/broadcast", icon: Megaphone },
    { label: "Profile", href: "/supervisor/profile", icon: Settings },
  ],
  DEPT_ADMIN: [
    { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    { label: "Groups", href: "/admin/groups", icon: Users },
    { label: "Proposals", href: "/admin/proposals", icon: FileText },
    { label: "Allocation", href: "/admin/allocation", icon: GitBranch },
    { label: "Requests", href: "/admin/requests", icon: GitPullRequestArrow },
    { label: "Users", href: "/admin/users", icon: UserCog },
    { label: "Sessions", href: "/admin/sessions", icon: CalendarRange },
    { label: "Evaluation", href: "/admin/evaluation", icon: Scale },
    { label: "Presentations", href: "/admin/schedule", icon: Presentation },
    { label: "Project archive", href: "/admin/archive", icon: Archive },
    { label: "Awards", href: "/admin/awards", icon: Trophy },
    { label: "Announcements", href: "/admin/announcements", icon: Megaphone },
    { label: "FYP handbook", href: "/admin/knowledge", icon: BookOpen },
    { label: "Data explorer", href: "/admin/data", icon: Database },
    { label: "FYP settings", href: "/admin/settings", icon: SlidersHorizontal },
  ],
  LEADERSHIP: [
    { label: "Overview", href: "/leadership/overview", icon: BarChart3 },
    { label: "Departments", href: "/leadership/departments", icon: Building2 },
    { label: "Groups", href: "/leadership/groups", icon: Users },
    { label: "Needs attention", href: "/leadership/at-risk", icon: AlertTriangle },
    { label: "Project archive", href: "/leadership/archive", icon: Archive },
  ],
  COMMON: [
    { label: "Notifications", href: "/notifications", icon: Bell },
    { label: "Announcements", href: "/announcements", icon: MessagesSquare },
    { label: "Hall of Fame", href: "/hall-of-fame", icon: Trophy },
    { label: "My account", href: "/account", icon: CircleUser },
  ],
};

// Links of the sidebar for one role
export function navFor(role) {
  if (role === "SUPER_ADMIN") {
    return [
      { section: "Coordination", items: [...NAV.DEPT_ADMIN.slice(0, 5), { label: "Institutes", href: "/admin/organization", icon: Network }, ...NAV.DEPT_ADMIN.slice(5)] },
      { section: "Analytics", items: NAV.LEADERSHIP },
      { section: "General", items: NAV.COMMON.filter((i) => i.href !== "/announcements") },
    ];
  }
  const common = ["DEPT_ADMIN"].includes(role) ? NAV.COMMON.filter((i) => i.href !== "/announcements") : NAV.COMMON;
  const main = { STUDENT: NAV.STUDENT, SUPERVISOR: NAV.SUPERVISOR, DEPT_ADMIN: NAV.DEPT_ADMIN, RECTOR: NAV.LEADERSHIP, DEAN: NAV.LEADERSHIP, HOD: NAV.LEADERSHIP }[role] || [];
  return [
    { section: null, items: main },
    { section: "General", items: common },
  ];
}
