import { z } from 'zod';

export const MeetingImportanceSchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export type ValidatedMeetingImportance = z.infer<typeof MeetingImportanceSchema>;

export const MeetingFlexibilitySchema = z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']);
export type ValidatedMeetingFlexibility = z.infer<typeof MeetingFlexibilitySchema>;

export const AttendeeSchema = z.object({
  id: z.string(),
  meetingId: z.string().optional(),
  name: z.string().min(1),
  email: z.string().email(),
  role: z.string().optional(),
  title: z.string().optional(),
  isExecutive: z.boolean(),
});

export type ValidatedAttendee = z.infer<typeof AttendeeSchema>;

export const MeetingSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  title: z.string().min(1),
  description: z.string().optional(),
  location: z.string().min(1),
  scheduledStart: z.string().datetime(),
  scheduledEnd: z.string().datetime(),
  importance: MeetingImportanceSchema,
  flexibility: MeetingFlexibilitySchema,
  tags: z.array(z.string()),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ValidatedMeeting = z.infer<typeof MeetingSchema>;
