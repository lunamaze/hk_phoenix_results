import type { DataFile, MatchRow, Phase } from './types'

export type Directory = {
  canonicalize: (playerId: string) => string
  nameOf: (canonicalId: string) => string
  resolve: (name: string) => string | null
  ids: string[]
}

type Seat = {
  playerId: string
  score: number
  penalty: number
}

const EPSILON = 1e-6
const SEMI_ROUNDS_EXPECTED = 3
const FINAL_ROUNDS_EXPECTED = 3
const REGULAR_ROUNDS_EXPECTED = 12

function matchSeats(match: MatchRow): Seat[] {
  return [
    { playerId: match.e_player_id, score: match.e_score, penalty: match.e_penalty },
    { playerId: match.s_player_id, score: match.s_score, penalty: match.s_penalty },
    { playerId: match.w_player_id, score: match.w_score, penalty: match.w_penalty },
    { playerId: match.n_player_id, score: match.n_score, penalty: match.n_penalty },
  ]
}

function normalizeName(name: string): string {
  return name.trim().normalize('NFC').toLowerCase()
}

export function buildDirectory(data: DataFile): Directory {
  const canonicalIdByNewId = new Map<string, string>()
  for (const row of data.player_mapping) {
    if (row.player_id_new && row.player_id_new.startsWith('#')) {
      canonicalIdByNewId.set(row.player_id_new, row.player_id)
    }
  }
  const canonicalize = (playerId: string): string => canonicalIdByNewId.get(playerId) ?? playerId

  const nicknameByCanonicalId = new Map<string, string>()
  for (const row of data.player_mapping) nicknameByCanonicalId.set(row.player_id, row.nickname)

  const aliasByCanonicalId = new Map<string, string>()
  for (const player of data.players ?? []) {
    const canonicalId = canonicalize(player.player_id)
    if (!aliasByCanonicalId.has(canonicalId)) aliasByCanonicalId.set(canonicalId, player.name)
  }

  const idSet = new Set<string>()
  for (const row of data.player_mapping) idSet.add(canonicalize(row.player_id))
  for (const player of data.players ?? []) idSet.add(canonicalize(player.player_id))
  for (const match of data.matches) {
    for (const seat of matchSeats(match)) idSet.add(canonicalize(seat.playerId))
  }
  const ids = Array.from(idSet).sort((a, b) => a.localeCompare(b))

  const nameOf = (canonicalId: string): string =>
    nicknameByCanonicalId.get(canonicalId) ?? aliasByCanonicalId.get(canonicalId) ?? canonicalId

  const nameToId = new Map<string, string>()
  for (const id of ids) {
    const nickname = nicknameByCanonicalId.get(id)
    if (nickname) nameToId.set(normalizeName(nickname), id)
    const alias = aliasByCanonicalId.get(id)
    if (alias) {
      const key = normalizeName(alias)
      if (!nameToId.has(key)) nameToId.set(key, id)
    }
  }

  const resolve = (name: string): string | null => {
    const byName = nameToId.get(normalizeName(name))
    if (byName) return byName
    const lower = name.trim().toLowerCase()
    for (const id of ids) {
      if (id.toLowerCase() === lower) return id
    }
    for (const [newId, canonicalId] of canonicalIdByNewId) {
      if (newId.toLowerCase() === lower) return canonicalId
    }
    return null
  }

  return { canonicalize, nameOf, resolve, ids }
}

export type SeasonResult = {
  year: number
  stage: Phase
  inProgress: boolean
  placement: number | null
  regularRank: number | null
  regularScore: number | null
  semiRank: number | null
  semiScore: number | null
  semiTotal: number | null
  finalRank: number | null
  finalScore: number | null
  finalTotal: number | null
  finalRoundsPlayed: number
  finalRoundsExpected: number
}

export type SeasonStatus = {
  year: number
  inProgress: boolean
  finalRoundsPlayed: number
  finalRoundsExpected: number
}

export type LeagueStandings = {
  byPlayer: Map<string, Map<number, SeasonResult>>
  statusByYear: Map<number, SeasonStatus>
}

function addTotal(totals: Map<string, number>, playerId: string, value: number): void {
  totals.set(playerId, (totals.get(playerId) ?? 0) + value)
}

function rankByDescending(totals: Map<string, number>): Map<string, number> {
  const entries = Array.from(totals.entries()).sort((a, b) => b[1] - a[1])
  const ranks = new Map<string, number>()
  let previousValue: number | null = null
  let previousRank = 0
  entries.forEach(([playerId, value], index) => {
    let rank = index + 1
    if (previousValue !== null && Math.abs(value - previousValue) < EPSILON) {
      rank = previousRank
    }
    ranks.set(playerId, rank)
    previousValue = value
    previousRank = rank
  })
  return ranks
}

