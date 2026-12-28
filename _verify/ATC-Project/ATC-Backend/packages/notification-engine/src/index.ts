/**
 * Notification Engine
 * 
 * Consolidated notification and approval engine combining:
 * - Four-channel notification dispatch (SLACK, EMAIL, SMS, IN_APP)
 * - Human approval with multi-traveller quorum (2 of 3 required)
 * - Backend-enforced approval with 10-minute timeout
 * - CRITICAL SECURITY: Frontend approval alone never authorizes external operations
 */

// Notification workflow types and functions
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
  completeNotificationWorkflow, 
  sendNotification, 
  trackDelivery, 
  shouldRetryDelivery, 
  incrementRetry, 
  isIdempotent, 
  markProcessed, 
  cleanupIdempotencyStore 
} from './notification-workflow.js';

// Approval and quorum types and functions
export { 
  ApprovalResponse, 
  ApprovalStatus, 
  QuorumConfig, 
  ApprovalRecord, 
  ApprovalRequest, 
  ApprovalResponseRecord, 
  checkQuorum, 
  getQuorumStatus, 
  createApprovalRequest, 
  addResponse, 
  processTimeout, 
  validateApprovalForAction, 
  executeApprovedAction, 
} from './approval-quorum.js';

