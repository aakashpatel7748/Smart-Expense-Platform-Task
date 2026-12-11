import { useEffect, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import api from '../api/client';

export default function SettleUpModal({
  isOpen,
  onClose,
  onSaved,
  group,
  prefill = null
}) {
  const members = group?.members || [];
  const [fromMemberId, setFromMemberId] = useState('');
  const [toMemberId, setToMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('upi');
  const [status, setStatus] = useState('completed');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (prefill) {
      setFromMemberId(prefill.from?.memberId || '');
      setToMemberId(prefill.to?.memberId || '');
      setAmount(String(prefill.amount || ''));
    } else if (members.length >= 2) {
      setFromMemberId(String(members[0]._id));
      setToMemberId(String(members[1]._id));
      setAmount('');
    }
    setMethod('upi');
    setStatus('completed');
    setNote('');
  }, [isOpen, prefill, members]);

  if (!isOpen || !group) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!fromMemberId || !toMemberId || fromMemberId === toMemberId) {
      setError('Select two different members for settlement');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid amount greater than 0');
      return;
    }

    try {
      setSaving(true);
      const res = await api.post('/settlements', {
        groupId: group._id,
        fromMemberId,
        toMemberId,
        amount: amt,
        method,
        status,
        note: note.trim()
      });
      onSaved(res.data.settlement);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not record settlement');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-md">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Record Settlement</h3>
            <p className="text-xs text-slate-500">{group.name}</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Who Paid</label>
              <select
                value={fromMemberId}
                onChange={(e) => setFromMemberId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {members.map((m) => (
                  <option key={m._id} value={String(m._id)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 mt-5 shrink-0" />
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">To Receiver</label>
              <select
                value={toMemberId}
                onChange={(e) => setToMemberId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {members.map((m) => (
                  <option key={m._id} value={String(m._id)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Amount ({group.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="upi">UPI / GPay</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStatus('completed')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                  status === 'completed'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Paid / Completed
              </button>
              <button
                type="button"
                onClick={() => setStatus('pending')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold border ${
                  status === 'pending'
                    ? 'bg-amber-50 border-amber-500 text-amber-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Mark as Pending
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional reference or transaction ID"
              className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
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
              {saving ? 'Recording...' : 'Save Settlement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
