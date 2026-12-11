import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Pencil, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EXPENSE_CATEGORIES, formatDate, formatMoney, getCategoryMeta } from '../utils/formatters';
import ExpenseModal from '../components/ExpenseModal';

export default function ExpensesPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState('all');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sortBy, setSortBy] = useState('date_desc');
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);

  const loadExpenses = useCallback(async () => {
    try {
      setLoading(true);
      const [expRes, grpRes] = await Promise.all([
        api.get('/expenses', {
          params: {
            scope: scope === 'personal' ? 'personal' : undefined,
            groupId: scope !== 'all' && scope !== 'personal' ? scope : undefined,
            search: search.trim() || undefined,
            category,
            sortBy,
            page,
            limit: 10
          }
        }),
        api.get('/groups')
      ]);

      setItems(expRes.data.items || []);
      setPagination(expRes.data.pagination || { page: 1, totalPages: 1, total: 0 });
      setGroups(grpRes.data.groups || []);
    } finally {
      setLoading(false);
    }
  }, [scope, search, category, sortBy, page]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await api.delete(`/expenses/${id}`);
      await loadExpenses();
    } catch (err) {
      alert(err.response?.data?.message || 'Could not delete expense');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expenses Ledger</h1>
          <p className="text-sm text-slate-500">
            Search, filter and manage both group and personal individual expenses
          </p>
        </div>
        <button
          onClick={() => {
            setEditingExpense(null);
            setShowModal(true);
          }}
          className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Add Personal Expense
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search description or payer..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <select
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">All Expenses (Groups + Personal)</option>
          <option value="personal">Personal Only</option>
          {groups.map((g) => (
            <option key={g._id} value={g._id}>
              Group: {g.name}
            </option>
          ))}
        </select>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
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
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="date_desc">Newest First</option>
          <option value="date_asc">Oldest First</option>
          <option value="amount_desc">Highest Amount</option>
          <option value="amount_asc">Lowest Amount</option>
        </select>
      </div>

      {/* Expense List */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading expenses...</div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No matching expenses found.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((exp) => {
              const catMeta = getCategoryMeta(exp.category);
              const myEmail = user?.email?.toLowerCase();
              const myShare = exp.splits?.find((s) => s.memberEmail === myEmail)?.amount || 0;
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
                      {exp.group ? (
                        <Link
                          to={`/groups/${exp.group._id}`}
                          className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-semibold hover:underline"
                        >
                          {exp.group.name}
                        </Link>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold">
                          Personal
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Paid by {exp.paidBy?.memberName} &bull; {formatDate(exp.date)}
                      {myShare > 0 && ` • Your share: ${formatMoney(myShare, exp.currency)}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-base font-bold text-slate-900">
                      {formatMoney(exp.amount, exp.currency)}
                    </span>
                    {!exp.group ? (
                      <>
                        <button
                          onClick={() => {
                            setEditingExpense(exp);
                            setShowModal(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 rounded-lg"
                          title="Edit Personal Expense"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(exp._id)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <Link
                        to={`/groups/${exp.group._id}`}
                        className="px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50"
                      >
                        Manage
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} expenses)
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

      <ExpenseModal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingExpense(null);
        }}
        onSaved={loadExpenses}
        initialExpense={editingExpense}
      />
    </div>
  );
}
