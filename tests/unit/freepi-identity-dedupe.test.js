import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// A FreePI row stored while /me/stats was down has no email, so an email-only
// dedupe can never match it and every re-authorise appends a duplicate. These
// cover the JWT-sub fallback plus the legacy-row match that adopts it.

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
const jwt = (sub) => ["hdr", b64({ sub }), "sig"].join(".");

let repo;
let prevDataDir;

async function loadRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "9router-freepi-identity-"));
  prevDataDir = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  vi.resetModules();
  repo = await import("../../src/lib/db/repos/connectionsRepo.js");
}

describe("FreePI OAuth identity dedupe", () => {
  beforeEach(async () => {
    if (!repo) await loadRepo();
    await repo.deleteProviderConnectionsByProvider("freepi");
  });

  afterEach(() => {
    if (prevDataDir === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = prevDataDir;
  });

  it("keys a connection on the JWT subject when the token carries no email", async () => {
    const row = await repo.createProviderConnection({
      provider: "freepi",
      authType: "oauth",
      accessToken: jwt("user-42"),
    });

    expect(row.email).toBe("freepi-user-user-42");
    expect(row.providerSpecificData.identitySource).toBe("jwt-claims");
    expect(row.providerSpecificData.subjectId).toBe("user-42");
  });

  it("updates the legacy anonymous row instead of adding a duplicate", async () => {
    const legacy = await repo.createProviderConnection({
      provider: "freepi",
      authType: "oauth",
      accessToken: "not-a-jwt",
      providerSpecificData: { handle: "dafi" },
    });
    expect(legacy.email).toBeFalsy();

    const again = await repo.createProviderConnection({
      provider: "freepi",
      authType: "oauth",
      accessToken: jwt("user-42"),
      email: "dafi@github",
      providerSpecificData: { handle: "dafi", subjectId: "user-42" },
    });

    expect(again.id).toBe(legacy.id);
    const pool = await repo.getProviderConnections({ provider: "freepi" });
    expect(pool).toHaveLength(1);
    expect(pool[0].email).toBe("dafi@github");
  });
});
