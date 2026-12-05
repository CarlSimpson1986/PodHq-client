import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { addLondonDays, londonDateString, londonWallTimeToUtc } from "@/lib/london-time";
import { displayNameFor } from "@/lib/coach/leaderboard";
import { rankParticipants, type ChallengeStatus, challengeStatus } from "@/lib/challenge-scoring";

// Challenges, Phase 1 (2026-12-05). Official challenges are created in
// podHq; tables in podHq's 0109_challenges.sql. Progress is counted here
// at read time from successful door unlocks (pod_access_events), at most
// one per UK day, so nothing a member types can inflate it.

export interface ChallengeSummary {
  id: number;
  title: string;
  description: string | null;
  /** null = network-wide. */
  gym: string | null;
  target: number;
  startsOn: string;
  endsOn: string;
  status: ChallengeStatus;
  participantCount: number;
  joined: boolean;
  /** The viewer's own counted sessions, when they've joined. */
  myProgress: number | null;
}

export interface ChallengeStanding {
  rank: number;
  displayName: string;
  sessions: number;
  isSelf: boolean;
}

export interface ChallengeDetail extends ChallengeSummary {
  standings: ChallengeStanding[];
  canJoin: boolean;
}

interface ChallengeRow {
  id: number;
  title: string;
  description: string | null;
  gym: string | null;
  target: number;
  starts_on: string;
  ends_on: string;
  ended_at: string | null;
}

const SELECT = "id, title, description, gym, target, starts_on, ends_on, ended_at";
const PAGE_SIZE = 1000;
// Finished challenges stay visible this long so members can see the result.
const FINISHED_VISIBLE_DAYS = 14;

function todayLondon(): string {
  return londonDateString(new Date());
}

function dateParts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split("-").map(Number);
  return [y, m, d];
}

/** The UTC instants bounding a challenge's counting window: London midnight on starts_on, to London midnight after ends_on (or ended_at if earlier). */
function countingWindow(row: ChallengeRow): { from: Date; to: Date } {
  const from = londonWallTimeToUtc(...dateParts(row.starts_on), 0);
  const [y, m, d] = dateParts(row.ends_on);
  let to = londonWallTimeToUtc(y, m, d + 1, 0);
  if (row.ended_at) {
    const ended = new Date(row.ended_at);
    if (ended < to) to = ended;
  }
  return { from, to };
}

