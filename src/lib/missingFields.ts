/** Les quatre champs sans lesquels un profil ne s'enregistre pas, dans l'ordre du formulaire. */
export type RequiredFields = {
  name: string;
  userName: string;
  userEmail: string;
  sshKeyPath: string;
};

/** Libellés des champs vides (ni vide, ni blanc seul), dans l'ordre Name, user.name, user.email, SSH key. */
export function missingFields(profile: RequiredFields): string[] {
  const fields: [string, string][] = [
    ["Name", profile.name],
    ["user.name", profile.userName],
    ["user.email", profile.userEmail],
    ["SSH key", profile.sshKeyPath],
  ];
  return fields.filter(([, value]) => value.trim() === "").map(([label]) => label);
}

/** « X is required. » / « X, Y and Z are required. » ; `null` quand rien ne manque. */
export function requiredReason(profile: RequiredFields): string | null {
  const missing = missingFields(profile);
  if (missing.length === 0) return null;
  if (missing.length === 1) return `${missing[0]} is required.`;
  return `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]} are required.`;
}
