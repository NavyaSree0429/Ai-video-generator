const mongoose = require('mongoose');
const AIProvider = require('../models/AIProvider');
const devStore = require('../utils/devMemoryStore');
const { selectFreeProvider, assertFreeTierOnly } = require('../utils/freeTierGuard');
const { checkPythonHealth } = require('../integrations/ai/pythonClient');

const ensureSeededProviders = async () => {
  if (mongoose.connection.readyState !== 1) {
    return devStore.aiProviders;
  }

  const count = await AIProvider.countDocuments();
  if (count === 0) {
    const seedDocs = devStore.aiProviders.map(({ _id, ...rest }) => rest);
    await AIProvider.insertMany(seedDocs);
  }

  return await AIProvider.find().sort({ createdAt: 1 });
};

const getProviders = async () => {
  return await ensureSeededProviders();
};

const getProvidersStatus = async () => {
  const providers = await ensureSeededProviders();
  const pythonHealth = await checkPythonHealth();

  return {
    freeTierOnly: true,
    paidFallbackDisabled: true,
    pythonServiceReachable: pythonHealth.reachable,
    onlineCount: providers.filter((p) => p.enabled && p.availabilityStatus === 'available').length,
    providers
  };
};

const pickEligibleProvider = async (taskType, excludeNames = []) => {
  const providers = await ensureSeededProviders();
  const selected = selectFreeProvider(providers, taskType, excludeNames);

  if (selected) {
    assertFreeTierOnly(selected);
  }

  return selected;
};

module.exports = {
  getProviders,
  getProvidersStatus,
  pickEligibleProvider
};
