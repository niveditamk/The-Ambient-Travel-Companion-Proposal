/** The audience / purpose of a notification. */
export enum NotificationType {
  TRAVELLER_ALERT = 'TRAVELLER_ALERT',
  ATTENDEE_MESSAGE = 'ATTENDEE_MESSAGE',
  PROVIDER_REQUEST = 'PROVIDER_REQUEST',
}

/** Communication channel for a notification. */
export enum NotificationChannel {
  SLACK = 'SLACK',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  IN_APP = 'IN_APP',
}

/** Delivery status of a notification. */
export enum NotificationStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED',
}

/** Possible traveller responses to a disruption alert. */
export enum TravellerResponse {
  CONFIRM_LATE = 'CONFIRM_LATE',
  ASK_LATER = 'ASK_LATER',
  ALL_GOOD = 'ALL_GOOD',
}

/** A notification dispatched to any recipient. */
export interface Notification {
  id: string;
  tripId: string;
  type: NotificationType;
  channel: NotificationChannel;
  recipient: string;      // email, phone, Slack user/channel id
  subject?: string;       // used for EMAIL
  body: string;
  status: NotificationStatus;
  sentAt?: string;        // ISO-8601
  response?: TravellerResponse;
  respondedAt?: string;   // ISO-8601
  createdAt: string;      // ISO-8601
}
