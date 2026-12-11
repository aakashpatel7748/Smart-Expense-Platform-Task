import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import api from '../api/client';
import { EXPENSE_CATEGORIES, formatMoney } from '../utils/formatters';

export default function ExpenseModal({
  isOpen,
  onClose,
  onSaved,
  group = null,
  initialExpense = null
}) {
  const isEdit = Boolean(initialExpense);
  const isGroupExpense = Boolean(group || initialExpense?.group);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('food');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [splitType, setSplitType] = useState('equal');
  const [participantState, setParticipantState] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const members = useMemo(() => group?.members || [], [group]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');

    if (initialExpense) {
      setTitle(initialExpense.title || '');
      setAmount(String(initialExpense.amount || ''));
      setCategory(initialExpense.category || 'other');
      setDate(
        initialExpense.date
          ? new Date(initialExpense.date).toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setNotes(initialExpense.notes || '');
      setPaidByMemberId(initialExpense.paidBy?.memberId || members[0]?._id || '');
      setSplitType(initialExpense.splitType || 'equal');

      const map = {};
      const splitLookup = new Map(
        (initialExpense.splits || []).map((s) => [String(s.memberId), s])
      );
      for (const m of members) {
        const sp = splitLookup.get(String(m._id));
        map[String(m._id)] = {
          selected: Boolean(sp),
          exactAmount: sp ? String(sp.amount) : '',
          percentage: sp && sp.percentage !== null ? String(sp.percentage) : ''
        };
      }
      setParticipantState(map);
    } else {
      setTitle('');
      setAmount('');
      setCategory('food');
      setDate(new Date().toISOString().slice(0, 10));
      setNotes('');
      setPaidByMemberId(members[0]?._id ? String(members[0]._id) : '');
      setSplitType('equal');

      const map = {};
      const evenPct = members.length ? (100 / members.length).toFixed(2) : '100';
      for (const m of members) {
        map[String(m._id)] = {
          selected: true,
          exactAmount: '',
          percentage: evenPct
        };
      }
      setParticipantState(map);
    }
  }, [initialExpense, isOpen, members]);

  const totalAmount = Number(amount) || 0;
  const currency = group?.currency || initialExpense?.currency || 'INR';

  const selectedParticipants = useMemo(
    () => members.filter((m) => participantState[String(m._id)]?.selected),
    [members, participantState]
  );

  const exactSum = useMemo(() => {
    return selectedParticipants.reduce(
      (sum, m) => sum + (Number(participantState[String(m._id)]?.exactAmount) || 0),
      0
    );
  }, [selectedParticipants, participantState]);

  const pctSum = useMemo(() => {
    return selectedParticipants.reduce(
      (sum, m) => sum + (Number(participantState[String(m._id)]?.percentage) || 0),
      0
    );
  }, [selectedParticipants, participantState]);

  if (!isOpen) return null;

  const toggleParticipant = (memberId) => {
    setParticipantState((prev) => ({
      ...prev,
      [memberId]: {
        ...prev[memberId],
        selected: !prev[memberId]?.selected
      }
    }));
  };

  const updateSplitField = (memberId, field, value) => {
    setParticipantState((prev) => ({
      ...prev,
      [memberId]: {
        ...prev[memberId],
        selected: true,
        [field]: value
      }
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim() || totalAmount <= 0) {
      setError('Enter a valid expense title and amount greater than 0');
      return;
    }

    if (isGroupExpense && members.length > 0) {
      if (selectedParticipants.length === 0) {
        setError('Select at least one participant');
        return;
      }
      if (splitType === 'exact' && Math.abs(exactSum - totalAmount) > 0.01) {
        setError(
          `Exact split sum (${formatMoney(exactSum, currency)}) must match total (${formatMoney(totalAmount, currency)})`
        );
        return;
      }
      if (splitType === 'percentage' && Math.abs(pctSum - 100) > 0.05) {
        setError(`Percentages must add up to 100% (currently ${pctSum.toFixed(2)}%)`);
        return;
      }
    }

    const payload = {
      title: title.trim(),
      amount: totalAmount,
      category,
      date,
      notes: notes.trim()
    };

    if (isGroupExpense && group) {
      payload.groupId = group._id;
      payload.paidByMemberId = paidByMemberId;
      payload.splitType = splitType;
      payload.participants = selectedParticipants.map((m) => {
        const st = participantState[String(m._id)] || {};
        return {
          memberId: String(m._id),
          amount: splitType === 'exact' ? Number(st.exactAmount || 0) : undefined,
          percentage: splitType === 'percentage' ? Number(st.percentage || 0) : undefined
        };
      });
    }

    try {
      setSaving(true);
      const res = isEdit
        ? await api.put(`/expenses/${initialExpense._id}`, payload)
        : await api.post('/expenses', payload);
      onSaved(res.data.expense);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save expense');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-xl max-h-[92vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isEdit ? 'Edit Expense' : isGroupExpense ? `Add Expense — ${group?.name}` : 'Add Personal Expense'}
            </h3>
            <p className="text-xs text-slate-500">
              {isGroupExpense ? 'Balances will update automatically' : 'Tracked under your individual summary'}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dinner, Cab, Rent"
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {isGroupExpense && members.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Paid By</label>
                  <select
                    value={paidByMemberId}
                    onChange={(e) => setPaidByMemberId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {members.map((m) => (
                      <option key={m._id} value={String(m._id)}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Split Method</label>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                    {['equal', 'exact', 'percentage'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setSplitType(type)}
                        className={`py-1.5 text-xs font-semibold rounded-md capitalize transition-colors ${
                          splitType === type
                            ? 'bg-white text-emerald-700 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {type === 'percentage' ? '% Split' : type}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Participants ({selectedParticipants.length} selected)
                  </span>
                  {splitType === 'equal' && selectedParticipants.length > 0 && totalAmount > 0 && (
                    <span className="text-xs text-emerald-700 font-semibold">
                      ~{formatMoney(totalAmount / selectedParticipants.length, currency)} / person
                    </span>
                  )}
                  {splitType === 'exact' && (
                    <span
                      className={`text-xs font-semibold ${
                        Math.abs(exactSum - totalAmount) <= 0.01 ? 'text-emerald-700' : 'text-amber-600'
                      }`}
                    >
                      {formatMoney(exactSum, currency)} / {formatMoney(totalAmount, currency)}
                    </span>
                  )}
                  {splitType === 'percentage' && (
                    <span
                      className={`text-xs font-semibold ${
                        Math.abs(pctSum - 100) <= 0.05 ? 'text-emerald-700' : 'text-amber-600'
                      }`}
                    >
                      {pctSum.toFixed(1)}% / 100%
                    </span>
                  )}
                </div>

                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {members.map((m) => {
                    const id = String(m._id);
                    const state = participantState[id] || { selected: false };
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={Boolean(state.selected)}
                            onChange={() => toggleParticipant(id)}
                            className="rounded text-emerald-600 focus:ring-emerald-500"
                          />
                          <span className="text-sm font-medium text-slate-800 truncate">{m.name}</span>
                        </label>

                        {splitType === 'exact' && state.selected && (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={state.exactAmount}
                            onChange={(e) => updateSplitField(id, 'exactAmount', e.target.value)}
                            className="w-24 px-2 py-1 text-xs border border-slate-300 rounded text-right focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        )}

                        {splitType === 'percentage' && state.selected && (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              placeholder="0"
                              value={state.percentage}
                              onChange={(e) => updateSplitField(id, 'percentage', e.target.value)}
                              className="w-20 px-2 py-1 text-xs border border-slate-300 rounded text-right focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                            <span className="text-xs text-slate-500">%</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment or receipt note"
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
