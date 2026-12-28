import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Plane,
  Shield,
  UserPlus,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { BoardingPassCard } from '../components/aviation';
import { api } from '../services/api';

const PHONE_AREA_CODES = [
  { value: '+1', label: '+1 (US / Canada)' },
  { value: '+44', label: '+44 (United Kingdom)' },
  { value: '+91', label: '+91 (India)' },
  { value: '+49', label: '+49 (Germany)' },
  { value: '+33', label: '+33 (France)' },
  { value: '+65', label: '+65 (Singapore)' },
  { value: '+81', label: '+81 (Japan)' },
  { value: '+61', label: '+61 (Australia)' },
  { value: '+971', label: '+971 (UAE)' },
];

const AIRPORT_CODES = [
  { value: 'SFO', label: 'SFO — San Francisco Intl' },
  { value: 'JFK', label: 'JFK — New York JFK' },
  { value: 'ORD', label: 'ORD — Chicago O\'Hare' },
  { value: 'LAX', label: 'LAX — Los Angeles Intl' },
  { value: 'ATL', label: 'ATL — Atlanta Hartsfield' },
  { value: 'BOS', label: 'BOS — Boston Logan' },
  { value: 'DEN', label: 'DEN — Denver Intl' },
  { value: 'DFW', label: 'DFW — Dallas/Fort Worth' },
  { value: 'SEA', label: 'SEA — Seattle-Tacoma' },
  { value: 'MIA', label: 'MIA — Miami Intl' },
  { value: 'EWR', label: 'EWR — Newark Liberty' },
  { value: 'IAD', label: 'IAD — Washington Dulles' },
  { value: 'LHR', label: 'LHR — London Heathrow' },
  { value: 'FRA', label: 'FRA — Frankfurt' },
  { value: 'CDG', label: 'CDG — Paris CDG' },
  { value: 'SIN', label: 'SIN — Singapore Changi' },
  { value: 'NRT', label: 'NRT — Tokyo Narita' },
  { value: 'DXB', label: 'DXB — Dubai Intl' },
  { value: 'DEL', label: 'DEL — New Delhi IGI' },
  { value: 'BOM', label: 'BOM — Mumbai CSMI' },
  { value: 'BLR', label: 'BLR — Bengaluru KIA' },
];

