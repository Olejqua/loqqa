export type ProjectRole = 'owner' | 'translator' | 'reviewer';

export function assertSupportedClerkRole(role: string): string;
export function mapClerkRoleToProjectRole(role: string): ProjectRole;
