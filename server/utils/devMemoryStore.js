const defaultProviders = [
  {
    _id: '674a50000000000000000001',
    providerName: 'Pollinations.ai',
    providerType: 'cloud-ai',
    taskLabel: 'Video & Image',
    enabled: true,
    freeTierEligible: true,
    supportedTasks: ['text-to-video', 'image-to-video', 'long-video', 'thumbnail'],
    availabilityStatus: 'available',
    quotaStatus: 'available',
    quotaLabel: 'Unlimited Free',
    quotaPercent: 100,
    lastCheckedAt: new Date().toISOString()
  },
  {
    _id: '674a50000000000000000002',
    providerName: 'Hugging Face',
    providerType: 'cloud-ai',
    taskLabel: 'Inference Fallback',
    enabled: true,
    freeTierEligible: true,
    supportedTasks: ['text-to-video', 'image-to-video', 'long-video', 'thumbnail'],
    availabilityStatus: 'available',
    quotaStatus: 'available',
    quotaLabel: 'Available',
    quotaPercent: 85,
    lastCheckedAt: new Date().toISOString()
  },
  {
    _id: '674a50000000000000000003',
    providerName: 'Google Gemini',
    providerType: 'llm',
    taskLabel: 'Scripts & Translation',
    enabled: true,
    freeTierEligible: true,
    supportedTasks: ['script', 'caption', 'hashtag', 'translate'],
    availabilityStatus: 'available',
    quotaStatus: 'available',
    quotaLabel: 'Available',
    quotaPercent: 92,
    lastCheckedAt: new Date().toISOString()
  },
  {
    _id: '674a50000000000000000004',
    providerName: 'Edge-TTS',
    providerType: 'tts',
    taskLabel: 'Telugu & English Voice',
    enabled: true,
    freeTierEligible: true,
    supportedTasks: ['voiceover'],
    availabilityStatus: 'available',
    quotaStatus: 'available',
    quotaLabel: 'Unlimited Free',
    quotaPercent: 100,
    lastCheckedAt: new Date().toISOString()
  }
];

module.exports = {
  projects: [],
  media: [],
  videos: [],
  generationJobs: [],
  aiProviders: defaultProviders,
  instagramAccounts: [],
  publishJobs: [],
  userPreferences: new Map(),
  readNotificationIds: new Map()
};
