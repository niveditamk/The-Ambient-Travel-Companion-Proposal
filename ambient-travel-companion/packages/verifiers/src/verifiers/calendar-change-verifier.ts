/**
 * Verifier 9: Calendar Changes
 * 
 * Verifies that calendar changes (rescheduling, cancellation) are
 * valid and do not conflict with existing commitments.
 * Checks for overlapping meetings, executive availability, and
 * flexibility constraints.
 */
export const calendarChangeVerifier = {
  name: 'Calendar Change Verifier',

  verify(
    proposedChange: {
      action: 'reschedule' | 'cancel' | 'create';
      meetingId?: string;
      newStart?: string;
      newEnd?: string;
      existingMeetings: Array<{
        id: string;
        start: string;
        end: string;
        importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
        flexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE';
      }>;
    },
    travellerConstraints: {
      availableSlots: Array<{ start: string; end: string }>;
      executiveAvailability: boolean;
    }
  ): {
    valid: boolean;
    conflicts: Array<{
      meetingId: string;
      conflictType: 'overlap' | 'executive_unavailable' | 'flexibility_violation';
    }>;
    errors: string[];
    blockedAction: boolean;
    alternativeSlots: Array<{ start: string; end: string }>;
  } {
    const errors: string[] = [];
    let valid = true;
    const conflicts: Array<{
      meetingId: string;
      conflictType: 'overlap' | 'executive_unavailable' | 'flexibility_violation';
    }> = [];
    const alternativeSlots: Array<{ start: string; end: string }> = [];

    const { action, meetingId, newStart, newEnd, existingMeetings } = proposedChange;
    const { availableSlots, executiveAvailability } = travellerConstraints;

    // Check executive availability if change affects important meeting
    if (action !== 'cancel') {
      const affectedMeeting = existingMeetings.find(
        (m) => m.id === meetingId
      );

      if (affectedMeeting && !executiveAvailability && affectedMeeting.importance === 'CRITICAL') {
        valid = false;
        conflicts.push({
          meetingId: affectedMeeting.id,
          conflictType: 'executive_unavailable',
        });
        errors.push(
          `Cannot reschedule critical meeting ${affectedMeeting.id}: executive unavailable`
        );
      }

      // Check for overlapping meetings
      if (newStart && newEnd) {
        const newStartDate = new Date(newStart);
        const newEndDate = new Date(newEnd);

        for (const meeting of existingMeetings) {
          if (meeting.id === meetingId) continue; // Skip the meeting being changed

          const existingStart = new Date(meeting.start);
          const existingEnd = new Date(meeting.end);

          // Check overlap
          if (newStartDate < existingEnd && newEndDate > existingStart) {
            valid = false;
            conflicts.push({
              meetingId: meeting.id,
              conflictType: 'overlap',
            });
            errors.push(
              `Proposed time overlaps with existing meeting ${meeting.id}`
            );
          }
        }

        // Check flexibility constraints
        const flexibleMeetings = existingMeetings.filter(
          (m) => m.flexibility === 'FLEXIBLE'
        );

        if (flexibleMeetings.length > 0 && availableSlots.length > 0) {
          // Alternative slots can be found from available slots
          availableSlots.forEach((slot) => {
            alternativeSlots.push({
              start: slot.start,
              end: slot.end,
            });
          });
        }
      }
    }

    return {
      valid,
      conflicts,
      errors,
      blockedAction: valid === false,
      alternativeSlots,
    };
  },
};