// Icon for each type of notification

import { CalendarDays, CalendarX, GitPullRequestArrow, Presentation, Bell, UserPlus, UserCheck, UserX, Clock, ListTodo, AlertTriangle, Upload, MessageSquareText, CalendarClock, CalendarCheck, Megaphone, FileText, Trophy, Users } from "lucide-react";

const ICONS = {
  REQUEST_RECEIVED: UserPlus,
  REQUEST_ACCEPTED: UserCheck,
  REQUEST_REJECTED: UserX,
  REQUEST_EXPIRED: Clock,
  GROUP_INVITE: Users,
  TASK_ASSIGNED: ListTodo,
  TASK_OVERDUE: AlertTriangle,
  SUBMISSION_RECEIVED: Upload,
  FEEDBACK_GIVEN: MessageSquareText,
  DEADLINE_REMINDER: CalendarClock,
  MEETING_LOGGED: CalendarCheck,
  MEETING_APPROVED: CalendarCheck,
  ANNOUNCEMENT: Megaphone,
  PROPOSAL_STATUS: FileText,
  RESULT_PUBLISHED: Trophy,
  UNALLOCATED_GROUP: AlertTriangle,
  PRESENTATION_SCHEDULED: Presentation,
  MEETING_BOOKED: CalendarDays,
  MEETING_CANCELLED: CalendarX,
  CHANGE_REQUEST: GitPullRequestArrow,
};

export const notificationIcon = (type) => ICONS[type] || Bell;