export function computeLeagueStandings(data: DataFile, directory: Directory): LeagueStandings {
  const years = [...data.years].sort((a, b) => a - b)
  const latestYear = years.length > 0 ? years[years.length - 1] : null
  const byPlayer = new Map<string, Map<number, SeasonResult>>()
  const statusByYear = new Map<number, SeasonStatus>()

  for (const year of years) {
    const regularTotals = new Map<string, number>()
    const semiTotals = new Map<string, number>()
    const finalTotals = new Map<string, number>()
    const regularRounds = new Set<string>()
    const semiRounds = new Set<string>()
    const finalRounds = new Set<string>()

    for (const match of data.matches) {
      if (match.year !== year) continue
      const phase = match.phase ?? 'Regular'
      if (phase === 'Regular') regularRounds.add(match.round_name)
      else if (phase === 'Semi-Final') semiRounds.add(match.round_name)
      else finalRounds.add(match.round_name)

      const target =
        phase === 'Regular' ? regularTotals : phase === 'Semi-Final' ? semiTotals : finalTotals
      for (const seat of matchSeats(match)) {
        const playerId = directory.canonicalize(seat.playerId)
        const netScore = seat.score - Math.abs(seat.penalty)
        addTotal(target, playerId, netScore)
      }
    }

    const regularRanks = rankByDescending(regularTotals)

    const semiCombined = new Map<string, number>()
    for (const [playerId, score] of semiTotals) {
      semiCombined.set(playerId, (regularTotals.get(playerId) ?? 0) / 2 + score)
    }
    const semiRanks = rankByDescending(semiCombined)

    const finalCombined = new Map<string, number>()
    for (const [playerId, score] of finalTotals) {
      const base = semiCombined.has(playerId)
        ? (semiCombined.get(playerId) ?? 0) / 2
        : (regularTotals.get(playerId) ?? 0) / 2
      finalCombined.set(playerId, base + score)
    }
    const finalRanks = rankByDescending(finalCombined)

    const inProgress =
      year === latestYear && (finalTotals.size === 0 || finalRounds.size < FINAL_ROUNDS_EXPECTED)
    statusByYear.set(year, {
      year,
      inProgress,
      finalRoundsPlayed: finalRounds.size,
      finalRoundsExpected: FINAL_ROUNDS_EXPECTED,
    })

    const hasSemiStage = semiTotals.size > 0
    const eliminationDetermined = !inProgress
      ? true
      : hasSemiStage
        ? semiRounds.size >= SEMI_ROUNDS_EXPECTED
        : regularRounds.size >= REGULAR_ROUNDS_EXPECTED

    const participantIds = new Set<string>([
      ...regularTotals.keys(),
      ...semiTotals.keys(),
      ...finalTotals.keys(),
    ])

    for (const playerId of participantIds) {
      let stage: Phase = 'Regular'
      if (finalTotals.has(playerId)) stage = 'Final'
      else if (semiTotals.has(playerId)) stage = 'Semi-Final'

      let placement: number | null
      if (stage === 'Final') {
        placement = inProgress ? null : (finalRanks.get(playerId) ?? null)
      } else {
        const stageRank = stage === 'Semi-Final' ? semiRanks.get(playerId) : regularRanks.get(playerId)
        placement = eliminationDetermined ? (stageRank ?? null) : null
      }

      const result: SeasonResult = {
        year,
        stage,
        inProgress,
        placement,
        regularRank: regularRanks.get(playerId) ?? null,
        regularScore: regularTotals.get(playerId) ?? null,
        semiRank: semiRanks.get(playerId) ?? null,
        semiScore: semiTotals.get(playerId) ?? null,
        semiTotal: semiCombined.get(playerId) ?? null,
        finalRank: stage === 'Final' && !inProgress ? (finalRanks.get(playerId) ?? null) : null,
        finalScore: finalTotals.get(playerId) ?? null,
        finalTotal: finalCombined.get(playerId) ?? null,
        finalRoundsPlayed: finalRounds.size,
        finalRoundsExpected: FINAL_ROUNDS_EXPECTED,
      }

      let playerResults = byPlayer.get(playerId)
      if (!playerResults) {
        playerResults = new Map<number, SeasonResult>()
        byPlayer.set(playerId, playerResults)
      }
      playerResults.set(year, result)
    }
  }

  return { byPlayer, statusByYear }
}

export type HeadToHeadRow = {
  opponentId: string
  games: number
  diff: number
}

export function computeHeadToHead(data: DataFile, directory: Directory, playerId: string): HeadToHeadRow[] {
  const totals = new Map<string, { games: number; diff: number }>()

  for (const match of data.matches) {
    const seats = matchSeats(match).map((seat) => ({
      playerId: directory.canonicalize(seat.playerId),
      score: seat.score,
    }))
    const myIndex = seats.findIndex((seat) => seat.playerId === playerId)
    if (myIndex === -1) continue

    const myScore = seats[myIndex].score
    for (let i = 0; i < seats.length; i++) {
      if (i === myIndex) continue
      const opponent = seats[i]
      if (opponent.playerId === playerId) continue
      const current = totals.get(opponent.playerId) ?? { games: 0, diff: 0 }
      current.games += 1
      current.diff += myScore - opponent.score
      totals.set(opponent.playerId, current)
    }
  }

  return Array.from(totals.entries())
    .map(([opponentId, value]) => ({ opponentId, games: value.games, diff: value.diff }))
    .sort((a, b) => {
      if (Math.abs(b.diff - a.diff) > EPSILON) return b.diff - a.diff
      return directory.nameOf(a.opponentId).localeCompare(directory.nameOf(b.opponentId), 'zh-HK')
    })
}
