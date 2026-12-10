import { useEffect, useState } from "react";
import { CheckCircle, Trophy } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";

export interface RankInfo {
  name: string;
  sort_order: number;
  direct_bonus_pct: number;
  passive_pct: number;
  lc_required: number;
}

export interface RankRequirementProgress {
  rank_name: string;
  min_count: number;
  current_count: number;
}

export interface RankProgressData {
  success: boolean;
  lc_balance: number;
  team_count: number;
  direct_team_count: number;
  current_rank: RankInfo | null;
  next_rank: (RankInfo & {
    lc_missing: number;
    requirements: RankRequirementProgress[];
  }) | null;
  current_package: { name: string; price_pkr: number } | null;
}

interface LadderRank {
  id: string;
  name: string;
  sort_order: number;
  lc_required: number;
  direct_bonus_pct: number;
  passive_pct: number;
}

export const RankProgress = ({ progress }: { progress: RankProgressData | null }) => {
  const [ladder, setLadder] = useState<LadderRank[]>([]);

  useEffect(() => {
    supabase
      .from("ranks")
      .select("id, name, sort_order, lc_required, direct_bonus_pct, passive_pct")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .then(({ data }) => {
        if (data) setLadder(data as LadderRank[]);
      });
  }, []);

  const currentRank = progress?.current_rank ?? null;
  const nextRank = progress?.next_rank ?? null;
  const lcBalance = progress?.lc_balance ?? 0;

  const progressToNext = nextRank
    ? Math.min(
        ((lcBalance - (currentRank?.lc_required ?? 0)) /
          Math.max(nextRank.lc_required - (currentRank?.lc_required ?? 0), 1)) *
          100,
        100,
      )
    : 100;

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-xl font-bold text-foreground">
          Rank Progress
        </h2>
        <Trophy className="w-5 h-5 text-gold" />
      </div>

      {/* Current Rank Highlight */}
      <div className="bg-gradient-hero rounded-xl p-4 mb-4 text-primary-foreground">
        <p className="text-sm opacity-80">Current Rank</p>
        <p className="font-display text-2xl font-bold">{currentRank?.name || "Member"}</p>
        <p className="text-sm opacity-90 mt-1">
          {lcBalance.toLocaleString()} LC
          {currentRank
            ? ` · Direct ${currentRank.direct_bonus_pct}% · Passive ${currentRank.passive_pct}%`
            : " · invite members or buy a starter kit to earn your first LC"}
        </p>
        {progress?.current_package && (
          <p className="text-xs opacity-80 mt-1">
            Current kit: {progress.current_package.name} ({progress.current_package.price_pkr.toLocaleString()} PKR)
          </p>
        )}
        {nextRank && (
          <div className="mt-3">
            <div className="flex justify-between text-xs mb-1">
              <span>Progress to {nextRank.name}</span>
              <span>{lcBalance.toLocaleString()}/{nextRank.lc_required.toLocaleString()} LC</span>
            </div>
            <Progress value={Math.max(progressToNext, 0)} className="h-2 bg-primary-foreground/20" />
            <p className="text-xs opacity-80 mt-1">
              {nextRank.lc_missing > 0
                ? `${nextRank.lc_missing.toLocaleString()} more LC needed`
                : "LC requirement met"}
              {nextRank.requirements.length > 0
                ? ` · Team: ${nextRank.requirements.map((r) => `${r.current_count}/${r.min_count} ${r.rank_name}`).join(", ")}`
                : ""}
            </p>
          </div>
        )}
      </div>

      {/* Rank Ladder */}
      <div className="space-y-2">
        {ladder.map((rank) => {
          const isActive = currentRank?.name === rank.name;
          const isPast = lcBalance >= rank.lc_required;
          return (
            <div
              key={rank.id}
              className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                isActive
                  ? "bg-primary/10 border border-primary/30"
                  : isPast
                  ? "bg-secondary/50"
                  : "opacity-60"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                  isPast
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {rank.sort_order}
              </div>
              <div className="flex-1">
                <p className="font-medium text-sm">{rank.name}</p>
                <p className="text-xs text-muted-foreground">
                  {rank.lc_required.toLocaleString()} LC · Direct {rank.direct_bonus_pct}% · Passive {rank.passive_pct}%
                </p>
              </div>
              {isPast && <CheckCircle className="w-4 h-4 text-primary" />}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground mt-4">
        Ranks are reviewed monthly. Keep your LC activity and team structure maintained to hold
        your rank. Bonuses depend on genuine product sales — no income is guaranteed.
      </p>
    </div>
  );
};
