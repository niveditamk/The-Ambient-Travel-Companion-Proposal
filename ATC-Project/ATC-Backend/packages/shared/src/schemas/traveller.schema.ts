import { z } from 'zod';

export const TravellerPreferencesSchema = z.object({
  seatPreference: z.enum(['window', 'aisle', 'middle']).optional(),
  mealPreference: z.string().optional(),
  loyaltyPrograms: z.record(z.string(), z.string()).optional(),
  specialAssistance: z.string().optional(),
  preferredContactChannel: z.enum(['SLACK', 'EMAIL', 'SMS', 'IN_APP']).optional(),
});

export type ValidatedTravellerPreferences = z.infer<typeof TravellerPreferencesSchema>;

export const EmergencyContactSchema = z.object({
  id: z.string(),
  travellerId: z.string(),
  name: z.string().min(1),
  phone: z.string().min(1),
  email: z.string().email(),
  relationship: z.string().min(1),
});

export type ValidatedEmergencyContact = z.infer<typeof EmergencyContactSchema>;

export const TravellerSchema = z.object({
  id: z.string(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(1),
  preferences: TravellerPreferencesSchema.optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ValidatedTraveller = z.infer<typeof TravellerSchema>;
