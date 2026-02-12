const ROLE_MAP = Object.freeze({
  'org:admin': 'owner',
  'org:translator': 'translator',
  'org:reviewer': 'reviewer',
  'org:member': 'translator'
});

export function assertSupportedClerkRole(role) {
  if (typeof role !== 'string' || !(role in ROLE_MAP)) {
    throw new Error(`Unsupported Clerk organization role: ${role}`);
  }

  return role;
}

export function mapClerkRoleToProjectRole(role) {
  const supportedRole = assertSupportedClerkRole(role);
  return ROLE_MAP[supportedRole];
}
