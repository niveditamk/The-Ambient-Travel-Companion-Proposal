/** Traveller preferences for travel arrangements. */
export interface TravellerPreferences {
    seatPreference?: 'window' | 'aisle' | 'middle';
    mealPreference?: string;
    loyaltyPrograms?: Record<string, string>;
    specialAssistance?: string;
    preferredContactChannel?: 'SLACK' | 'EMAIL' | 'SMS' | 'IN_APP';
}
/** Emergency contact for a traveller. */
export interface EmergencyContact {
    id: string;
    travellerId: string;
    name: string;
    phone: string;
    email: string;
    relationship: string;
}
/** A registered traveller in the ATC system. */
export interface Traveller {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    preferences?: TravellerPreferences;
    createdAt: Date;
    updatedAt: Date;
}
//# sourceMappingURL=traveller.d.ts.map