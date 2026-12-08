const { successResponse, errorResponse } = require('../utils/apiResponse');
const notificationService = require('../services/notification.service');

const getNotifications = async (req, res) => {
  try {
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const result = await notificationService.getUserNotifications(req.user._id, limit);
    return successResponse(res, 200, 'Notifications retrieved.', result);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to load notifications.');
  }
};

const markAllAsRead = async (req, res) => {
  try {
    const result = await notificationService.markAllRead(req.user._id);
    return successResponse(res, 200, 'All notifications marked as read.', result);
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to mark notifications as read.');
  }
};

const markSingleAsRead = async (req, res) => {
  try {
    notificationService.markOneRead(req.user._id, req.params.id);
    return successResponse(res, 200, 'Notification marked as read.', { id: req.params.id });
  } catch (error) {
    return errorResponse(res, 500, error.message || 'Failed to mark notification as read.');
  }
};

module.exports = {
  getNotifications,
  markAllAsRead,
  markSingleAsRead
};