/** Members who joined each challenge (paged past the 1000-row cap). */
async function getParticipants(challengeIds: number[]): Promise<{ challenge_id: number; member_id: number; joined_at: string }[]> {
  if (challengeIds.length === 0) return [];
  const admin = createAdminClient();
  const rows: { challenge_id: number; member_id: number; joined_at: string }[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("challenge_participants")
      .select("challenge_id, member_id, joined_at")
      .in("challenge_id", challengeIds)
      .order("challenge_id")
      .order("member_id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Successful unlock times for these members within [from, to). */
async function getUnlockTimes(memberIds: number[], from: Date, to: Date): Promise<{ member_id: number; attempted_at: string }[]> {
  if (memberIds.length === 0) return [];
  const admin = createAdminClient();
  const rows: { member_id: number; attempted_at: string }[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await admin
      .from("pod_access_events")
      .select("id, member_id, attempted_at")
      .eq("success", true)
      .in("member_id", memberIds)
      .gte("attempted_at", from.toISOString())
      .lt("attempted_at", to.toISOString())
      .order("id")
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    const page = data ?? [];
    rows.push(...page.map((r) => ({ member_id: r.member_id, attempted_at: r.attempted_at })));
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

/** Challenges a member can see: network-wide plus their home gym's, excluding ones finished more than two weeks ago. */
async function getVisibleChallengeRows(memberGym: string): Promise<ChallengeRow[]> {
  const admin = createAdminClient();
  const cutoff = londonDateString(addLondonDays(new Date(), -FINISHED_VISIBLE_DAYS));
  const { data, error } = await admin
    .from("challenges")
    .select(SELECT)
    .or(`gym.is.null,gym.eq."${memberGym}"`)
    .gte("ends_on", cutoff)
    .order("starts_on", { ascending: true })
    .order("id", { ascending: true })
    .returns<ChallengeRow[]>();
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function listChallengesForMember(memberId: number, memberGym: string): Promise<ChallengeSummary[]> {
  const rows = await getVisibleChallengeRows(memberGym);
  const participants = await getParticipants(rows.map((r) => r.id));
  const today = todayLondon();

  const summaries: ChallengeSummary[] = [];
  for (const row of rows) {
    const joinedRows = participants.filter((p) => p.challenge_id === row.id);
    const joined = joinedRows.some((p) => p.member_id === memberId);
    let myProgress: number | null = null;
    if (joined) {
      const { from, to } = countingWindow(row);
      const unlocks = await getUnlockTimes([memberId], from, to);
      myProgress = rankParticipants([{ memberId, joinedAt: "" }], unlocks)[0]?.sessions ?? 0;
    }
    summaries.push({
      id: row.id,
      title: row.title,
      description: row.description,
      gym: row.gym,
      target: row.target,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      status: challengeStatus(row.starts_on, row.ends_on, row.ended_at, today),
      participantCount: joinedRows.length,
      joined,
      myProgress,
    });
  }
  return summaries;
}

export async function getChallengeDetailForMember(challengeId: number, memberId: number, memberGym: string): Promise<ChallengeDetail | null> {
  const admin = createAdminClient();
  const { data: row, error } = await admin.from("challenges").select(SELECT).eq("id", challengeId).maybeSingle<ChallengeRow>();
  if (error) throw new Error(error.message);
  if (!row || (row.gym !== null && row.gym !== memberGym)) return null;

  const participants = await getParticipants([row.id]);
  const memberIds = participants.map((p) => p.member_id);
  const { from, to } = countingWindow(row);
  const [unlocks, namesResult] = await Promise.all([
    getUnlockTimes(memberIds, from, to),
    memberIds.length ? admin.from("members").select("id, name").in("id", memberIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (namesResult.error) throw new Error(namesResult.error.message);
  const nameById = new Map<number, string>((namesResult.data ?? []).map((m: { id: number; name: string }) => [m.id, m.name]));

  const ranked = rankParticipants(
    participants.map((p) => ({ memberId: p.member_id, joinedAt: p.joined_at })),
    unlocks
  );
  const standings: ChallengeStanding[] = ranked.map((r) => ({
    rank: r.rank,
    displayName: displayNameFor(nameById.get(r.memberId) ?? "Member"),
    sessions: r.sessions,
    isSelf: r.memberId === memberId,
  }));

  const status = challengeStatus(row.starts_on, row.ends_on, row.ended_at, todayLondon());
  const joined = memberIds.includes(memberId);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    gym: row.gym,
    target: row.target,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    status,
    participantCount: participants.length,
    joined,
    myProgress: joined ? (ranked.find((r) => r.memberId === memberId)?.sessions ?? 0) : null,
    standings,
    canJoin: !joined && status !== "finished",
  };
}

export type JoinResult = "ok" | "not_found" | "finished";

// No staff-account check is needed: pod_access_events rows are only
// written by the member unlock route, always against a booking, so a
// staff account that opens doors without booking never scores.
// Staff use a normal account with credits (0101 unlimited_access was deleted).
export async function joinChallenge(challengeId: number, memberId: number, memberGym: string): Promise<JoinResult> {
  const admin = createAdminClient();
  const { data: row, error } = await admin.from("challenges").select(SELECT).eq("id", challengeId).maybeSingle<ChallengeRow>();
  if (error) throw new Error(error.message);
  if (!row || (row.gym !== null && row.gym !== memberGym)) return "not_found";
  if (challengeStatus(row.starts_on, row.ends_on, row.ended_at, todayLondon()) === "finished") return "finished";

  const { error: insertError } = await admin
    .from("challenge_participants")
    .upsert({ challenge_id: challengeId, member_id: memberId }, { onConflict: "challenge_id,member_id", ignoreDuplicates: true });
  if (insertError) throw new Error(insertError.message);
  return "ok";
}

export async function leaveChallenge(challengeId: number, memberId: number): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("challenge_participants").delete().eq("challenge_id", challengeId).eq("member_id", memberId);
  if (error) throw new Error(error.message);
}
