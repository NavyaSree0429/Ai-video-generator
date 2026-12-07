const crypto = require('crypto');

const GRAPH_API_BASE = 'https://graph.facebook.com/v20.0';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const oauthStateStore = new Map();

/**
 * Developer Sandbox / Mock Mode is active when explicitly requested
 * or when live Meta App credentials are absent.
 */
const isMockMode = () => {
  if (process.env.INSTAGRAM_MOCK_MODE === 'false') {
    return !(process.env.META_APP_ID && process.env.META_APP_SECRET);
  }
  return (
    process.env.INSTAGRAM_MOCK_MODE === 'true' ||
    !process.env.META_APP_ID ||
    !process.env.META_APP_SECRET
  );
};

/**
 * Generates and stores a short-lived CSRF state token for OAuth 2.0 flow.
 */
const createOAuthState = (userId) => {
  const now = Date.now();
  // Prune stale states
  for (const [key, entry] of oauthStateStore.entries()) {
    if (entry.expiresAt <= now) {
      oauthStateStore.delete(key);
    }
  }

  const state = crypto.randomBytes(24).toString('hex');
  oauthStateStore.set(state, {
    userId: String(userId),
    createdAt: now,
    expiresAt: now + OAUTH_STATE_TTL_MS
  });
  return state;
};

/**
 * Validates and consumes a one-time CSRF state token.
 */
const verifyOAuthState = (state) => {
  if (!state || typeof state !== 'string') {
    return { valid: false, reason: 'Missing OAuth state parameter.' };
  }
  const entry = oauthStateStore.get(state);
  if (!entry) {
    return { valid: false, reason: 'Invalid or already used OAuth state parameter.' };
  }
  oauthStateStore.delete(state);
  if (entry.expiresAt <= Date.now()) {
    return { valid: false, reason: 'OAuth state parameter has expired.' };
  }
  return { valid: true, userId: entry.userId };
};

/**
 * Builds the OAuth authorization URL (or Sandbox callback URL in mock mode).
 */
const buildAuthorizationUrl = (state, redirectUriOverride = null) => {
  const redirectUri =
    redirectUriOverride ||
    process.env.META_REDIRECT_URI ||
    'http://localhost:5000/api/v1/instagram/callback';

  if (isMockMode()) {
    const separator = redirectUri.includes('?') ? '&' : '?';
    return `${redirectUri}${separator}code=mock_ig_oauth_code_2026&state=${encodeURIComponent(state)}`;
  }

  const scopes = [
    'instagram_basic',
    'instagram_content_publish',
    'pages_show_list',
    'pages_read_engagement'
  ].join(',');

  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID,
    redirect_uri: redirectUri,
    scope: scopes,
    response_type: 'code',
    state
  });

  return `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}`;
};

/**
 * Exchanges an OAuth code for a long-lived Instagram Creator token & account profile.
 */
