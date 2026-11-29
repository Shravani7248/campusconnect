import Notification from "../models/Notification.js";
import User from "../models/User.js";

const TYPE_TO_PREF_KEY = {
  course: "courseNotifications",
  placement: "placementNotifications",
  event: "eventNotifications",
  system: "systemNotifications",
  academic: "systemNotifications",
};

/**
 * Safely create an in-app notification without throwing into caller business logic.
 * Respects the recipient's saved notificationPreferences.
 */
export const createNotification = async ({
  recipient,
  title,
  message,
  type = "system",
  relatedEntity = null,
}) => {
  if (!recipient || !title || !message) return null;

  try {
    const prefKey = TYPE_TO_PREF_KEY[type];
    if (prefKey) {
      const user = await User.findById(recipient).select("notificationPreferences");
      if (user?.notificationPreferences?.[prefKey] === false) {
        return null;
      }
    }

    const payload = {
      recipient,
      title: String(title).trim(),
      message: String(message).trim(),
      type,
    };

    if (relatedEntity && (relatedEntity.entityType || relatedEntity.entityId)) {
      payload.relatedEntity = {
        entityType: relatedEntity.entityType || "",
        entityId: relatedEntity.entityId || null,
      };
    }

    return await Notification.create(payload);
  } catch (error) {
    console.error("Failed to create in-app notification:", error.message);
    return null;
  }
};
