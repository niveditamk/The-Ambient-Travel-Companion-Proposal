import { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  Plane,
  Ticket,
  CheckCircle2,
  AlertTriangle,
  Activity,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { adminApi } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

interface CustomerRow {
  id: string;
  email: string;
  name: string;
  role: string;
  travellerId: string | null;
  phone: string | null;
  tripsCount: number;
  bookingsCount: number;
  createdAt: number | null;
}

interface BookingRow {
  id: string;
  customerId: string;
  tripId: string;
  bookingReference: string;
  bookingType: string;
  provider: string;
  title: string;
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: number | null;
}

interface StaffUserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  emailVerified: number;
  createdAt: number | null;
}

export function AdminCustomerManagementPage({
  defaultTab = 'customers',
}: Readonly<{ defaultTab?: 'customers' | 'bookings' | 'roles' }>) {
  const { user } = useAuth();
  const [tab, setTab] = useState<'customers' | 'bookings' | 'roles'>(defaultTab);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [users, setUsers] = useState<StaffUserRow[]>([]);
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof adminApi.getOverview>> | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CUSTOMER' | 'OPERATOR' | 'APPROVER' | 'VIEWER' | 'ADMIN'>('OPERATOR');
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [custs, bks, usrList, ov] = await Promise.all([
        adminApi.getCustomers(),
        adminApi.getBookings(),
        adminApi.getUsers(),
        adminApi.getOverview(),
      ]);
      setCustomers(custs);
      setBookings(bks);
      setUsers(usrList);
      setOverview(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer & booking governance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const created = await adminApi.createUser({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        role,
      });
      setNotice(`Account provisioned cleanly: ${created.email} (${created.role})`);
      setShowModal(false);
      setFirstName('');
      setLastName('');
      setEmail('');
      setPassword('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleRoleUpdate = async (
    targetId: string,
    newRole: 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'VIEWER' | 'TRAVELLER' | 'CUSTOMER'
  ) => {
    try {
      await adminApi.updateUserRole(targetId, newRole);
      setNotice(`Updated role assignment to ${newRole}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const q = search.trim().toLowerCase();
  const filteredCustomers = customers.filter(
    (c) => !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)
  );
  const filteredBookings = bookings.filter(
    (b) =>
      !q ||
      b.bookingReference.toLowerCase().includes(q) ||
      b.title.toLowerCase().includes(q) ||
      b.provider.toLowerCase().includes(q)
  );
  const filteredUsers = users.filter(
    (u) => !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-[#E6D5F5] rounded-2xl p-5 shadow-xs">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#762197] font-semibold">
            Enterprise Travel Operations
          </span>
          <h1 className="text-2xl font-bold text-[#302B36] tracking-tight">Customers, Bookings &amp; Role Governance</h1>
          <p className="text-xs text-[#6B6275] mt-1">
            Real-time customer enrollments, synchronized sandbox bookings, and role-based access governance
          </p>
        </div>
        {user?.role === 'ADMIN' && (
          <Button
            variant="primary"
            leftIcon={<UserPlus className="h-4 w-4" />}
            onClick={() => setShowModal((v) => !v)}
          >
            Provision Staff Account
          </Button>
        )}
      </div>

      {/* Live DB Operational Counters */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            { label: 'Customers', val: overview.counts.customers },
            { label: 'Active Travellers', val: overview.counts.activeCustomers },
            { label: 'Total Trips', val: overview.counts.totalTrips },
            { label: 'Confirmed Bookings', val: overview.counts.confirmedBookings },
            { label: 'Delayed / Cancelled', val: `${overview.counts.delayedFlights} / ${overview.counts.cancelledFlights}` },
            { label: 'ML Service', val: overview.mlStatus?.online ? 'ONLINE' : 'STANDBY' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl bg-white border border-[#E6D5F5] p-3.5 shadow-xs">
              <div className="text-[11px] font-semibold text-[#6B6275]">{stat.label}</div>
              <div className="text-lg font-bold text-[#762197] font-mono mt-0.5">{stat.val}</div>
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-[#762197]/30 bg-[#F4E8FC] p-3 text-xs text-[#762197] font-semibold">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#762197]/35 bg-[#FFE5D5] p-3 text-xs text-[#302B36] font-semibold">
          <AlertTriangle className="h-4 w-4 text-[#762197] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showModal && user?.role === 'ADMIN' && (
        <Card title="Administrator User Provisioning">
          <form onSubmit={(e) => void handleProvision(e)} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              placeholder="First Name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="rounded-lg border border-[#E6D5F5] px-3 py-2 text-sm text-[#302B36]"
            />
            <input
              type="text"
              placeholder="Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="rounded-lg border border-[#E6D5F5] px-3 py-2 text-sm text-[#302B36]"
            />
            <input
              type="email"
              required
              placeholder="staff@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-[#E6D5F5] px-3 py-2 text-sm text-[#302B36]"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Temp Password (min 8)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-[#E6D5F5] px-3 py-2 text-sm text-[#302B36]"
            />
            <div className="flex gap-2">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as typeof role)}
                className="flex-1 rounded-lg border border-[#E6D5F5] px-2.5 py-2 text-sm text-[#302B36]"
              >
                <option value="OPERATOR">OPERATOR</option>
                <option value="APPROVER">APPROVER</option>
                <option value="VIEWER">VIEWER</option>
                <option value="ADMIN">ADMIN</option>
                <option value="CUSTOMER">CUSTOMER</option>
              </select>
              <Button type="submit" variant="primary" loading={creating}>
                Create
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Filter & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E6D5F5] rounded-xl p-3">
        <div className="flex gap-1.5">
          {[
            { id: 'customers' as const, label: `Customers (${customers.length})` },
            { id: 'bookings' as const, label: `Bookings (${bookings.length})` },
            { id: 'roles' as const, label: `Role Governance (${users.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === t.id ? 'bg-[#762197] text-white' : 'bg-[#FAF8FB] text-[#302B36] hover:bg-[#F4E8FC]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, PNR reference…"
          className="rounded-lg border border-[#E6D5F5] bg-[#FAF8FB] px-3 py-1.5 text-xs text-[#302B36] w-full sm:w-64"
        />
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-[#6B6275]">Synchronizing enterprise directory…</div>
      ) : tab === 'customers' ? (
        <Card title="Registered Customer Directory" subtitle="Live accounts enrolled through Customer Portal (Port 5173)">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6D5F5] text-xs uppercase text-[#6B6275]">
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">Trips</th>
                  <th className="py-2.5 px-3">Bookings</th>
                  <th className="py-2.5 px-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6D5F5]/60">
                {filteredCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF8FB]">
                    <td className="py-3 px-3 font-semibold text-[#302B36] flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#762197]" />
                      {c.name}
                    </td>
                    <td className="py-3 px-3 text-[#6B6275] font-mono text-xs">{c.email}</td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F4E8FC] text-[#762197] px-2.5 py-0.5 text-xs font-bold">
                        <Shield className="h-3 w-3" /> {c.role}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">
                      <span className="inline-flex items-center gap-1"><Plane className="h-3.5 w-3.5 text-[#762197]" /> {c.tripsCount}</span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">
                      <span className="inline-flex items-center gap-1"><Ticket className="h-3.5 w-3.5 text-[#762197]" /> {c.bookingsCount}</span>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#6B6275]">
                      {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : tab === 'bookings' ? (
        <Card title="Customer & Sandbox Bookings Ledger" subtitle="Synchronized real-time confirmations and cancellations">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6D5F5] text-xs uppercase text-[#6B6275]">
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Itinerary</th>
                  <th className="py-2.5 px-3">Provider</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6D5F5]/60">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAF8FB]">
                    <td className="py-3 px-3 font-mono font-bold text-xs text-[#762197]">{b.bookingReference}</td>
                    <td className="py-3 px-3 font-semibold text-xs text-[#302B36]">{b.title}</td>
                    <td className="py-3 px-3 text-xs text-[#6B6275]">{b.provider}</td>
                    <td className="py-3 px-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${b.status === 'CANCELLED' ? 'bg-[#FFE5D5] text-[#302B36]' : 'bg-[#F4E8FC] text-[#762197]'}`}>
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-[#302B36]">${b.totalAmount} {b.currency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card title="User Role Management" subtitle="Assign authorized staff permissions (ADMIN, APPROVER, OPERATOR, VIEWER)">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E6D5F5] text-xs uppercase text-[#6B6275]">
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Current Role</th>
                  <th className="py-2.5 px-3">Assign Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6D5F5]/60">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF8FB]">
                    <td className="py-3 px-3 font-semibold text-xs text-[#302B36] flex items-center gap-2">
                      <Activity className="h-3.5 w-3.5 text-[#762197]" /> {u.name}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-[#6B6275]">{u.email}</td>
                    <td className="py-3 px-3 font-mono text-xs font-bold text-[#762197]">{u.role}</td>
                    <td className="py-3 px-3">
                      <select
                        disabled={user?.role !== 'ADMIN'}
                        value={u.role}
                        onChange={(e) => void handleRoleUpdate(u.id, e.target.value as 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'VIEWER' | 'TRAVELLER' | 'CUSTOMER')}
                        className="rounded-lg border border-[#E6D5F5] bg-white px-2.5 py-1 text-xs text-[#302B36]"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="APPROVER">APPROVER</option>
                        <option value="OPERATOR">OPERATOR</option>
                        <option value="VIEWER">VIEWER</option>
                        <option value="TRAVELLER">TRAVELLER</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
