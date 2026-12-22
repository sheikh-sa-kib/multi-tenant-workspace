// src/lib/auth/can.ts
// The single source of truth for the Quarters RBAC permission matrix (PRD §6)

export type Role = "owner" | "admin" | "member" | "viewer";

export type Action =
  | "workspace.view"
  | "workspace.update"
  | "workspace.delete"
  | "workspace.leave"
  | "workspace.ownership.transfer"
  | "project.create"
  | "project.edit.any"
  | "project.edit.own"
  | "project.archive"
  | "project.delete"
  | "task.create"
  | "task.edit.any"
  | "task.edit.own"
  | "task.delete"
  | "comment.create"
  | "member.list"
  | "member.invite"
  | "member.invite.admin"
  | "member.role.change"
  | "member.remove"
  | "billing.view"
  | "billing.manage"
  | "billing.portal"
  | "audit.view";

export interface CanContext {
  isOwnResource?: boolean;
  targetRole?: Role;
  hasTransferredOwnership?: boolean;
}

export function can(role: Role, action: Action, ctx: CanContext = {}): boolean {
  switch (action) {
    case "workspace.view":
    case "member.list":
      return true;

    case "workspace.leave":
      // An owner may only leave after transferring ownership
      if (role === "owner") {
        return !!ctx.hasTransferredOwnership;
      }
      return true;

    case "workspace.update":
      return role === "owner" || role === "admin";

    case "workspace.delete":
    case "workspace.ownership.transfer":
    case "member.invite.admin":
      return role === "owner";

    case "project.create":
    case "task.create":
    case "comment.create":
      return role === "owner" || role === "admin" || role === "member";

    case "project.edit.any":
    case "project.archive":
    case "project.delete":
    case "task.edit.any":
    case "task.delete":
      return role === "owner" || role === "admin";

    case "project.edit.own":
    case "task.edit.own":
      if (role === "owner" || role === "admin") return true;
      if (role === "member") return !!ctx.isOwnResource;
      return false;

    case "member.invite":
      return role === "owner" || role === "admin";

    case "member.role.change":
    case "member.remove":
      if (role === "owner") return true;
      if (role === "admin") {
        // An admin may not act on an owner or another admin
        if (ctx.targetRole === "owner" || ctx.targetRole === "admin") {
          return false;
        }
        return true;
      }
      return false;

    case "billing.view":
    case "billing.manage":
    case "billing.portal":
    case "audit.view":
      return role === "owner" || role === "admin";

    default:
      return false;
  }
}

export function assertCan(role: Role, action: Action, ctx: CanContext = {}): void {
  if (!can(role, action, ctx)) {
    const err = new Error(`FORBIDDEN: Role '${role}' is not permitted to perform '${action}'`);
    (err as any).status = 403;
    (err as any).code = "FORBIDDEN";
    throw err;
  }
}
