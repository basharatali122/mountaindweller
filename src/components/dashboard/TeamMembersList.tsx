import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Users, UserPlus } from "lucide-react";

interface TeamMember {
  member_id: string;
  full_name: string;
  rank_name: string;
  package_name: string;
  depth: number;
  joined_at: string;
  team_count: number;
}

interface TeamMembersListProps {
  userId: string;
}

export const TeamMembersList = ({ userId }: TeamMembersListProps) => {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchTeam = useCallback(async () => {
    if (!userId) return;
    try {
      // Server-side team query: direct team (level 1) plus downline by
      // level. Returns name/rank/kit/join date only — never downline
      // email or phone numbers.
      const { data, error } = await supabase.rpc("get_my_team", { p_max_depth: 5 });
      if (error) throw error;
      setMembers((data || []) as TeamMember[]);
    } catch (err) {
      console.error("Error fetching team:", err);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchTeam();
  }, [fetchTeam]);

  const directTeam = members.filter((m) => m.depth === 1);
  const levels = [...new Set(members.map((m) => m.depth))].sort((a, b) => a - b);

  if (isLoading) {
    return (
      <div className="bg-card rounded-2xl border border-border p-6">
        <div className="flex items-center gap-3 mb-4">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-bold text-foreground">My Team</h2>
        </div>
        <div className="flex justify-center py-8">
          <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Users className="w-5 h-5 text-primary" />
          <h2 className="font-display text-xl font-bold text-foreground">My Team</h2>
        </div>
        <span className="text-sm text-muted-foreground">
          {directTeam.length} direct · {members.length} total
        </span>
      </div>

      {members.length === 0 ? (
        <div className="text-center py-8">
          <UserPlus className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground text-sm">
            No team members yet. Share your referral link to invite your first member.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {levels.map((level) => {
            const levelMembers = members.filter((m) => m.depth === level);
            return (
              <div key={level}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display font-semibold text-foreground">
                    {level === 1 ? "My Direct Team (Level 1)" : `Level ${level}`}
                  </h3>
                  <span className="text-xs text-muted-foreground">{levelMembers.length} members</span>
                </div>
                <ul className="space-y-2">
                  {levelMembers.map((member) => (
                    <li
                      key={member.member_id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground truncate">{member.full_name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {member.package_name} · joined{" "}
                          {new Date(member.joined_at).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                          {member.team_count > 0 ? ` · team of ${member.team_count}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold bg-primary/10 text-primary px-2.5 py-1 rounded-full">
                        {member.rank_name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
