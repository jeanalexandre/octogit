import { describe, expect, it } from "vitest";
import { isKeyFileExists, KEY_FILE_EXISTS } from "./gitError";

describe("isKeyFileExists", () => {
  it("recognises the refusal of generate_ed25519 (crates/identity/src/ssh.rs)", () => {
    expect(KEY_FILE_EXISTS).toBe("already exists: nothing was written.");
    expect(isKeyFileExists("/ssh/id_ed25519_work already exists: nothing was written.")).toBe(true);
  });

  it("does not take another error for it", () => {
    expect(isKeyFileExists("/ssh could not be created: Permission denied")).toBe(false);
    expect(isKeyFileExists("The branch already exists.")).toBe(false);
  });
});
