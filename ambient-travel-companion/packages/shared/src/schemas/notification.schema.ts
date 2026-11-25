import { z } from 'zod';

export const NotificationTypeSchema = z.enum([
  'TRAVELLER_ALERT',
  'ATTENDEE_MESSAGE',
  'PROVIDER_REQUEST',
]);

export type ValidatedNotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationChannelSchema = z.enum(['SLACK', 'EMAIL', 'SMS', 'IN_APP']);
export type ValidatedNotificationChannel = z.infer<typeof NotificationChannelSchema>;

export const NotificationStatusSchema = z.enum([
  'PENDING',
  'SENT',
  'DELIVERED',
  'READ',
  'FAILED',
]);

export type ValidatedNotificationStatus = z.infer<typeof NotificationStatusSchema>;

export const TravellerResponseSchema = z.enum(['CONFIRM_LATE', 'ASK_LATER', 'ALL_GOOD']);
export type ValidatedTravellerResponse = z.infer<typeof TravellerResponseSchema>;

export const NotificationSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  type: NotificationTypeSchema,
  channel: NotificationChannelSchema,
  recipient: z.string().min(1),
  subject: z.string().optional(),
  body: z.string().min(1),
  status: NotificationStatusSchema,
  sentAt: z.string().datetime().optional(),
  response: TravellerResponseSchema.optional(),
  respondedAt: z.string().datetime().optional(),
  createdAt: z.string().datetime(),
});

export type ValidatedNotification = z.infer<typeof NotificationSchema>;
