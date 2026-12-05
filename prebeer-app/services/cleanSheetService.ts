import { supabaseAdmin } from "@/lib/supabaseAdmin";
import {
  areWildcardPicksLocked,
  getEligibleWildcardClubIds,
} from "@/services/picksService";

export interface CleanSheetPick {
  club_id: number;
}

export async function getCleanSheetPick(
  memberId: number,
  matchweekId: number
) {
  const { data, error } = await supabaseAdmin
    .from("clean_sheet_picks")
    .select("club_id")
    .eq("member_id", memberId)
    .eq("matchweek_id", matchweekId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function saveCleanSheetPick(
  memberId: number,
  matchweekId: number,
  pick: CleanSheetPick
) {
  if (await areWildcardPicksLocked(matchweekId)) {
    throw new Error(
      "Wildcard picks are locked because the final match has started."
    );
  }

  if (!Number.isInteger(pick.club_id) || pick.club_id <= 0) {
    throw new Error("Select a valid club for your clean sheet pick.");
  }

  const { data: existing, error: existingError } =
    await supabaseAdmin
      .from("clean_sheet_picks")
      .select("club_id")
      .eq("member_id", memberId)
      .eq("matchweek_id", matchweekId)
      .maybeSingle();

  if (existingError) throw existingError;

  if (existing) {
    if (existing.club_id !== pick.club_id) {
      throw new Error(
        "Your clean sheet pick has already been saved and cannot be changed."
      );
    }
    return { success: true };
  }

  const eligibleClubIds =
    await getEligibleWildcardClubIds(matchweekId);

  if (!eligibleClubIds.includes(pick.club_id)) {
    throw new Error(
      "That club's match has already kicked off. Choose a club with a match that has not started."
    );
  }

  const { error } = await supabaseAdmin
    .from("clean_sheet_picks")
    .insert({
      member_id: memberId,
      matchweek_id: matchweekId,
      club_id: pick.club_id,
      updated_at: new Date().toISOString(),
    });

  if (error) throw error;
  return { success: true };
}
