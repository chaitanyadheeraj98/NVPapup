import { useEffect, useState } from 'react';
import DashboardLayout from '../components/DashboardLayout';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config';

type Txn = {
  _id: string;
  type: 'earn'|'spend';
  amount: number;
  source: string;
  refId?: string;
  note?: string;
  balanceAfter: number;
  createdAt: string;
};

export default function WalletPage() {
  const navigate = useNavigate();
  const [balance, setBalance] = useState(0);
  const [txns, setTxns] = useState<Txn[]>([]);
  const handleLogout = () => navigate('/login');

  useEffect(() => {
    const load = async () => {
      const token = localStorage.getItem('papup_token');
      const res = await axios.get(`${API_BASE_URL}/api/wallet`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setBalance(res.data.data.credits || 0);
      setTxns(res.data.data.walletTransactions || []);
    };
    load();
  }, []);

  return (
    <DashboardLayout onLogout={handleLogout}>
      <div className="p-8 space-y-6">
        <div className="bg-white/90 rounded-3xl shadow-2xl border border-white/30 p-6">
          <h1 className="text-3xl font-bold">PapWallet</h1>
          <p className="text-slate-600">Your playful, non-monetary credits</p>
          <div className="mt-4 inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white">
            <span className="text-lg font-semibold">{balance} credits</span>
          </div>
        </div>

        <div className="bg-white/90 rounded-3xl shadow-2xl border border-white/30 p-6">
          <h2 className="text-xl font-bold mb-4">History</h2>
          <div className="grid gap-3">
            {txns.length === 0 ? (
              <div className="text-slate-500">No transactions yet.</div>
            ) : txns.map(tx => (
              <div key={tx._id} className="flex items-center justify-between p-3 rounded-xl bg-white/70 border border-white/30">
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded-md text-xs font-bold ${tx.type === 'earn' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                    {tx.type.toUpperCase()}
                  </span>
                  <div className="text-slate-700">
                    <div className="font-medium">{tx.source}{tx.refId ? ` • ${tx.refId}` : ''}</div>
                    {tx.note && <div className="text-xs text-slate-500">{tx.note}</div>}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-bold">{tx.type === 'earn' ? `+${tx.amount}` : `-${tx.amount}`} cr</div>
                  <div className="text-xs text-slate-500">{new Date(tx.createdAt).toLocaleString()}</div>
                  <div className="text-xs text-slate-400">bal {tx.balanceAfter}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}