/** @format */
// @vitest-environment node

import { describe, expect, it } from "vitest";
import { ownedResearchRowIds } from "../../e2e/fixtures/owned-research-cleanup";

const scope = { organizationIds: ["own-org"], actorIds: ["own-actor"] };
const builtin = { id: "builtin", organization_id: "own-org", created_by: null, system_key: "student-platform-feedback-v1" };
const custom = { id: "custom", organization_id: "own-org", created_by: "own-actor", system_key: null };

describe("owned local questionnaire cleanup (no DB or network)", () => {
  it("includes both owned custom and known NULL-authored system forms", () => {
    expect(ownedResearchRowIds(scope, [builtin, custom], [{ id: "response", organization_id: "own-org", student_id: "own-actor" }]))
      .toEqual({ formIds: ["builtin", "custom"], responseIds: ["response"] });
  });

  it("cleans auto-provisioned forms even when fixture setup failed before creating actors", () => {
    expect(ownedResearchRowIds({ ...scope, actorIds: [] }, [builtin], []))
      .toEqual({ formIds: ["builtin"], responseIds: [] });
  });

  it("scopes both newly owned academic tenants without allowing authored forms", () => {
    const academic = { organizationIds: ["own-org", "second-owned-org"], actorIds: [] };
    expect(ownedResearchRowIds(academic, [builtin, { ...builtin, id: "second", organization_id: "second-owned-org" }], []))
      .toEqual({ formIds: ["builtin", "second"], responseIds: [] });
    expect(() => ownedResearchRowIds(academic, [custom], [])).toThrow(/non-fixture/);
  });

  it.each([
    { ...custom, created_by: "foreign-actor" },
    { ...builtin, organization_id: "foreign-org" },
    { ...custom, organization_id: "foreign-org" },
    { ...builtin, system_key: null },
    { ...builtin, system_key: "unknown-system-key" },
    { ...builtin, system_key: "" },
    { ...builtin, created_by: "foreign-actor" },
    { ...builtin, created_by: "own-actor" },
    { ...custom, system_key: "unknown-system-key" },
  ])("refuses ambiguous/foreign form ownership: %j", (form) => {
    expect(() => ownedResearchRowIds(scope, [form], [])).toThrow(/non-fixture or unknown system form/);
  });

  it.each([
    { id: "response", organization_id: "own-org", student_id: "foreign-actor" },
    { id: "response", organization_id: "foreign-org", student_id: "own-actor" },
  ])("never deletes a foreign response attached to an owned form: %j", (response) => {
    expect(() => ownedResearchRowIds(scope, [builtin], [response])).toThrow(/non-fixture response/);
  });

  it("refuses unscoped cleanup and allows an empty explicitly owned scope", () => {
    expect(() => ownedResearchRowIds({ organizationIds: [], actorIds: [] }, [], [])).toThrow(/explicit owned organization/);
    expect(ownedResearchRowIds(scope, [], [])).toEqual({ formIds: [], responseIds: [] });
  });
});