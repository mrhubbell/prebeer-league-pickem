
import { NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { syncFixtures } from "@/services/fpl/fixtures";
import { processGameweek } from "@/services/fpl/processGameweek";

export async function GET(request: Request) {
  try {
    const syncSecret = process.env.FPL_SYNC_SECRET;
    const authorization = request.headers.get("authorization");

    if (
      !syncSecret ||
      authorization !== `Bearer ${syncSecret}`
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Unauthorized.",
        },
        { status: 401 }
      );
    }

    // Step 1: Sync the latest FPL fixture data FIRST.
    console.log("📅 Syncing FPL fixtures before checking gameweeks...");

    const fixtureSyncResult = await syncFixtures();

    console.log(
      `✅ Fixtures synchronized: ${fixtureSyncResult.synced}`
    );

    // Step 2: Find OPEN gameweeks, oldest first.
    const { data: openGameweeks, error } =
      await supabaseAdmin
        .from("matchweeks")
        .select("matchweek_id, week_number")
        .eq("status", "OPEN")
        .order("week_number", { ascending: true });

    if (error) throw error;

    if (!openGameweeks?.length) {
      return NextResponse.json({
        success: true,
        message: "No open gameweeks are available to sync.",
        fixturesSynced: fixtureSyncResult.synced,
        gameweekId: null,
      });
    }

    // Step 3: Find the oldest OPEN gameweek with completed fixtures.
    for (const matchweek of openGameweeks) {
      const { data: fixtures, error: fixtureError } =
        await supabaseAdmin
          .from("fixtures")
          .select("fixture_id, finished, finished_provisional")
          .eq("matchweek_id", matchweek.matchweek_id);

      if (fixtureError) throw fixtureError;

      const completedFixtures = (fixtures ?? []).filter(
        (fixture) =>
          fixture.finished === true ||
          fixture.finished_provisional === true
      );

      if (completedFixtures.length === 0) {
        continue;
      }

      console.log(
        `Processing GW${matchweek.week_number}: ${completedFixtures.length}/${fixtures?.length ?? 0} fixtures completed.`
      );

      // Step 4: Process scoring and gameweek performance.
      const result = await processGameweek(
        matchweek.matchweek_id,
        { dryRun: false }
      );

      return NextResponse.json({
        ...result,
        fixturesSynced: fixtureSyncResult.synced,
        selectedGameweek: matchweek.week_number,
      });
    }

    return NextResponse.json({
      success: true,
      message: "No OPEN gameweeks currently have completed fixtures.",
      fixturesSynced: fixtureSyncResult.synced,
      gameweekId: null,
    });

  } catch (err) {
    console.error("GAMEWEEK SYNC ERROR:", err);

    return NextResponse.json(
      {
        success: false,
        error:
          err instanceof Error
            ? {
                message: err.message,
                stack: err.stack,
              }
            : err,
      },
      { status: 500 }
    );
  }
}
