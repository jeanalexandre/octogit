import { describe, expect, it } from "vitest";
import { missingFields, requiredReason } from "./missingFields";

const full = { name: "Work", userName: "Ada", userEmail: "ada@x.org", sshKeyPath: "/k" };

describe("configurer-les-profils CA-2 : champs manquants", () => {
  it("lists nothing when the four fields are filled", () => {
    expect(missingFields(full)).toEqual([]);
    expect(requiredReason(full)).toBeNull();
  });

  it("names one field with « is required. »", () => {
    expect(requiredReason({ ...full, userEmail: "" })).toBe("user.email is required.");
    expect(requiredReason({ ...full, sshKeyPath: "" })).toBe("SSH key is required.");
  });

  it("names two fields with « and » before the last", () => {
    expect(requiredReason({ ...full, userName: "", userEmail: " " })).toBe(
      "user.name and user.email are required.",
    );
  });

  it("names three and four fields in the order Name, user.name, user.email, SSH key", () => {
    expect(requiredReason({ ...full, name: "", userName: "", userEmail: "" })).toBe(
      "Name, user.name and user.email are required.",
    );
    expect(requiredReason({ name: "", userName: "", userEmail: "", sshKeyPath: "" })).toBe(
      "Name, user.name, user.email and SSH key are required.",
    );
    expect(missingFields({ name: "", userName: "", userEmail: "", sshKeyPath: "" })).toEqual([
      "Name",
      "user.name",
      "user.email",
      "SSH key",
    ]);
  });
});
