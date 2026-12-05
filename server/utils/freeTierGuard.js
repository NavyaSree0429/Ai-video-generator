/**
 * Strict Free-Tier Guard
 * Ensures zero paid API usage and prevents automatic switching to paid providers.
 * Conforms to SRS FR-08, Section 6.6 & SADD Section 5.5.
 */

const isProviderEligible = (provider, requiredTask) => {
  if (!provider) return false;
  if (provider.freeTierEligible !== true) return false;
  if (provider.enabled !== true) return false;
  if (provider.availabilityStatus !== 'available') return false;
  if (provider.quotaStatus === 'exhausted') return false;

  if (requiredTask && Array.isArray(provider.supportedTasks)) {
    return provider.supportedTasks.includes(requiredTask);
  }

  return true;
};

const selectFreeProvider = (providers = [], requiredTask, excludeNames = []) => {
  const candidates = providers.filter(
    (p) => !excludeNames.includes(p.providerName) && isProviderEligible(p, requiredTask)
  );

  if (candidates.length === 0) {
    return null;
  }

  return candidates[0];
};

const assertFreeTierOnly = (provider) => {
  if (!provider || provider.freeTierEligible !== true) {
    const err = new Error(
      `Free-Tier Guard blocked provider "${provider?.providerName || 'unknown'}": paid APIs are strictly disabled.`
    );
    err.statusCode = 403;
    throw err;
  }
};

module.exports = {
  isProviderEligible,
  selectFreeProvider,
  assertFreeTierOnly
};
