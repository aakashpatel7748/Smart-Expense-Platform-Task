import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  ArrowUpRight,
  ArrowDownLeft,
  Users,
  Wallet,
  Plus,
  CheckCircle2,
  Database
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatMoney, getCategoryMeta } from '../utils/formatters';
import GroupModal from '../components/GroupModal';
import ExpenseModal from '../components/ExpenseModal';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showPersonalModal, setShowPersonalModal] = useState(false);

  const currency = user?.defaultCurrency || 'INR';

  const fetchOverview = async () => {
    try {
      setLoading(true);
      const res = await api.get('/analytics/overview');
      setData(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load dashboard overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-48 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
        <div className="h-72 bg-white rounded-xl border border-slate-200" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm">
        {error}
      </div>
    );
  }

  const stats = data?.stats || {};
  const categoryData = (data?.categoryBreakdown || []).map((c) => ({
    name: getCategoryMeta(c.category).label,
    value: c.amount,
    color: getCategoryMeta(c.category).color
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Financial Overview</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-sm text-slate-500">
              Welcome back, {user?.name}. Here is your cross-group balance summary.
            </p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
              <Database className="w-3 h-3" />
              Cache: {data?.cacheStatus || 'active'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowPersonalModal(true)}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Personal Expense
          </button>
          <button
            onClick={() => setShowGroupModal(true)}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Group
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Net Position</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <p
            className={`text-2xl font-bold mt-2 ${
              stats.netBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {stats.netBalance > 0 ? `+${formatMoney(stats.netBalance, currency)}` : formatMoney(stats.netBalance, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {stats.netBalance >= 0 ? 'Overall receivable balance' : 'Overall amount you owe'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>You Are Owed</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {formatMoney(stats.totalOwedToYou, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Incoming across active groups</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>You Owe</span>
            <ArrowUpRight className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {formatMoney(stats.totalYouOwe, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pending outgoing settlements</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Individual Share</span>
            <Users className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {formatMoney(stats.myIndividualTotal, currency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Group share + {formatMoney(stats.totalPersonalSpend, currency)} personal
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Spending by Category</h2>
          {categoryData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No expense data yet
            </div>
          ) : (
            <div className="h-60 flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-1/2 h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatMoney(val, currency)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full sm:w-1/2 space-y-2">
                {categoryData.map((cat) => (
                  <div key={cat.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-700 font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {cat.name}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatMoney(cat.value, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Monthly Expense Trend</h2>
          {(data?.monthlyTrend || []).length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              No monthly activity recorded yet
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend}>
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => formatMoney(val, currency)} />
                  <Bar dataKey="amount" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Pending Settlements + Group Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">Your Pending Settlements</h2>
            <span className="text-xs text-slate-500">
              {(data?.pendingItems || []).length} open
            </span>
          </div>

          {(data?.pendingItems || []).length === 0 ? (
            <div className="py-10 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              All your group balances are settled!
            </div>
          ) : (
            <div className="space-y-3">
              {data.pendingItems.map((item, idx) => {
                const userOwes = item.from.email === user?.email;
                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {userOwes ? `You owe ${item.to.name}` : `${item.from.name} owes you`}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{item.groupName}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-sm font-bold ${
                          userOwes ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatMoney(item.amount, item.currency)}
                      </span>
                      <Link
                        to={`/groups/${item.groupId}`}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-slate-700"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">Group Summaries</h2>
            <Link to="/groups" className="text-xs font-semibold text-emerald-700 hover:underline">
              View All
            </Link>
          </div>

          {(data?.groupSummaries || []).length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No groups yet. Create your first group to start splitting!
            </div>
          ) : (
            <div className="space-y-3">
              {data.groupSummaries.map((g) => (
                <Link
                  key={g._id}
                  to={`/groups/${g._id}`}
                  className="block p-3.5 rounded-lg border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{g.name}</p>
                      <p className="text-xs text-slate-500">
                        {g.memberCount} members &bull; Spend {formatMoney(g.totalSpend, g.currency)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-sm font-bold ${
                          g.myNetBalance > 0
                            ? 'text-emerald-600'
                            : g.myNetBalance < 0
                            ? 'text-rose-600'
                            : 'text-slate-500'
                        }`}
                      >
                        {g.myNetBalance > 0
                          ? `+${formatMoney(g.myNetBalance, g.currency)}`
                          : g.myNetBalance < 0
                          ? formatMoney(g.myNetBalance, g.currency)
                          : 'Settled'}
                      </span>
                      <p className="text-[11px] text-slate-400">Your net</p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-slate-900">Recent Expenses</h2>
          <Link to="/expenses" className="text-xs font-semibold text-emerald-700 hover:underline">
            All Expenses
          </Link>
        </div>

        {(data?.recentExpenses || []).length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No recent expenses found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.recentExpenses.map((exp) => (
              <div key={exp._id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{exp.title}</p>
                  <p className="text-xs text-slate-500">
                    Paid by {exp.paidBy?.memberName} &bull; {formatDate(exp.date)} &bull;{' '}
                    <span className="capitalize">{exp.splitType}</span>
                  </p>
                </div>
                <span className="text-sm font-bold text-slate-900 shrink-0">
                  {formatMoney(exp.amount, exp.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <GroupModal
        isOpen={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        onSaved={fetchOverview}
      />

      <ExpenseModal
        isOpen={showPersonalModal}
        onClose={() => setShowPersonalModal(false)}
        onSaved={fetchOverview}
      />
    </div>
  );
}