export function RegistrationPage() {
  const navigate = useNavigate();

  const tomorrowBase = new Date(Date.now() + 24 * 3600_000);
  const depDefault = new Date(tomorrowBase);
  depDefault.setHours(8, 0, 0, 0);
  const arrDefault = new Date(tomorrowBase);
  arrDefault.setHours(16, 30, 0, 0);
  const mtgDefault = new Date(tomorrowBase);
  mtgDefault.setHours(18, 0, 0, 0);

  const toLocalInput = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phoneAreaCode: '+1',
    phoneLocal: '',
    seatPreference: 'window',
    mealPreference: 'regular',
    contactChannel: 'SLACK',
    tripTitle: '',
    flightNumber: 'AA100',
    airline: 'American Airlines',
    departureAirport: 'SFO',
    arrivalAirport: 'JFK',
    scheduledDeparture: toLocalInput(depDefault),
    scheduledArrival: toLocalInput(arrDefault),
    meetingTitle: '',
    meetingLocation: '',
    meetingStart: toLocalInput(mtgDefault),
    meetingImportance: 'CRITICAL',
    meetingFlexibility: 'RIGID',
    hotelName: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [createdTripId, setCreatedTripId] = useState<string | null>(null);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!formData.firstName.trim()) errs.firstName = 'First name is required';
    if (!formData.lastName.trim()) errs.lastName = 'Last name is required';
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errs.email = 'Valid corporate email required';
    }
    if (!formData.flightNumber.trim()) errs.flightNumber = 'Flight number is required';
    if (formData.departureAirport === formData.arrivalAirport) {
      errs.arrivalAirport = 'Destination must differ from origin';
    }
    if (new Date(formData.scheduledArrival).getTime() <= new Date(formData.scheduledDeparture).getTime()) {
      errs.scheduledArrival = 'Arrival must be after departure';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setLoading(true);
    try {
      const phone = formData.phoneLocal.trim()
        ? `${formData.phoneAreaCode} ${formData.phoneLocal.trim()}`
        : undefined;

      const traveller = await api.createTraveller({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim(),
        phone,
        preferences: {
          seatPreference: formData.seatPreference,
          mealPreference: formData.mealPreference,
          preferredContactChannel: formData.contactChannel,
        },
      });

      const depIso = new Date(formData.scheduledDeparture).toISOString();
      const arrIso = new Date(formData.scheduledArrival).toISOString();
      const tripTitle =
        formData.tripTitle.trim() || `${formData.departureAirport} → ${formData.arrivalAirport} Executive Trip`;

      const trip = await api.createTrip({
        travellerId: traveller.id,
        title: tripTitle,
        description: `Registered via ATC Executive Portal (${formData.flightNumber})`,
        startDate: depIso,
        endDate: arrIso,
      });

      await api.createFlightLeg({
        tripId: trip.id,
        flightNumber: formData.flightNumber.trim().toUpperCase(),
        airline: formData.airline.trim() || 'Carrier',
        departureAirport: formData.departureAirport,
        arrivalAirport: formData.arrivalAirport,
        scheduledDeparture: depIso,
        scheduledArrival: arrIso,
        legOrder: 0,
        isConnection: false,
      });

      if (formData.meetingTitle.trim()) {
        const mtgStart = new Date(formData.meetingStart);
        const mtgEnd = new Date(mtgStart.getTime() + 60 * 60_000);
        await api.createMeeting({
          tripId: trip.id,
          title: formData.meetingTitle.trim(),
          location: formData.meetingLocation.trim() || `${formData.arrivalAirport} Metro`,
          scheduledStart: mtgStart.toISOString(),
          scheduledEnd: mtgEnd.toISOString(),
          importance: formData.meetingImportance,
          flexibility: formData.meetingFlexibility,
        });
      }

      if (formData.hotelName.trim()) {
        const checkOut = new Date(new Date(formData.scheduledArrival).getTime() + 24 * 3600_000).toISOString();
        await api.createHotel({
          tripId: trip.id,
          hotelName: formData.hotelName.trim(),
          address: `${formData.arrivalAirport} Downtown`,
          checkIn: arrIso,
          checkOut,
          lateCheckInAllowed: true,
          guestName: `${formData.firstName} ${formData.lastName}`.trim(),
        });
      }

      await api.runOrchestration(trip.id).catch(() => null);
      setCreatedTripId(trip.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Registration failed. Ensure the API server is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Departure Terminal Visual Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#D8E5F2] bg-[#0B2239] shadow-sm">
        <img
          src="/images/fleet-terminal-apron.jpg"
          alt="Airport Terminal Gates and Fleet Operations"
          className="w-full h-32 sm:h-36 object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239] via-[#0B2239]/85 to-transparent p-5 flex flex-col justify-end">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#7DD3FC] font-semibold">
            Traveller &amp; Flight Intake Desk
          </div>
          <h2 className="text-lg font-bold text-white mt-0.5">
            Register Corporate Traveller, Flight Sector &amp; Protected Commitments
          </h2>
        </div>
      </div>

      {createdTripId && (
        <div
          role="status"
          className="p-4 rounded-xl bg-[#EAF4FF] border border-[#2563EB]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#1E40AF]"
        >
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[#2563EB] shrink-0" />
            <div className="text-xs">
              <span className="font-semibold text-sm block text-[#102A43]">Itinerary Registered &amp; Evaluated ({createdTripId})</span>
              Traveller, trip, flight leg, protections, and initial agent evaluation saved to SQLite.
            </div>
          </div>
          <Button size="sm" variant="primary" onClick={() => navigate(`/trips/${createdTripId}`)}>
            Open Trip Dossier
          </Button>
        </div>
      )}

      {submitError && (
        <div role="alert" className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/35 flex items-center gap-2 text-xs text-[#DC2626]">
          <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <BoardingPassCard
        flightNumber={formData.flightNumber || 'AA100'}
        airline={formData.airline || 'Carrier'}
        origin={formData.departureAirport}
        destination={formData.arrivalAirport}
        scheduledDeparture={new Date(formData.scheduledDeparture || Date.now()).toISOString()}
        scheduledArrival={new Date(formData.scheduledArrival || Date.now() + 5 * 3600_000).toISOString()}
        status="SCHEDULED"
        delayMinutes={0}
        travellerName={
          formData.firstName || formData.lastName
            ? `${formData.firstName} ${formData.lastName}`.trim()
            : 'Executive Traveller (Draft)'
        }
        seatClass={`${formData.seatPreference.toUpperCase()} · PRE-FLIGHT DRAFT`}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form onSubmit={(e) => void handleSubmit(e)} className="xl:col-span-8 space-y-6">
          <Card title="1. Traveller Profile & Contact Channel" subtitle="Persists executive contact preferences and alert routing">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="First Name *"
                placeholder="Elena"
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                error={errors.firstName}
              />
              <Input
                label="Last Name *"
                placeholder="Rostova"
                value={formData.lastName}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                error={errors.lastName}
              />
              <Input
                label="Corporate Email *"
                type="email"
                placeholder="elena@acme.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                error={errors.email}
              />
              <Select
                label="Primary Alert Channel"
                value={formData.contactChannel}
                onChange={(e) => setFormData({ ...formData, contactChannel: e.target.value })}
                options={[
                  { value: 'SLACK', label: 'Slack Instant Dispatch' },
                  { value: 'SMS', label: 'SMS Cellular Push' },
                  { value: 'EMAIL', label: 'Corporate Email Digest' },
                  { value: 'IN_APP', label: 'In-App SSE Telemetry' },
                ]}
              />
              <Select
                label="Country Calling Code"
                value={formData.phoneAreaCode}
                onChange={(e) => setFormData({ ...formData, phoneAreaCode: e.target.value })}
                options={PHONE_AREA_CODES}
              />
              <Input
                label="Mobile Number"
                placeholder="415-555-0192"
                value={formData.phoneLocal}
                onChange={(e) => setFormData({ ...formData, phoneLocal: e.target.value })}
              />
            </div>
          </Card>

          <Card title="2. Flight Leg & Schedule" subtitle="Primary flight segment tracked by Radar Poller and Time Agent">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Input
                  label="Trip Title"
                  placeholder="Q4 Board Brief (SFO → JFK)"
                  value={formData.tripTitle}
                  onChange={(e) => setFormData({ ...formData, tripTitle: e.target.value })}
                />
              </div>
              <Input
                label="Flight Number *"
                placeholder="AA100"
                value={formData.flightNumber}
                onChange={(e) => setFormData({ ...formData, flightNumber: e.target.value })}
                error={errors.flightNumber}
              />
              <Input
                label="Operating Carrier"
                placeholder="American Airlines"
                value={formData.airline}
                onChange={(e) => setFormData({ ...formData, airline: e.target.value })}
              />
              <Select
                label="Origin Airport"
                value={formData.departureAirport}
                onChange={(e) => setFormData({ ...formData, departureAirport: e.target.value })}
                options={AIRPORT_CODES}
              />
              <Select
                label="Destination Airport"
                value={formData.arrivalAirport}
                onChange={(e) => setFormData({ ...formData, arrivalAirport: e.target.value })}
                options={AIRPORT_CODES}
                error={errors.arrivalAirport}
              />
              <Input
                label="Scheduled Departure *"
                type="datetime-local"
                value={formData.scheduledDeparture}
                onChange={(e) => setFormData({ ...formData, scheduledDeparture: e.target.value })}
              />
              <div className="md:col-span-2">
                <Input
                  label="Scheduled Arrival *"
                  type="datetime-local"
                  value={formData.scheduledArrival}
                  onChange={(e) => setFormData({ ...formData, scheduledArrival: e.target.value })}
                  error={errors.scheduledArrival}
                />
              </div>
            </div>
          </Card>

          <Card title="3. Protected Meeting & Hotel Hold" subtitle="Impact Agent weights and late check-in guardrails">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Meeting Title"
                placeholder="Executive Keynote / Board Session"
                value={formData.meetingTitle}
                onChange={(e) => setFormData({ ...formData, meetingTitle: e.target.value })}
              />
              <Input
                label="Meeting Location"
                placeholder="Manhattan HQ, Conf Room A"
                value={formData.meetingLocation}
                onChange={(e) => setFormData({ ...formData, meetingLocation: e.target.value })}
              />
              <Input
                label="Meeting Start Time"
                type="datetime-local"
                value={formData.meetingStart}
                onChange={(e) => setFormData({ ...formData, meetingStart: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Importance"
                  value={formData.meetingImportance}
                  onChange={(e) => setFormData({ ...formData, meetingImportance: e.target.value })}
                  options={[
                    { value: 'CRITICAL', label: 'CRITICAL' },
                    { value: 'HIGH', label: 'HIGH' },
                    { value: 'MEDIUM', label: 'MEDIUM' },
                    { value: 'LOW', label: 'LOW' },
                  ]}
                />
                <Select
                  label="Flexibility"
                  value={formData.meetingFlexibility}
                  onChange={(e) => setFormData({ ...formData, meetingFlexibility: e.target.value })}
                  options={[
                    { value: 'RIGID', label: 'RIGID' },
                    { value: 'FLEXIBLE_30M', label: '±30m' },
                    { value: 'FLEXIBLE_2H', label: '±2h' },
                    { value: 'RESCHEDULABLE', label: 'Movable' },
                  ]}
                />
              </div>
              <div className="md:col-span-2">
                <Input
                  label="Hotel Property (Auto Late Check-In Protection)"
                  placeholder="The Manhattan Executive Suites"
                  value={formData.hotelName}
                  onChange={(e) => setFormData({ ...formData, hotelName: e.target.value })}
                />
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => navigate('/trips')}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="lg" loading={loading} rightIcon={<ArrowRight className="h-4 w-4" />}>
              Register Itinerary &amp; Activate Agents
            </Button>
          </div>
        </form>

        {/* Live Itinerary Summary Preview */}
        <div className="xl:col-span-4 space-y-4">
          <Card title="Live Intake Preview" subtitle="Verified before SQLite persistence">
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#D8E5F2]">
                <span className="text-[#52677D]">Protection Tier</span>
                <Badge variant="info">
                  <Shield className="h-3 w-3 mr-1 inline" /> Tier 1 Autonomous
                </Badge>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[#102A43] font-medium">
                  <UserPlus className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span>
                    {formData.firstName || 'Traveller'} {formData.lastName || 'Name'}
                  </span>
                </div>
                <div className="text-[#52677D] font-mono pl-5">{formData.email || 'pending@company.com'}</div>
              </div>
              <div className="p-3 rounded-md bg-[#EAF4FF] border border-[#D8E5F2] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-mono font-semibold text-[#102A43]">
                    <Plane className="h-3.5 w-3.5 text-[#2563EB]" />
                    {formData.departureAirport} → {formData.arrivalAirport}
                  </span>
                  <span className="font-mono font-semibold text-[#2563EB]">{formData.flightNumber.toUpperCase()}</span>
                </div>
                <div className="text-[11px] text-[#52677D]">{formData.airline}</div>
              </div>
              <div className="flex items-center gap-2 text-[#102A43]">
                <Calendar className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
                <span className="truncate">
                  {formData.meetingTitle || 'No meeting deadline specified'} ({formData.meetingImportance})
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#102A43]">
                <Building2 className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                <span className="truncate">{formData.hotelName || 'No hotel hold specified'}</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
