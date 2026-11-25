/** Importance level of a meeting. */
export enum MeetingImportance {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

/** Scheduling flexibility of a meeting. */
export enum MeetingFlexibility {
  RIGID = 'RIGID',
  SOMEWHAT_FLEXIBLE = 'SOMEWHAT_FLEXIBLE',
  FLEXIBLE = 'FLEXIBLE',
}

/** A meeting or commitment associated with a trip. */
export interface Meeting {
  id: string;
  tripId: string;
  title: string;
  description?: string;
  location: string;
  scheduledStart: string; // ISO-8601
  scheduledEnd: string;   // ISO-8601
  importance: MeetingImportance;
  flexibility: MeetingFlexibility;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

/** An attendee of a meeting. */
export interface Attendee {
  id: string;
  meetingId?: string;
  name: string;
  email: string;
  role?: string;
  title?: string;
  isExecutive: boolean;
}
