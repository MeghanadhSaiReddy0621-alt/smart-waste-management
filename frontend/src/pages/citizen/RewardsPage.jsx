import React, { useEffect, useState } from "react";
import { Award, Medal, Sparkles, Trophy } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";

export default function RewardsPage() {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [campaignCode, setCampaignCode] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const loadAll = async () => {
    const [s, h, l] = await Promise.all([
      api.get("/rewards"),
      api.get("/rewards/history"),
      api.get("/rewards/leaderboard"),
    ]);
    setSummary(s.data);
    setHistory(h.data.history || []);
    setLeaderboard(l.data.leaderboard || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const claimCampaign = async (e) => {
    e.preventDefault();
    setMsg("");
    setErr("");
    try {
      const { data } = await api.post("/rewards/claim-campaign", { campaign_code: campaignCode });
      setMsg(`Awarded +${data.points} points! New balance: ${data.total_points} pts.`);
      setCampaignCode("");
      loadAll();
    } catch (error) {
      setErr(error.response?.data?.detail || "Could not claim campaign code.");
    }
  };

  const totalPoints = summary?.total_points ?? 0;
  const nextBadge = summary?.next_badge;

  return (
    <DashboardLayout title="Recycling Rewards & Leaderboard">
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="card bg-gradient-to-br from-green-800 to-emerald-600 text-white p-6 border-0 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">Total Points</span>
              <Award className="h-6 w-6 text-amber-300" />
            </div>
            <p className="text-4xl font-extrabold">{totalPoints} <span className="text-lg font-medium">pts</span></p>
            {nextBadge ? (
              <div className="space-y-1.5">
                <p className="text-xs text-emerald-100">
                  {nextBadge.min_points - totalPoints} pts to unlock <strong>{nextBadge.name}</strong>
                </p>
                <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-300"
                    style={{ width: `${Math.min(100, Math.round((totalPoints / nextBadge.min_points) * 100))}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-xs text-emerald-100">Maximum badge tier unlocked!</p>
            )}
          </div>

          {/* Badges */}
          <div className="card p-5 lg:col-span-2 space-y-3">
            <h2 className="text-base font-bold text-green-900">Achievement Badges</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(summary?.all_badges || []).map((b) => {
                const earned = (summary?.badges || []).includes(b.name);
                return (
                  <div key={b.name} className={`rounded-xl border p-3.5 flex items-start gap-3 ${earned ? "border-emerald-300 bg-emerald-50/60" : "border-slate-200 opacity-60"}`}>
                    <Medal className={`h-6 w-6 shrink-0 ${earned ? "text-amber-500" : "text-slate-400"}`} />
                    <div>
                      <p className="text-sm font-bold text-slate-800">{b.name} {earned && "✓"}</p>
                      <p className="text-xs text-slate-500">{b.description} ({b.min_points} pts)</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Campaign Claim */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-green-700" />
            <h3 className="text-base font-bold text-green-900">Claim Approved Recycling Campaign</h3>
          </div>
          <p className="text-xs text-slate-500">
            Active city codes: <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">CLEAN-CITY-2026</code>, <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">EWASTE-DRIVE</code>
          </p>
          {msg && <p className="text-xs font-semibold text-green-700">{msg}</p>}
          {err && <p className="text-xs font-semibold text-rose-600">{err}</p>}
          <form onSubmit={claimCampaign} className="flex flex-col sm:flex-row gap-2.5 max-w-lg">
            <input required value={campaignCode} onChange={(e) => setCampaignCode(e.target.value)} placeholder="Enter campaign code" className="input-field" />
            <button type="submit" className="btn-primary shrink-0">Claim Points</button>
          </form>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Reward History */}
          <div className="card p-5 space-y-3">
            <h3 className="text-base font-bold text-green-900">Reward History</h3>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500">Complete segregated pickups to earn points.</p>
            ) : (
              <div className="space-y-2.5">
                {history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{h.description}</p>
                      <p className="text-xs text-slate-400">{new Date(h.created_at).toLocaleString()}</p>
                    </div>
                    <span className="ml-3 shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      +{h.points}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* City Leaderboard */}
          <div className="card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-500" />
              <h3 className="text-base font-bold text-green-900">Recycling Leaderboard</h3>
            </div>
            <div className="space-y-2">
              {leaderboard.map((row) => (
                <div
                  key={row.id}
                  className={`flex items-center justify-between rounded-xl border p-3 ${
                    row.is_current_user ? "border-green-400 bg-emerald-50/60" : "border-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      row.rank <= 3 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
                    }`}>
                      #{row.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">
                        {row.full_name} {row.is_current_user && "(You)"}
                      </p>
                      <p className="text-xs text-slate-500">{row.area}</p>
                    </div>
                  </div>
                  <span className="font-bold text-sm text-green-800 shrink-0">{row.reward_points} pts</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
