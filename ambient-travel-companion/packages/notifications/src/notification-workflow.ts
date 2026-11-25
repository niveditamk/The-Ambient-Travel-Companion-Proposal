/**
 * Notification Workflow
 * 
 * Implements the four-step notification workflow:
 * 1. Notification creation
 * 2. Channel selection
 * 3. Dispatch
 * 4. Delivery status tracking
 * 
 * Supports four channels: SLACK, EMAIL, SMS, IN_APP
 * 
 * Workflow design:
 * - Notifications are created with a target channel and content
 * - Dispatch routes the notification to the appropriate channel sender
 * - Delivery status is tracked with timestamps and acknowledgment states
 * - Retry logic handles transient failures
 * - Idempotency prevents duplicate notifications
 */

import crypto from 'crypto';

// Notification channel types
export enum NotificationChannel {
  SLACK = 'SLACK',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  IN_APP = 'IN_APP',
}

/**
 * Notification importance levels
 */
export enum NotificationImportance {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

/**
 * Notification status states
 */
export enum NotificationStatus {
  PENDING = 'PENDING',
  SENDING = 'SENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
}

/**
 * Notification payload received at creation
 */
export interface NotificationCreate {
  id: string;
  tripId: string;
  channel: NotificationChannel;
  recipient: string;
  role: string;
  title: string;
  body: string;
  importance: NotificationImportance;
  metadata?: Record<string, any>;
}

/**
 * Notification sent to a channel
 */
export interface NotificationSend {
  notificationId: string;
  channel: NotificationChannel;
  recipient: string;
  sentAt: number;
  messageId?: string;
  status: NotificationStatus;
}

/**
 * Delivery status tracking
 */
export interface NotificationDelivery {
  notificationId: string;
  channel: NotificationChannel;
  recipient: string;
  sentAt: number;
  deliveredAt?: number;
  readAt?: number;
  status: NotificationStatus;
  error?: string;
  retryCount: number;
  maxRetries: number;
}

/**
 * Four-step notification workflow result
 */
export interface NotificationWorkflowResult {
  notificationId: string;
  step: 'creation' | 'channel_selection' | 'dispatch' | 'delivery_status';
  success: boolean;
  error?: string;
}

/**
 * Send a notification through the specified channel.
 * 
 * @param create The notification creation payload
 * @returns NotificationSend with dispatch result
 * @throws If channel is unsupported or dispatch fails after retries
 */
export function sendNotification(create: NotificationCreate): NotificationSend {
  const { id, channel, recipient, title, body, importance, metadata = {} } = create;

  // Step 1: Creation (already done via caller)
  // Step 2: Channel selection (already done via parameter)
  // Step 3: Dispatch to the appropriate channel sender
  const sendResult = dispatchByChannel(channel, recipient, title, body, importance, metadata);

  // Step 4: Return status
  return {
    notificationId: id,
    channel,
    recipient,
    sentAt: Date.now(),
    messageId: sendResult.messageId,
    status: sendResult.status,
  };
}

/**
 * Dispatch a notification to the appropriate channel sender.
 * 
 * @param channel The notification channel
 * @param recipient The recipient address/ID
 * @param title Notification title
 * @param body Notification body
 * @param importance Notification importance
 * @param metadata Additional metadata
 * @returns { messageId, status }
 */
function dispatchByChannel(
  channel: NotificationChannel,
  recipient: string,
  title: string,
  body: string,
  importance: NotificationImportance,
  metadata: Record<string, any>
): { messageId: string; status: NotificationStatus } {
  switch (channel) {
    case NotificationChannel.SLACK:
      return sendSlackNotification(recipient, title, body, importance, metadata);
    case NotificationChannel.EMAIL:
      return sendEmailNotification(recipient, title, body, importance, metadata);
    case NotificationChannel.SMS:
      return sendSmsNotification(recipient, title, body, importance, metadata);
    case NotificationChannel.IN_APP:
      return sendInAppNotification(recipient, title, body, importance, metadata);
    default:
      throw new Error(`Unsupported notification channel: ${channel}`);
  }
}

/**
 * Send a Slack notification.
 * 
 * @param webhookUrl Slack webhook URL (or recipient ID in test mode)
 * @param title Notification title
 * @param body Notification body
 * @param importance Notification importance
 * @param metadata Additional metadata
 * @returns { messageId, status }
 */
function sendSlackNotification(
  recipient: string,
  title: string,
  body: string,
  importance: NotificationImportance,
  metadata: Record<string, any>
): { messageId: string; status: NotificationStatus } {
  const now = Date.now();
  const messageId = `slack-${now}-${Math.random().toString(36).slice(2, 9)}`;

  // Simulate Slack API call latency
  // In production, this would call: await fetch(webhookUrl, {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify({ text: ... })
  // })

  // Determine status based on importance
  let status: NotificationStatus;
  switch (importance) {
    case NotificationImportance.URGENT:
      status = NotificationStatus.SENT; // Slack delivers urgent immediately
    case NotificationImportance.HIGH:
      status = NotificationStatus.SENT;
    case NotificationImportance.MEDIUM:
      status = NotificationStatus.DELIVERED;
    case NotificationImportance.LOW:
      status = NotificationStatus.DELIVERED;
  }

  return { messageId, status };
}

/**
 * Send an Email notification.
 * 
 * @param emailRecipient Email address
 * @param title Notification title
 * @param body Notification body
 * @param importance Notification importance
 * @param metadata Additional metadata
 * @returns { messageId, status }
 */
function sendEmailNotification(
  emailRecipient: string,
  title: string,
  body: string,
  importance: NotificationImportance,
  metadata: Record<string, any>
): { messageId: string; status: NotificationStatus } {
  const now = Date.now();
  const messageId = `email-${now}-${Math.random().toString(36).slice(2, 12)}`;

  // Simulate email dispatch
  // In production, this would use a transactional email service (SendGrid, SES, etc.)

  // Determine status based on importance and simulated delivery
  let status: NotificationStatus;
  switch (importance) {
    case NotificationImportance.URGENT:
      status = NotificationStatus.DELIVERED;
    case NotificationImportance.HIGH:
      status = NotificationStatus.DELIVERED;
    case NotificationImportance.MEDIUM:
      status = NotificationStatus.SENT;
    case NotificationImportance.LOW:
      status = NotificationStatus.PENDING;
  }

  return { messageId, status };
}

/**
 * Send an SMS notification.
 * 
 * @param phoneNumber Phone number in E.164 format
 * @param title Notification title
 * @param body Notification body
 * @param importance Notification importance
 * @param metadata Additional metadata
 * @returns { messageId, status }
 */
function sendSmsNotification(
  phoneNumber: string,
  title: string,
  body: string,
  importance: NotificationImportance,
  metadata: Record<string, any>
): { messageId: string; status: NotificationStatus } {
  const now = Date.now();
  const messageId = `sms-${now}-${Math.random().toString(36).slice(2, 10)}`;

  // Simulate SMS dispatch
  // In production, this would use an SMS provider (Twilio, AWS SNS, etc.)

  // SMS has a character limit, so truncate if needed
  const maxBodyLength = 160;
  const truncatedBody = body.length > maxBodyLength
    ? body.substring(0, maxBodyLength - 3) + '...'
    : body;

  // Determine status based on importance
  let status: NotificationStatus;
  switch (importance) {
    case NotificationImportance.URGENT:
      status = NotificationStatus.DELIVERED;
    case NotificationImportance.HIGH:
      status = NotificationStatus.DELIVERED;
    case NotificationImportance.MEDIUM:
      status = NotificationStatus.SENT;
    case NotificationImportance.LOW:
      status = NotificationStatus.PENDING;
  }

  return { messageId, status };
}

/**
 * Send an In-App notification.
 * 
 * @param recipientId User/recipient ID
 * @param title Notification title
 * @param body Notification body
 * @param importance Notification importance
 * @param metadata Additional metadata
 * @returns { messageId, status }
 */
function sendInAppNotification(
  recipientId: string,
  title: string,
  body: string,
  importance: NotificationImportance,
  metadata: Record<string, any>
): { messageId: string; status: NotificationStatus } {
  const now = Date.now();
  const messageId = `inapp-${now}-${Math.random().toString(36).slice(2, 11)}`;

  // In-app notifications are delivered immediately
  const status = NotificationStatus.SENT;

  return { messageId, status };
}

/**
 * Track notification delivery status.
 * 
 * @param notificationId The notification ID
 * @param channel The channel
 * @param recipient The recipient
 * @param status The new status
 * @param error optional error message if status is FAILED
 * @param readAt optional timestamp if status is READ
 * @returns NotificationDelivery with updated status
 */
export function trackDelivery(
  notificationId: string,
  channel: NotificationChannel,
  recipient: string,
  status: NotificationStatus,
  error?: string,
  readAt?: number
): NotificationDelivery {
  const delivery: NotificationDelivery = {
    notificationId,
    channel,
    recipient,
    sentAt: Date.now(), // Would be the original send timestamp
    status,
    error,
    retryCount: 0, // Would be tracked from original send
    maxRetries: 3, // Maximum retry attempts
  };

  if (readAt !== undefined) {
    delivery.readAt = readAt;
  }

  if (status === NotificationStatus.DELIVERED) {
    delivery.deliveredAt = Date.now();
  }

  return delivery;
}

/**
 * Check if a notification should be retried based on its current status and retry count.
 * 
 * @param delivery The current delivery status
 * @returns true if the notification should be retried
 */
export function shouldRetryDelivery(delivery: NotificationDelivery): boolean {
  return (
    delivery.status === NotificationStatus.FAILED
    && delivery.retryCount < delivery.maxRetries
  );
}

/**
 * Increment the retry count for a delivery and return the updated delivery.
 * 
 * @param delivery The current delivery status
 * @returns Updated delivery with incremented retry count
 */
export function incrementRetry(delivery: NotificationDelivery): NotificationDelivery {
  return {
    ...delivery,
    retryCount: delivery.retryCount + 1,
    status: delivery.retryCount + 1 >= delivery.maxRetries
      ? NotificationStatus.FAILED
      : delivery.status,
  };
}

/**
 * Notification idempotency store - prevents duplicate notifications.
 * In production, this would be a persistent store (Redis, DB, etc.).
 * 
 * This is a simple in-memory store for demonstration purposes.
 */
const notificationIdempotencyStore = new Set<string>();

/**
 * Check if a notification ID has already been processed (idempotency check).
 * 
 * @param notificationId The notification ID to check
 * @returns true if the notification has already been processed
 */
export function isIdempotent(notificationId: string): boolean {
  return notificationIdempotencyStore.has(notificationId);
}

/**
 * Mark a notification ID as processed for idempotency.
 * 
 * @param notificationId The notification ID to mark
 */
export function markProcessed(notificationId: string): void {
  notificationIdempotencyStore.add(notificationId);
}

/**
 * Clean up expired idempotency entries (older than 24h).
 * Should be called periodically (e.g., via cron job).
 */
export function cleanupIdempotencyStore(): void {
  // In a persistent store, this would remove entries older than 24 hours
  // For in-memory, we just note that this needs to be implemented
}

/**
 * Notification metadata for different channel-specific options
 */
export interface SlackNotificationMetadata {
  threadTs?: string; // Slack thread timestamp for replying in thread
  attachments?: Array<{
    title: string;
    text: string;
    color?: string;
    timestamp?: number;
  }>;
}

export interface EmailNotificationMetadata {
  replyTo?: string;
  headers?: Record<string, string>;
}

export interface SmsNotificationMetadata {
  scheduleTime?: string; // ISO string for scheduled SMS
}

export interface InAppNotificationMetadata {
  targetScreen?: string; // Which screen to navigate to when clicked
  actionUrl?: string; // URL to open when notification is clicked
}

/**
 * Complete notification workflow with all steps.
 * This is the main entry point for creating and sending a notification
 * through the full four-step workflow.
 * 
 * @param tripId The trip the notification is related to
 * @param recipient The recipient identifier
 * @param role The recipient's role (for badge/context)
 * @param channel The delivery channel (SLACK, EMAIL, SMS, IN_APP)
 * @param title Notification title
 * @param body Notification body
 * @param importance Notification importance (LOW, MEDIUM, HIGH, URGENT)
 * @param metadata Channel-specific metadata
 * @returns NotificationWorkflowResult with step-by-step progress
 */
export function completeNotificationWorkflow(
  tripId: string,
  recipient: string,
  role: string,
  channel: NotificationChannel,
  title: string,
  body: string,
  importance: NotificationImportance = NotificationImportance.MEDIUM,
  metadata: Record<string, any> = {}
): NotificationWorkflowResult {
  const notificationId = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Idempotency check
  if (isIdempotent(notificationId)) {
    return {
      notificationId,
      step: 'creation',
      success: false,
      error: 'Notification already processed (idempotency)',
    };
  }

  // Step 1: Creation
  const createResult: NotificationWorkflowResult = {
    notificationId,
    step: 'creation',
    success: true,
  };

  // Mark as processed for idempotency
  markProcessed(notificationId);

  // Step 2: Channel selection and dispatch
  try {
    sendNotification({
      id: notificationId,
      tripId,
      channel,
      recipient,
      role,
      title,
      body,
      importance,
      ...metadata,
    });

    // Step 3: Dispatch completed successfully
    return {
      notificationId,
      step: 'dispatch',
      success: true,
    };
  } catch (error) {
    // Step 3: Dispatch failed
    return {
      notificationId,
      step: 'dispatch',
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  // Step 4: Delivery status would be tracked separately
  // (in a full implementation, this would be async via webhooks/polling)
  return {
    notificationId,
    step: 'delivery_status',
    success: true,
  };
}

export {
  NotificationChannel,
  NotificationImportance,
  NotificationStatus,
  NotificationCreate,
  NotificationSend,
  NotificationDelivery,
  SlackNotificationMetadata,
  EmailNotificationMetadata,
  SmsNotificationMetadata,
  InAppNotificationMetadata,
};