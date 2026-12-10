import { scoreGoalScorerPicks }
from "@/services/gameweekScoring/goalScorerScoring";

import { scoreAssistPicks }
from "@/services/gameweekScoring/assistScoring";

import { scoreCleanSheetPicks }
from "@/services/gameweekScoring/cleanSheetScoring";

import { applyWeeklyPredictionBonus }
from "@/services/gameweekScoring/weeklyBonusScoring";

import { scoreMatchPredictions } from "@/services/gameweekScoring/matchPredictionScoring";

import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function scoreGameweek(matchweekId: number) {

  // Initialize every league member at zero so nobody retains
  // an outdated weekly score if they earned no points.
  const { data: members, error: membersError } =
    await supabaseAdmin
      .from("members")
      .select("member_id");

  if (membersError) throw membersError;

  const totals: Record<number, number> = {};

  for (const member of members ?? []) {
    totals[member.member_id] = 0;
  }

  const {
    totals: predictionTotals,
    correctPredictions,
  } = await scoreMatchPredictions(matchweekId);

  for (const [memberId, points] of Object.entries(predictionTotals)) {
    totals[Number(memberId)] =
      (totals[Number(memberId)] ?? 0) + points;
  }
await scoreGoalScorerPicks(
  matchweekId,
  totals
);
await scoreAssistPicks(
  matchweekId,
  totals
);
await scoreCleanSheetPicks(
  matchweekId,
  totals
);

  applyWeeklyPredictionBonus(
  totals,
  correctPredictions
);

for (const memberId of Object.keys(totals)) {

  const id = Number(memberId);

  await supabaseAdmin
    .from("weekly_scores")
    .upsert(
      {
        member_id: id,
        matchweek_id: matchweekId,
        score: totals[id],
      },
      {
        onConflict: "member_id,matchweek_id",
      }
    );

}

  return {
    success: true,
    membersScored: Object.keys(totals).length,
  };
}