import { useEffect, useMemo, useState } from 'react'
import { Link } from './Link'
import { PlayerPage } from './PlayerPage'
import { formatHongKongTime, formatNumber } from './format'
import { buildDirectory, type Directory } from './players'
import { parseRoute, playerPath } from './router'
import type { DataFile } from './types'

type PlayerStats = {
  player_id: string
  nickname: string
  matches: number
  total_score: number
  total_penalty: number
  first: number
  second: number
  third: number
  fourth: number
  tie_first: number
  tie_second: number
  tie_third: number
}

function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`
}

function percent(numerator: number, denominator: number): number {
  if (!denominator) return 0
  return (numerator / denominator) * 100
}

function formatRankCount(total: number, tied: number, splitTies: boolean): string {
  if (!splitTies) return String(total)
  if (tied <= 0) return String(total)
  return `${total - tied}+${tied}`
}

function computeRankPoints(s: PlayerStats): number {
  return (
    45 * (s.first - s.tie_first) +
    25 * s.tie_first +
    5 * (s.second - s.tie_second) +
    -5 * s.tie_second +
    -15 * (s.third - s.tie_third) +
    -25 * s.tie_third +
    -35 * s.fourth
  )
}

function computeRanks(e: number, s: number, w: number, n: number): [1 | 2 | 3 | 4, 1 | 2 | 3 | 4, 1 | 2 | 3 | 4, 1 | 2 | 3 | 4] {
  const scores = [e, s, w, n]
  const ranks = scores.map((si, i) => 1 + scores.reduce((acc, sj, j) => (i !== j && sj > si ? acc + 1 : acc), 0))
  return [ranks[0] as 1 | 2 | 3 | 4, ranks[1] as 1 | 2 | 3 | 4, ranks[2] as 1 | 2 | 3 | 4, ranks[3] as 1 | 2 | 3 | 4]
}

function getPenaltyAmount(penalty: number): number {
  return Math.abs(penalty)
}

function getScoreAfterPenalty(score: number, penalty: number): number {
  return score - Math.abs(penalty)
}

export default function App({ data }: { data: DataFile }) {
  const [pathname, setPathname] = useState(() => window.location.pathname)

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const directory = useMemo(() => buildDirectory(data), [data])
  const route = parseRoute(pathname)

  useEffect(() => {
    if (route.kind === 'player') {
      const playerId = directory.resolve(route.name)
      document.title = playerId
        ? `${directory.nameOf(playerId)} · 香港鳳凰位戰`
        : '找不到球員 · 香港鳳凰位戰'
    } else {
      document.title = '香港鳳凰位戰通算成績'
    }
  }, [directory, route])

  if (route.kind === 'player') {
    return <PlayerPage data={data} directory={directory} name={route.name} />
  }
  return <HomeView data={data} directory={directory} />
}

function HomeView({ data, directory }: { data: DataFile; directory: Directory }) {
  const [selectedYears, setSelectedYears] = useState<number[]>([...data.years].sort((a, b) => b - a))
  const [selectedPhases, setSelectedPhases] = useState<Array<'Regular' | 'Semi-Final' | 'Final'>>([
    'Regular',
    'Semi-Final',
    'Final',
  ])
  const [splitTies, setSplitTies] = useState<boolean>(false)

  const filteredMatches = useMemo(() => {
    const years = new Set(selectedYears)
    const phases = new Set(selectedPhases)
    return data.matches.filter((m) => years.has(m.year) && phases.has(m.phase ?? 'Regular'))
  }, [data.matches, selectedPhases, selectedYears])

  const stats = useMemo(() => {
    const acc = new Map<string, PlayerStats>()

    function ensure(player_id: string): PlayerStats {
      const existing = acc.get(player_id)
      if (existing) return existing
      const fresh: PlayerStats = {
        player_id,
        nickname: directory.nameOf(player_id),
        matches: 0,
        total_score: 0,
        total_penalty: 0,
        first: 0,
        second: 0,
        third: 0,
        fourth: 0,
        tie_first: 0,
        tie_second: 0,
        tie_third: 0,
      }
      acc.set(player_id, fresh)
      return fresh
    }

    for (const match of filteredMatches) {
      const eNetScore = getScoreAfterPenalty(match.e_score, match.e_penalty)
      const sNetScore = getScoreAfterPenalty(match.s_score, match.s_penalty)
      const wNetScore = getScoreAfterPenalty(match.w_score, match.w_penalty)
      const nNetScore = getScoreAfterPenalty(match.n_score, match.n_penalty)

      const [eRank, sRank, wRank, nRank] =
        typeof match.e_rank === 'number' &&
        typeof match.s_rank === 'number' &&
        typeof match.w_rank === 'number' &&
        typeof match.n_rank === 'number'
          ? [match.e_rank, match.s_rank, match.w_rank, match.n_rank]
          : computeRanks(eNetScore, sNetScore, wNetScore, nNetScore)

      const seats = [
        { player_id: match.e_player_id, score: eNetScore, penalty: getPenaltyAmount(match.e_penalty), rank: eRank },
        { player_id: match.s_player_id, score: sNetScore, penalty: getPenaltyAmount(match.s_penalty), rank: sRank },
        { player_id: match.w_player_id, score: wNetScore, penalty: getPenaltyAmount(match.w_penalty), rank: wRank },
        { player_id: match.n_player_id, score: nNetScore, penalty: getPenaltyAmount(match.n_penalty), rank: nRank },
      ]

      const rankCounts = new Map<number, number>()
      for (const p of seats) rankCounts.set(p.rank, (rankCounts.get(p.rank) ?? 0) + 1)

      for (const p of seats) {
        if (!p.player_id?.startsWith('#')) continue
        const canonical_id = directory.canonicalize(p.player_id)
        const s = ensure(canonical_id)
        s.matches += 1
        s.total_score += p.score
        s.total_penalty += p.penalty
        const tied = (rankCounts.get(p.rank) ?? 0) > 1
        if (p.rank === 1) {
          s.first += 1
          if (tied) s.tie_first += 1
        }
        if (p.rank === 2) {
          s.second += 1
          if (tied) s.tie_second += 1
        }
        if (p.rank === 3) {
          s.third += 1
          if (tied) s.tie_third += 1
        }
        if (p.rank === 4) s.fourth += 1
      }
    }

    const list = Array.from(acc.values())
    list.sort((a, b) => {
      if (b.total_score !== a.total_score) return b.total_score - a.total_score
      if (b.first !== a.first) return b.first - a.first
      if (b.second !== a.second) return b.second - a.second
      return a.player_id.localeCompare(b.player_id)
    })

    return list
  }, [directory, filteredMatches])

  const yearsSorted = useMemo(() => [...data.years].sort((a, b) => b - a), [data.years])
  const updatedAt = data.updated_at ?? data.generated_at
  const updatedDisplay = formatHongKongTime(updatedAt)

  return (
    <div className="page">
      <header className="header">
        <div className="title">香港鳳凰位戰通算成績</div>
        <div className="sub">
          {updatedDisplay ? (
            <>
              最後更新：<span title={updatedAt}>{updatedDisplay}（HKT）</span> ·{' '}
            </>
          ) : null}
          Matches: {filteredMatches.length}
        </div>
      </header>

      <section className="panel">
        <div className="panelTitle">按年份篩選</div>
        <div className="yearGrid">
          {yearsSorted.map((y) => {
            const checked = selectedYears.includes(y)
            return (
              <label key={y} className="yearChip">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedYears((prev) => [...prev, y].sort((a, b) => b - a))
                    } else {
                      setSelectedYears((prev) => prev.filter((x) => x !== y))
                    }
                  }}
                />
                <span>{y}</span>
              </label>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panelTitle">按賽程篩選</div>
        <div className="yearGrid">
          {(['Regular', 'Semi-Final', 'Final'] as const).map((p) => {
            const checked = selectedPhases.includes(p)
            return (
              <label key={p} className="yearChip">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedPhases((prev) => Array.from(new Set([...prev, p])))
                    } else {
                      setSelectedPhases((prev) => prev.filter((x) => x !== p))
                    }
                  }}
                />
                <span>{p}</span>
              </label>
            )
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panelTitle">排行榜</div>
        <div className="yearGrid">
          <label className="yearChip">
            <input type="checkbox" checked={splitTies} onChange={(e) => setSplitTies(e.target.checked)} />
            <span>分開顯示同點名次</span>
          </label>
        </div>
        <div className="sub">順位點：1位 +45，2位 +5，3位 -15，4位 -35</div>
        <div className="tableWrap">
          <table className="table">
            <thead>
              <tr>
                <th>排名</th>
                <th>名稱</th>
                <th className="num">總分</th>
                <th className="num">順位點</th>
                <th className="num">素點</th>
                <th className="num">對局數</th>
                <th className="num">1位</th>
                <th className="num">2位</th>
                <th className="num">3位</th>
                <th className="num">4位</th>
                <th className="num">top率</th>
                <th className="num">連對率</th>
                <th className="num">避四率</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((s, idx) => (
                <tr key={s.player_id}>
                  <td>{idx + 1}</td>
                  <td>
                    <Link to={playerPath(s.nickname)} className="playerLink">
                      {s.nickname}
                    </Link>
                  </td>
                  <td className="num">{formatNumber(s.total_score)}</td>
                  <td className="num">{formatNumber(computeRankPoints(s))}</td>
                  <td className="num">{formatNumber(s.total_score - computeRankPoints(s) + s.total_penalty)}</td>
                  <td className="num">{s.matches}</td>
                  <td className="num">{formatRankCount(s.first, s.tie_first, splitTies)}</td>
                  <td className="num">{formatRankCount(s.second, s.tie_second, splitTies)}</td>
                  <td className="num">{formatRankCount(s.third, s.tie_third, splitTies)}</td>
                  <td className="num">{s.fourth}</td>
                  <td className="num">{formatPercent(percent(s.first, s.matches))}</td>
                  <td className="num">{formatPercent(percent(s.first + s.second, s.matches))}</td>
                  <td className="num">{formatPercent(percent(s.first + s.second + s.third, s.matches))}</td>
                </tr>
              ))}
              {stats.length === 0 ? (
                <tr>
                  <td colSpan={13} className="empty">
                    No data for selected years.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
