import { useEffect, useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../config';

export default function WalletBadge() {
  const [balance, setBalance] = useState<number>(0);

  useEffect(() => {
    const fetch = async () => {
      const token = localStorage.getItem('papup_token');
      const res = await axios.get(`${API_BASE_URL}/api/wallet`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setBalance(res.data.data.credits || 0);
    };
    fetch();
  }, []);

  return (
    <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-white/70 border border-white/30">
      <span className="text-sm font-medium text-slate-600">PapWallet</span>
      <span className="px-2 py-0.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold">
        {balance} cr
      </span>
    </div>
  );
}