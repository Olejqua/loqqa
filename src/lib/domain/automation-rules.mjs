const SUPPORTED_TRIGGER_TYPES = new Set(['branch_push', 'ci_call']);

export function normalizeBranchPattern(branchPattern) {
  if (typeof branchPattern !== 'string') {
    return null;
  }

  const trimmed = branchPattern.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateAutomationRule(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('Rule payload must be an object');
  }

  if (!SUPPORTED_TRIGGER_TYPES.has(input.triggerType)) {
    throw new Error('Unsupported triggerType');
  }

  const normalizedBranchPattern = normalizeBranchPattern(input.branchPattern);

  if (input.triggerType === 'branch_push' && normalizedBranchPattern === null) {
    throw new Error('branchPattern is required for branch_push trigger');
  }

  return {
    triggerType: input.triggerType,
    branchPattern: normalizedBranchPattern,
    autoApprove: Boolean(input.autoApprove)
  };
}
