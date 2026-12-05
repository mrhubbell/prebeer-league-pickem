import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  areWildcardPicksLocked,
  isWildcardPlayerEligible,
} from "@/services/picksService";

export interface GoalScorerPick {
  player_id: number;
  pick_number: number;
}

export async function getGoalScorerPicks(
  memberId: number,
  matchweekId: number
) {
  const { data, error } = await supabaseAdmin
    .from("goal_scorer_picks")
    .select("player_id, pick_number")
    .eq("member_id", memberId)
    .eq("matchweek_id", matchweekId)
    .order("pick_number");

  if (error) throw error;
  return data;
}

export async function saveGoalScorerPicks(
  memberId: number,
  matchweekId: number,
  picks: GoalScorerPick[]
) {
  if (await areWildcardPicksLocked(matchweekId)) {
    throw new Error(
      "Wildcard picks are locked because the final match has started."
    );
  }

  if (
    picks.length < 1 ||
    picks.length > 2 ||
    picks.some((pick) =>
      ![1, 2].includes(pick.pick_number) ||
      !Number.isInteger(pick.player_id) ||
      pick.player_id <= 0
    ) ||
    new Set(picks.map((pick) => pick.pick_number)).size !== picks.length
  ) {
    throw new Error("Submit one or two valid goalscorer picks.");
  }

  const { data: existing, error: existingError } =
    await supabaseAdmin
      .from("goal_scorer_picks")
      .select("player_id, pick_number")
      .eq("member_id", memberId)
      .eq("matchweek_id", matchweekId);

  if (existingError) throw existingError;

  const existingByNumber = new Map(
    (existing ?? []).map((pick) => [pick.pick_number, pick.player_id])
  );

  for (const pick of picks) {
    const savedPlayerId = existingByNumber.get(pick.pick_number);

    if (
      savedPlayerId !== undefined &&
      savedPlayerId !== pick.player_id
    ) {
      throw new Error(
        `Goalscorer #${pick.pick_number} has already been saved and cannot be changed.`
      );
    }

    if (
      savedPlayerId === undefined &&
      !(await isWildcardPlayerEligible(matchweekId, pick.player_id))
    ) {
      throw new Error(
        "That player's club has already kicked off. Choose a player from a match that has not started."
      );
    }
  }

  const finalPicksByNumber = new Map<number, number>(existingByNumber);
  for (const pick of picks) {
    finalPicksByNumber.set(pick.pick_number, pick.player_id);
  }
  const finalPlayerIds = Array.from(finalPicksByNumber.values());
  if (new Set(finalPlayerIds).size !== finalPlayerIds.length) {
    throw new Error("Wildcard player picks must be unique.");
  }

  const rows = picks
    .filter((pick) => !existingByNumber.has(pick.pick_number))
    .map((pick) => ({
      member_id: memberId,
      matchweek_id: matchweekId,
      player_id: pick.player_id,
      pick_number: pick.pick_number,
      updated_at: new Date().toISOString(),
    }));

  if (rows.length > 0) {
    const { error } = await supabaseAdmin
      .from("goal_scorer_picks")
      .insert(rows);

    if (error) throw error;
  }

  return { success: true };
}
