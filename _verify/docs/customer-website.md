# Customer Website (`apps/customer-portal`)

- **Default Local URL:** `http://localhost:5173`
- **Workspace Package:** `@atc/customer-portal`
- **Design System:** Warm Ivory (`#FFF9F1`), White (`#FFFFFF`), Marigold Yellow (`#FFBC12`), Soft Peach (`#FFE5D5`), Light Lavender (`#F4E8FC`), Orchid Purple (`#762197`), Graphite Text (`#302B36`).

## Implemented Pages & Capabilities
- **Public Airline Homepage (`/`):** Hero aircraft section, One-Way / Round-Trip / Multi-City flight search panel (`/api/customer/public/flights/search`), how-it-works guide, disruption protection overview, FAQ, contact & footer links.
- **Public Flight Search & 10-Step Duffel Test-Mode Booking (`/flights`):** Real-time sandbox offer selection, passenger info, hotel/meeting/transfer attachment, booking confirmation ack, provider readback verification (`POST /api/customer/bookings/book`), sandbox reference generation, and direct trip linking.
- **Customer Authentication (`/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`):** Split-screen commercial aviation authentication backed by `/api/auth/customer/*` (automatically assigns `TRAVELLER` without any role dropdown, sets `atc_customer_session` and `atc_customer_csrf`).
- **Personal Traveller Operations (`/dashboard`, `/trips`, `/bookings`, `/tracking`, `/hotels`, `/rides`, `/meetings`, `/assistant`, `/disruptions`, `/rescheduling`, `/approvals`, `/notifications`, `/expenses`, `/history`, `/preferences`, `/profile`, `/settings`):** Scoped strictly to `customerId = req.user.id`, plus live SSE updates, AI Travel Assistant with inline Approve/Reject actions, and `MANUAL | AI_ASSISTED | AUTOMATED` automation selector.
