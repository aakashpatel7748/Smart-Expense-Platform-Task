import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';
import {
  ArrowLeft,
  Plus,
  Handshake,
  Search,
  Pencil,
  Trash2,
  UserPlus,
  CheckCircle2,
  Shield,
  Clock
} from 'lucide-react';
import api from '../api/client';
import { EXPENSE_CATEGORIES, formatDate, formatMoney, getCategoryMeta } from '../utils/formatters';
import ExpenseModal from '../components/ExpenseModal';
import SettleUpModal from '../components/SettleUpModal';
import GroupModal from '../components/GroupModal';

export default function GroupDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('balances');

  // Expense filter state
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [splitFilter, setSplitFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Modals
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settlePrefill, setSettlePrefill] = useState(null);
  const [showGroupModal, setShowGroupModal] = useState(false);

  // Add member form
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberError, setMemberError] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  const loadGroupSummaryAndSettlements = useCallback(async () => {
    const [sumRes, stRes] = await Promise.all([
      api.get(`/groups/${id}/summary`),
      api.get('/settlements', { params: { groupId: id } })
    ]);
    setSummary(sumRes.data);
    setSettlements(stRes.data.settlements || []);
  }, [id]);

  const loadExpenses = useCallback(async () => {
    const res = await api.get('/expenses', {
      params: {
        groupId: id,
        search: search.trim() || undefined,
        category: categoryFilter,
        splitType: splitFilter,
        page,
        limit: 8
      }
    });
    setExpenses(res.data.items || []);
    setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
  }, [id, search, categoryFilter, splitFilter, page]);

  const refreshAll = useCallback(async () => {
    try {
      await Promise.all([loadGroupSummaryAndSettlements(), loadExpenses()]);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load group details');
    } finally {
      setLoading(false);
    }
  }, [loadGroupSummaryAndSettlements, loadExpenses]);

  useEffect(() => {
    setLoading(true);
    refreshAll();
  }, [refreshAll]);

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Delete this expense and recalculate group balances?')) return;
    try {
      await api.delete(`/expenses/${expenseId}`);
      await refreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not delete expense');
    }
  };

  const handleCompleteSettlement = async (settlementId) => {
    try {
      await api.put(`/settlements/${settlementId}`, { status: 'completed' });
      await refreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update settlement');
    }
  };

  const handleDeleteSettlement = async (settlementId) => {
    if (!window.confirm('Remove this settlement record?')) return;
    try {
      await api.delete(`/settlements/${settlementId}`);
      await refreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not delete settlement');
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setMemberError('');
    if (!memberName.trim() || !memberEmail.trim()) return;
    try {
      setAddingMember(true);
      await api.post(`/groups/${id}/members`, {
        name: memberName.trim(),
        email: memberEmail.trim()
      });
      setMemberName('');
      setMemberEmail('');
      await refreshAll();
    } catch (err) {
      setMemberError(err.response?.data?.message || 'Could not add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleToggleMemberRole = async (member) => {
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    try {
      await api.put(`/groups/${id}/members/${member._id}`, { role: nextRole });
      await refreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not update member role');
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!window.confirm('Remove this member from the group?')) return;
    try {
      await api.delete(`/groups/${id}/members/${memberId}`);
      await refreshAll();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not remove member');
    }
  };

  const handleDeleteGroup = async () => {
    if (!window.confirm('Delete this group and ALL its expenses and settlements?')) return;
    try {
      await api.delete(`/groups/${id}`);
      navigate('/groups');
    } catch (err) {
      alert(err.response?.data?.message || 'Could not delete group');
    }
  };

  if (loading && !summary) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 w-64 bg-slate-200 rounded" />
        <div className="h-32 bg-white rounded-xl border border-slate-200" />
        <div className="h-72 bg-white rounded-xl border border-slate-200" />
      </div>
    );
  }

  if (error || !summary?.group) {
    return (
      <div className="space-y-4">
        <Link to="/groups" className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="w-4 h-4" /> Back to Groups
        </Link>
        <div className="p-5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm">
          {error || 'Group not found'}
        </div>
      </div>
    );
  }

  const { group, isGroupAdmin } = summary;
  const currency = group.currency || 'INR';

  const chartData = (summary.categoryBreakdown || []).map((c) => ({
    name: getCategoryMeta(c.category).label.split(' ')[0],
    amount: c.amount
  }));

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <Link
            to="/groups"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Groups
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900">{group.name}</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 capitalize">
              {group.category}
            </span>
            {isGroupAdmin && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Admin
              </span>
            )}
          </div>
          {group.description && <p className="text-sm text-slate-500 mt-1">{group.description}</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setEditingExpense(null);
              setShowExpenseModal(true);
            }}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
          <button
            onClick={() => {
              setSettlePrefill(null);
              setShowSettleModal(true);
            }}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5"
          >
            <Handshake className="w-4 h-4" /> Settle Up
          </button>
          {isGroupAdmin && (
            <>
              <button
                onClick={() => setShowGroupModal(true)}
                className="p-2 text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                title="Edit Group"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                onClick={handleDeleteGroup}
                className="p-2 text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg"
                title="Delete Group"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Group KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Group Spend</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {formatMoney(summary.totalGroupSpend, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-500 uppercase">Total Settled</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">
            {formatMoney(summary.totalSettled, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-500 uppercase">Unsettled Balance</p>
          <p className="text-xl font-bold text-amber-600 mt-1">
            {formatMoney(summary.outstandingBalance, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-500 uppercase">Members</p>
          <p className="text-xl font-bold text-slate-900 mt-1">{group.members.length}</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-1 border-b border-slate-200 overflow-x-auto">
        {[
          { id: 'balances', label: 'Balances & Owes' },
          { id: 'expenses', label: `Expenses (${pagination.total || 0})` },
          { id: 'settlements', label: `Settlements (${settlements.length})` },
          { id: 'members', label: 'Members & Analytics' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: BALANCES */}
      {activeTab === 'balances' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-4">
              Pending Settlements (Simplified)
            </h2>
            {summary.suggestedSettlements.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                Everyone in this group is completely settled up!
              </div>
            ) : (
              <div className="space-y-3">
                {summary.suggestedSettlements.map((s, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {s.from.name} <span className="text-slate-400 font-normal">owes</span>{' '}
                        {s.to.name}
                      </p>
                      <p className="text-xs text-slate-500">Suggested direct transfer</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-amber-600">
                        {formatMoney(s.amount, currency)}
                      </span>
                      <button
                        onClick={() => {
                          setSettlePrefill(s);
                          setShowSettleModal(true);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                      >
                        Settle Up
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
            <h2 className="text-sm font-bold text-slate-900 mb-4">Member Balance Sheet</h2>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="pb-2.5 font-semibold">Member</th>
                  <th className="pb-2.5 font-semibold text-right">Paid</th>
                  <th className="pb-2.5 font-semibold text-right">Share</th>
                  <th className="pb-2.5 font-semibold text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.memberSummaries.map((m) => (
                  <tr key={m.memberId}>
                    <td className="py-3 font-semibold text-slate-900">{m.name}</td>
                    <td className="py-3 text-right text-slate-600">
                      {formatMoney(m.totalPaid, currency)}
                    </td>
                    <td className="py-3 text-right text-slate-600">
                      {formatMoney(m.totalShare, currency)}
                    </td>
                    <td
                      className={`py-3 text-right font-bold ${
                        m.netBalance > 0
                          ? 'text-emerald-600'
                          : m.netBalance < 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {m.netBalance > 0
                        ? `+${formatMoney(m.netBalance, currency)}`
                        : formatMoney(m.netBalance, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: EXPENSES */}
      {activeTab === 'expenses' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, notes, or payer..."
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={splitFilter}
              onChange={(e) => {
                setSplitFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="all">All Splits</option>
              <option value="equal">Equal</option>
              <option value="exact">Exact</option>
              <option value="percentage">Percentage</option>
            </select>
          </div>

          {expenses.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No matching expenses found in this group.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {expenses.map((exp) => {
                const catMeta = getCategoryMeta(exp.category);
                return (
                  <div
                    key={exp._id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900">{exp.title}</span>
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                          style={{ backgroundColor: catMeta.color }}
                        >
                          {catMeta.label.split(' ')[0]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium capitalize">
                          {exp.splitType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Paid by <strong className="text-slate-700">{exp.paidBy.memberName}</strong>{' '}
                        &bull; {formatDate(exp.date)} &bull; {exp.splits?.length || 0} participants
                      </p>
                      <div className="flex flex-wrap gap-2 mt-1.5">
                        {(exp.splits || []).map((sp) => (
                          <span
                            key={sp.memberId}
                            className="text-[11px] px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-600"
                          >
                            {sp.memberName}: {formatMoney(sp.amount, currency)}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-base font-bold text-slate-900">
                        {formatMoney(exp.amount, currency)}
                      </span>
                      <button
                        onClick={() => {
                          setEditingExpense(exp);
                          setShowExpenseModal(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg"
                        title="Edit Expense"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteExpense(exp._id)}
                        className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        title="Delete Expense"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SETTLEMENTS */}
      {activeTab === 'settlements' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Settlement &amp; Payment History</h2>
            <button
              onClick={() => {
                setSettlePrefill(null);
                setShowSettleModal(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
            >
              + New Settlement
            </button>
          </div>

          {settlements.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No settlements recorded for this group yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {settlements.map((st) => (
                <div
                  key={st._id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-900">
                        {st.fromMember.memberName} &rarr; {st.toMember.memberName}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          st.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {st.status === 'completed' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {st.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Method: <span className="uppercase">{st.method.replace('_', ' ')}</span> &bull;{' '}
                      {formatDate(st.settledAt)}
                      {st.note ? ` • ${st.note}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-bold text-slate-900">
                      {formatMoney(st.amount, currency)}
                    </span>
                    {st.status === 'pending' && (
                      <button
                        onClick={() => handleCompleteSettlement(st._id)}
                        className="px-2.5 py-1 text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg"
                      >
                        Mark Paid
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteSettlement(st._id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      title="Delete Settlement"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MEMBERS & ANALYTICS */}
      {activeTab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Group Members</h2>

            {isGroupAdmin && (
              <form onSubmit={handleAddMember} className="space-y-2 p-3.5 bg-slate-50 rounded-lg border border-slate-200">
                <p className="text-xs font-semibold text-slate-700">Add New Member</p>
                {memberError && <p className="text-xs text-rose-600">{memberError}</p>}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Member Name"
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                    required
                  />
                  <input
                    type="email"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                    placeholder="Email Address"
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
                    required
                  />
                  <button
                    type="submit"
                    disabled={addingMember}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100">
              {group.members.map((m) => (
                <div key={m._id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{m.name}</p>
                    <p className="text-xs text-slate-500 truncate">{m.email}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                        m.role === 'admin'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {m.role}
                    </span>
                    {isGroupAdmin && (
                      <>
                        <button
                          onClick={() => handleToggleMemberRole(m)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 rounded-lg"
                          title="Toggle Admin/Member Role"
                        >
                          <Shield className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleRemoveMember(m._id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                          title="Remove Member"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-4">Group Category Breakdown</h2>
            {chartData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                Add expenses to see analytics
              </div>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => formatMoney(val, currency)} />
                    <Bar dataKey="amount" fill="#0f172a" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      <ExpenseModal
        isOpen={showExpenseModal}
        onClose={() => {
          setShowExpenseModal(false);
          setEditingExpense(null);
        }}
        onSaved={refreshAll}
        group={group}
        initialExpense={editingExpense}
      />

      <SettleUpModal
        isOpen={showSettleModal}
        onClose={() => {
          setShowSettleModal(false);
          setSettlePrefill(null);
        }}
        onSaved={refreshAll}
        group={group}
        prefill={settlePrefill}
      />

      <GroupModal
        isOpen={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        onSaved={refreshAll}
        initialGroup={group}
      />
    </div>
  );
}
