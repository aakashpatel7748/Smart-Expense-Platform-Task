import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Users, ArrowRight } from 'lucide-react';
import api from '../api/client';
import { formatMoney } from '../utils/formatters';
import GroupModal from '../components/GroupModal';

export default function GroupsPage() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);

  const loadGroups = async () => {
    try {
      setLoading(true);
      const res = await api.get('/groups');
      setGroups(res.data.groups || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load groups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Your Groups</h1>
          <p className="text-sm text-slate-500">Manage shared expenses, members and settlements</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" /> Create Group
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">No groups created yet</h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Create a group for your trip, flatmates, or team expenses.
          </p>
          <button
            onClick={() => setShowModal(true)}
            className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
          >
            Create First Group
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((g) => (
            <Link
              key={g._id}
              to={`/groups/${g._id}`}
              className="bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-5 flex flex-col justify-between transition-all hover:shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 capitalize">
                    {g.category}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {g.members?.length || 0} members
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-3">{g.name}</h3>
                {g.description && (
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{g.description}</p>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-slate-400 uppercase font-semibold">Total Spend</p>
                  <p className="text-sm font-bold text-slate-900">
                    {formatMoney(g.totalSpend, g.currency)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-slate-400 uppercase font-semibold">Your Balance</p>
                  <p
                    className={`text-sm font-bold ${
                      g.myNetBalance > 0
                        ? 'text-emerald-600'
                        : g.myNetBalance < 0
                        ? 'text-rose-600'
                        : 'text-slate-600'
                    }`}
                  >
                    {g.myNetBalance > 0
                      ? `+${formatMoney(g.myNetBalance, g.currency)}`
                      : g.myNetBalance < 0
                      ? formatMoney(g.myNetBalance, g.currency)
                      : 'Settled'}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
            </Link>
          ))}
        </div>
      )}

      <GroupModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        onSaved={loadGroups}
      />
    </div>
  );
}
