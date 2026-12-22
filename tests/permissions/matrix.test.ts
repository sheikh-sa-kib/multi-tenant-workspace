import { describe, it, expect } from "vitest";
import { can, assertCan, Role, Action } from "@/lib/auth/can";

describe("Permission Matrix (PRD §6 / TechSpec §7 / T3.5)", () => {
  const roles: Role[] = ["owner", "admin", "member", "viewer"];

  // The binding PRD §6 Matrix Table:
  // [Action, Owner, Admin, Member, Viewer]
  const matrixTable: Array<[Action, boolean, boolean, boolean, boolean]> = [
    ["workspace.view", true, true, true, true],
    ["member.list", true, true, true, true],
    ["project.create", true, true, true, false],
    ["project.edit.any", true, true, false, false],
    ["project.archive", true, true, false, false],
    ["project.delete", true, true, false, false],
    ["task.create", true, true, true, false],
    ["task.edit.any", true, true, false, false],
    ["task.delete", true, true, false, false],
    ["comment.create", true, true, true, false],
    ["member.invite", true, true, false, false],
    ["member.invite.admin", true, false, false, false],
    ["workspace.ownership.transfer", true, false, false, false],
    ["workspace.update", true, true, false, false],
    ["workspace.delete", true, false, false, false],
    ["billing.view", true, true, false, false],
    ["billing.manage", true, true, false, false],
    ["billing.portal", true, true, false, false],
    ["audit.view", true, true, false, false],
  ];

  describe("Standard Matrix Actions (~76 cell assertions)", () => {
    for (const [action, expOwner, expAdmin, expMember, expViewer] of matrixTable) {
      const expectedMap: Record<Role, boolean> = {
        owner: expOwner,
        admin: expAdmin,
        member: expMember,
        viewer: expViewer,
      };

      for (const role of roles) {
        it(`${role} -> ${action} should be ${expectedMap[role] ? "PERMITTED" : "REFUSED"}`, () => {
          expect(can(role, action)).toBe(expectedMap[role]);
          if (expectedMap[role]) {
            expect(() => assertCan(role, action)).not.toThrow();
          } else {
            expect(() => assertCan(role, action)).toThrow(/FORBIDDEN/);
          }
        });
      }
    }
  });

  describe("Ownership Nuances: Edit Own Resource (8 assertions)", () => {
    it("owner & admin can edit any project, regardless of isOwnResource", () => {
      expect(can("owner", "project.edit.own", { isOwnResource: false })).toBe(true);
      expect(can("admin", "project.edit.own", { isOwnResource: false })).toBe(true);
    });

    it("member can only edit own project", () => {
      expect(can("member", "project.edit.own", { isOwnResource: true })).toBe(true);
      expect(can("member", "project.edit.own", { isOwnResource: false })).toBe(false);
    });

    it("viewer cannot edit projects even if own", () => {
      expect(can("viewer", "project.edit.own", { isOwnResource: true })).toBe(false);
      expect(can("viewer", "project.edit.own", { isOwnResource: false })).toBe(false);
    });

    it("member can only edit own task", () => {
      expect(can("member", "task.edit.own", { isOwnResource: true })).toBe(true);
      expect(can("member", "task.edit.own", { isOwnResource: false })).toBe(false);
    });
  });

  describe("Footnote 1: Admin acting on members (role change & removal)", () => {
    it("owner can change role or remove anyone (admin, member, viewer)", () => {
      expect(can("owner", "member.role.change", { targetRole: "admin" })).toBe(true);
      expect(can("owner", "member.role.change", { targetRole: "member" })).toBe(true);
      expect(can("owner", "member.remove", { targetRole: "admin" })).toBe(true);
      expect(can("owner", "member.remove", { targetRole: "member" })).toBe(true);
    });

    it("admin CAN change role or remove regular members and viewers", () => {
      expect(can("admin", "member.role.change", { targetRole: "member" })).toBe(true);
      expect(can("admin", "member.role.change", { targetRole: "viewer" })).toBe(true);
      expect(can("admin", "member.remove", { targetRole: "member" })).toBe(true);
      expect(can("admin", "member.remove", { targetRole: "viewer" })).toBe(true);
    });

    it("admin CANNOT change role or remove an owner or another admin", () => {
      expect(can("admin", "member.role.change", { targetRole: "owner" })).toBe(false);
      expect(can("admin", "member.role.change", { targetRole: "admin" })).toBe(false);
      expect(can("admin", "member.remove", { targetRole: "owner" })).toBe(false);
      expect(can("admin", "member.remove", { targetRole: "admin" })).toBe(false);
    });

    it("member and viewer cannot change roles or remove members", () => {
      expect(can("member", "member.role.change", { targetRole: "member" })).toBe(false);
      expect(can("viewer", "member.role.change", { targetRole: "member" })).toBe(false);
      expect(can("member", "member.remove", { targetRole: "member" })).toBe(false);
      expect(can("viewer", "member.remove", { targetRole: "member" })).toBe(false);
    });
  });

  describe("Footnote 2: Leaving the workspace", () => {
    it("admin, member, and viewer can leave unconditionally", () => {
      expect(can("admin", "workspace.leave")).toBe(true);
      expect(can("member", "workspace.leave")).toBe(true);
      expect(can("viewer", "workspace.leave")).toBe(true);
    });

    it("last owner cannot leave without transferring ownership", () => {
      expect(can("owner", "workspace.leave", { hasTransferredOwnership: false })).toBe(false);
    });

    it("owner who has transferred ownership may leave", () => {
      expect(can("owner", "workspace.leave", { hasTransferredOwnership: true })).toBe(true);
    });
  });
});
