const router = require('express').Router();
const asyncHandler = require('../middleware/async-handler');
const mobileAuth = require('../middleware/mobile-auth');
const push = require('../services/notifications/push.service');
const { version: APP_VERSION } = require('../package.json');

router.get('/api/mobile/config', (req, res) => {
  res.set('Cache-Control', 'no-store').json({
    app_name: 'Kickoff Arena',
    version: APP_VERSION,
    push_enabled: push.enabled(),
    timezone: 'Asia/Dhaka',
    // The app prompts an update when nativeAppVersion falls below this value.
    min_app_version: process.env.MOBILE_MIN_APP_VERSION || APP_VERSION,
    // Optional install/update URL (Play Store listing or hosted APK).
    update_url: process.env.MOBILE_UPDATE_URL || '',
  });
});

router.post('/api/mobile/device-token', mobileAuth, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store').json(await push.register(req.mobileSubject, req.body));
}));

module.exports = router;
