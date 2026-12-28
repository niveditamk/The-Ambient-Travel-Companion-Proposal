# Role-Based Access Control (RBAC)

| Role | Website Access | Public Signup | Capabilities |
| :--- | :--- | :--- | :--- |
| `TRAVELLER` / `CUSTOMER` | Customer Website (`5173`) | Yes (automatic default) | Own trips, sandbox bookings, hotels, meetings, rides, personal AI assistant, personal approval decisions (`APPROVE` / `REJECT` / `MODIFY`). Denied (`403`) on all Admin Website endpoints & login. |
| `ADMIN` | Admin Website (`5174`) | Never | Full system operations, customer/booking governance, role promotion (`PATCH /api/admin/users/:id/role`), security audit logs, ML training/rollback, research benchmarks. |
| `APPROVER` | Admin Website (`5174`) | Never | Review and vote on high-impact recovery quorum approvals across managed corporate trips. |
| `OPERATOR` | Admin Website (`5174`) | Never | Operations monitoring, event queue dispatch, disruption triggers, alternative searches. |
| `VIEWER` | Admin Website (`5174`) | Never | Read-only operational dashboards and metrics inspection. |

## Ownership Isolation
Backend middleware (`authenticateRequest`, `assertTripOwnership`, `getAccessibleTripIds`) derives identity exclusively from the verified JWT + non-revoked database session, never from request body IDs or client storage.