const exchangeCodeForCreatorAccount = async (code, redirectUriOverride = null) => {
  if (!code) {
    throw new Error('Authorization code is required.');
  }

  if (isMockMode()) {
    return {
      instagramUserId: '178414000012345',
      username: 'shiva_devotional_creator',
      accountType: 'CREATOR',
      accessToken: `ig_sandbox_token_${crypto.randomBytes(12).toString('hex')}`,
      expiresInSeconds: 60 * 24 * 60 * 60, // 60 days
      mode: 'mock'
    };
  }

  const redirectUri =
    redirectUriOverride ||
    process.env.META_REDIRECT_URI ||
    'http://localhost:5000/api/v1/instagram/callback';

  // Step 1: Exchange code for short-lived token
  const tokenParams = new URLSearchParams({
    client_id: process.env.META_APP_ID,
    client_secret: process.env.META_APP_SECRET,
    redirect_uri: redirectUri,
    code
  });
  const shortRes = await fetch(`${GRAPH_API_BASE}/oauth/access_token?${tokenParams.toString()}`);
  const shortData = await shortRes.json();
  if (!shortRes.ok || !shortData.access_token) {
    throw new Error(shortData?.error?.message || 'Failed to exchange Meta OAuth code.');
  }

  // Step 2: Exchange for 60-day long-lived user token
  const longParams = new URLSearchParams({
    grant_type: 'fb_exchange_token',
    client_id: process.env.META_APP_ID,
    client_secret: process.env.META_APP_SECRET,
    fb_exchange_token: shortData.access_token
  });
  const longRes = await fetch(`${GRAPH_API_BASE}/oauth/access_token?${longParams.toString()}`);
  const longData = await longRes.json();
  const finalToken = longData.access_token || shortData.access_token;
  const expiresInSeconds = longData.expires_in || 60 * 24 * 60 * 60;

  // Step 3: Discover connected Instagram Creator / Business account via Facebook Pages
  const pagesRes = await fetch(
    `${GRAPH_API_BASE}/me/accounts?fields=instagram_business_account{id,username,account_type}&access_token=${encodeURIComponent(finalToken)}`
  );
  const pagesData = await pagesRes.json();
  const linkedPage = (pagesData.data || []).find((p) => p.instagram_business_account);

  if (!linkedPage || !linkedPage.instagram_business_account) {
    throw new Error(
      'No Instagram Creator/Business account linked to a Facebook Page was found.'
    );
  }

  const igAccount = linkedPage.instagram_business_account;
  return {
    instagramUserId: igAccount.id,
    username: igAccount.username,
    accountType: (igAccount.account_type || 'CREATOR').toUpperCase(),
    accessToken: finalToken,
    expiresInSeconds,
    mode: 'live'
  };
};

/**
 * Publishes a Reel to Instagram using Meta Graph API two-step container upload,
 * or returns a realistic sandbox Media ID when Developer Mock Mode is active.
 */
const publishReelContainer = async ({ instagramUserId, accessToken, videoUrl, caption }) => {
  if (!instagramUserId || !accessToken) {
    throw new Error('Connected Instagram Creator credentials are required.');
  }

  if (isMockMode() || String(accessToken).startsWith('ig_sandbox_token_')) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const randomSuffix = Math.floor(100000000000 + Math.random() * 899999999999);
    return {
      instagramMediaId: `18049${randomSuffix}`,
      containerId: `17900${randomSuffix}`,
      mode: 'mock'
    };
  }

  if (!videoUrl || !/^https?:\/\//i.test(videoUrl)) {
    throw new Error(
      'Live Meta Graph API requires a publicly reachable HTTPS video URL for Reels upload.'
    );
  }

  // Step 1: Create Reels media container
  const createBody = new URLSearchParams({
    media_type: 'REELS',
    video_url: videoUrl,
    caption: caption || '',
    share_to_feed: 'true',
    access_token: accessToken
  });
  const createRes = await fetch(`${GRAPH_API_BASE}/${instagramUserId}/media`, {
    method: 'POST',
    body: createBody
  });
  const createData = await createRes.json();
  if (!createRes.ok || !createData.id) {
    throw new Error(createData?.error?.message || 'Failed to create Instagram Reel container.');
  }

  const containerId = createData.id;

  // Step 2: Poll container status until FINISHED (up to 10 checks)
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const statusRes = await fetch(
      `${GRAPH_API_BASE}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`
    );
    const statusData = await statusRes.json();
    if (statusData.status_code === 'FINISHED') {
      break;
    }
    if (statusData.status_code === 'ERROR') {
      throw new Error(statusData.status || 'Instagram media container processing failed.');
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }

  // Step 3: Publish container
  const publishBody = new URLSearchParams({
    creation_id: containerId,
    access_token: accessToken
  });
  const publishRes = await fetch(`${GRAPH_API_BASE}/${instagramUserId}/media_publish`, {
    method: 'POST',
    body: publishBody
  });
  const publishData = await publishRes.json();
  if (!publishRes.ok || !publishData.id) {
    throw new Error(publishData?.error?.message || 'Failed to publish Instagram media container.');
  }

  return {
    instagramMediaId: publishData.id,
    containerId,
    mode: 'live'
  };
};

module.exports = {
  isMockMode,
  createOAuthState,
  verifyOAuthState,
  buildAuthorizationUrl,
  exchangeCodeForCreatorAccount,
  publishReelContainer
};
