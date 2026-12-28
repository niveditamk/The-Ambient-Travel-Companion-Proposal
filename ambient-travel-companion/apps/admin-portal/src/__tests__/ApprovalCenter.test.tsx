// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ApprovalCenter } from '../pages/ApprovalCenter';
import { api } from '../services/api';

afterEach(() => {
  cleanup();
});

vi.mock('../hooks/useTrips', () => ({
  useTrips: () => ({
    trips: [
      {
        id: 'TRIP-RTL-1',
        travellerId: 'trv-1',
        travellerName: 'Alex Mercer',
        title: 'SFO to JFK Board Trip',
        route: 'SFO -> JFK',
        status: 'DISRUPTED',
        departureDate: '2026-12-07T08:00:00Z',
        arrivalDate: '2026-12-07T16:00:00Z',
        delayMinutes: 95,
        riskScore: 78,
        pArriveOnTime: 42,
        pConnection: 25,
        impactScore: 90,
        flightLegs: [],
        meetings: [],
        hotels: [],
        transportation: [],
        updatedAt: '2026-12-07T10:00:00Z',
      },
    ],
    loading: false,
    refresh: vi.fn().mockResolvedValue(undefined),
  }),
}));

describe('ApprovalCenter React Testing Library suite', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('locks Approve/Reject until APPROVER logs in, then executes real approval flow', async () => {
    const planState = {
      tripId: 'TRIP-RTL-1',
      status: 'DISRUPTED',
      latestDecision: null,
      approvalRequests: [
        {
          id: 'req-1',
          planId: 'plan-1',
          action: 'PROPOSE_RECOVERY',
          status: 'PROPOSED',
          requiredQuorum: 1,
          approvedVotes: 0,
          options: [
            { id: 'opt-dl', type: 'REBOOK_FLIGHT', description: 'Rebook onto DL 402 Direct', pArriveOnTime: 0.91 },
          ],
          selectedOption: null,
          createdAt: Date.now(),
        },
      ],
      approvalHistory: [],
    };

    const getStateSpy = vi.spyOn(api, 'getOrchestrationState').mockResolvedValue(planState as any);
    vi.spyOn(api, 'getApprovals').mockResolvedValue({ approvalHistory: [] } as any);
    const loginSpy = vi.spyOn(api, 'login').mockResolvedValue({
      token: 'tok-approver',
      expiresAt: Date.now() + 3600_000,
      user: { id: 'u1', email: 'approver@acme.com', name: 'Executive Approver', role: 'APPROVER' },
    });
    const submitSpy = vi.spyOn(api, 'submitApproval').mockImplementation(async () => {
      planState.approvalRequests[0]!.status = 'APPROVED';
      planState.approvalRequests[0]!.approvedVotes = 1;
      planState.approvalRequests[0]!.selectedOption = planState.approvalRequests[0]!.options[0] as any;
      return {
        planId: 'plan-1',
        response: 'APPROVED',
        respondedBy: 'Executive Approver',
        role: 'APPROVER',
        status: 'APPROVED',
        execution: { executed: true, message: 'Executed in sandbox.' },
      } as any;
    });

    render(<ApprovalCenter />);

    const approveBtn = await screen.findByRole('button', { name: /^Approve$/i });
    const rejectBtn = screen.getByRole('button', { name: /^Reject$/i });
    expect(approveBtn).toBeDisabled();
    expect(rejectBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('approver@acme.com'), { target: { value: 'approver@acme.com' } });
    fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'test-approver-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in to approve/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalled();
      expect(approveBtn).not.toBeDisabled();
    });

    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith('TRIP-RTL-1', {
        response: 'APPROVED',
        respondedBy: 'Executive Approver',
        recoveryPlanId: 'plan-1',
        selectedOptionId: 'opt-dl',
      });
    });

    expect(await screen.findByText(/Approval recorded by Executive Approver/i)).toBeInTheDocument();
    expect(getStateSpy).toHaveBeenCalled();
  });

  it('displays error banner when backend rejects duplicate approval', async () => {
    localStorage.setItem(
      'atc_admin_user',
      JSON.stringify({ id: 'u1', email: 'approver@acme.com', name: 'Executive Approver', role: 'APPROVER' })
    );
    vi.spyOn(api, 'getOrchestrationState').mockResolvedValue({
      approvalRequests: [
        {
          id: 'req-dup',
          planId: 'plan-dup',
          action: 'PROPOSE_RECOVERY',
          status: 'PROPOSED',
          requiredQuorum: 1,
          options: [{ id: 'opt-1', type: 'REBOOK_FLIGHT', description: 'Alt flight UA 100' }],
          selectedOption: null,
          createdAt: Date.now(),
        },
      ],
    } as any);
    vi.spyOn(api, 'getApprovals').mockResolvedValue({ approvalHistory: [] } as any);
    vi.spyOn(api, 'submitApproval').mockRejectedValue(new Error('Duplicate vote rejected (409)'));

    render(<ApprovalCenter />);
    const approveBtn = await screen.findByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtn);

    expect(await screen.findByText(/Duplicate vote rejected/i)).toBeInTheDocument();
  });
});
