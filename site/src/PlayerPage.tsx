import { useMemo } from 'react'
import { Link } from './Link'
import { formatHongKongTime, formatNumber, formatSigned } from './format'
import { computeHeadToHead, computeLeagueStandings, type Directory } from './players'
import { homePath, playerPath } from './router'
import type { DataFile } from './types'

type PlayerPageProps = {
  data: DataFile
  directory: Directory
  name: string
}

function placementClass(placement: number | null): string | undefined {
  if (placement === 1) return 'rankGold'
  if (placement === 2) return 'rankSilver'
  if (placement === 3) return 'rankBronze'
  return undefined
}

export function PlayerPage({ data, directory, name }: PlayerPageProps) {
  const playerId = useMemo(() => directory.resolve(name), [directory, name])
  const standings = useMemo(() => computeLeagueStandings(data, directory), [data, directory])
  const headToHead = useMemo(
    () => (playerId ? computeHeadToHead(data, directory, playerId) : []),
    [data, directory, playerId],
  )
  const sortedYears = useMemo(() => [...data.years].sort((a, b) => a - b), [data.years])

  if (!playerId) {
    return (
      <div className="page">
        <header className="header">
          <Link to={homePath()} className="backLink">
            ← 返回排行榜
          </Link>
        </header>
        <section className="panel">
          <div className="panelTitle">找不到球員</div>
          <div className="sub">沒有名為「{name}」的球員。</div>
        </section>
      </div>
    )
  }

  const displayName = directory.nameOf(playerId)
  const resultsByYear = standings.byPlayer.get(playerId)
  const updatedDisplay = formatHongKongTime(data.updated_at ?? data.generated_at)

  return (
    <div className="page">
      <header className="header">
        <Link to={homePath()} className="backLink">
          ← 返回排行榜
        </Link>
        <div className="title">{displayName}</div>
        {updatedDisplay ? <div className="sub">最後更新：{updatedDisplay}（HKT）</div> : null}
      </header>

      <section className="panel">
        <div className="panelTitle">歷屆排名</div>
        <div className="tableWrap">
          <table className="table seasonTable">
            <thead>
              <tr>
                <th>年份</th>
                <th>名次</th>
                <th>常規賽</th>
                <th>準決賽</th>
                <th>決賽</th>
              </tr>
            </thead>
            <tbody>
              {sortedYears.map((year) => {
                const result = resultsByYear?.get(year)
                if (!result) {
                  return (
                    <tr key={year}>
                      <td>{year}</td>
                      <td colSpan={4} className="muted">
                        未參賽
                      </td>
                    </tr>
                  )
                }

                const semiTitle =
                  result.semiTotal !== null && result.semiScore !== null
                    ? `常規賽÷2 ${formatNumber((result.regularScore ?? 0) / 2)} + 準決賽 ${formatNumber(result.semiScore)} = ${formatNumber(result.semiTotal)}`
                    : undefined
                const finalBase =
                  result.semiTotal !== null ? result.semiTotal / 2 : (result.regularScore ?? 0) / 2
                const finalTitle =
                  result.finalTotal !== null && result.finalScore !== null
                    ? `${result.semiTotal !== null ? '準決賽總分' : '常規賽'}÷2 ${formatNumber(finalBase)} + 決賽 ${formatNumber(result.finalScore)} = ${formatNumber(result.finalTotal)}`
                    : undefined

                return (
                  <tr key={year} className={placementClass(result.placement)}>
                    <td>{year}</td>
                    <td>
                      {result.placement !== null ? (
                        `第 ${result.placement} 名`
                      ) : result.inProgress ? (
                        <span className="inProgressTag">進行中</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {result.regularRank !== null && result.regularScore !== null
                        ? `第 ${result.regularRank} 名 (${formatNumber(result.regularScore)})`
                        : '—'}
                    </td>
                    <td title={semiTitle}>
                      {result.semiRank !== null && result.semiTotal !== null
                        ? `第 ${result.semiRank} 名 (${formatNumber(result.semiTotal)})`
                        : '—'}
                    </td>
                    <td title={finalTitle}>
                      {result.stage === 'Final' && result.inProgress ? (
                        <span className="inProgressTag">進行中</span>
                      ) : result.finalRank !== null && result.finalTotal !== null ? (
                        `第 ${result.finalRank} 名 (${formatNumber(result.finalTotal)})`
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panelTitle">對戰得失</div>
        <div className="tableWrap tableWrapSpaced">
          <table className="table">
            <thead>
              <tr>
                <th>對手</th>
                <th className="num">對局數</th>
                <th className="num">得失分</th>
              </tr>
            </thead>
            <tbody>
              {headToHead.length === 0 ? (
                <tr>
                  <td colSpan={3} className="empty">
                    沒有對戰紀錄。
                  </td>
                </tr>
              ) : (
                headToHead.map((row) => {
                  const opponentName = directory.nameOf(row.opponentId)
                  const diffClass =
                    Math.abs(row.diff) < 0.005 ? '' : row.diff > 0 ? 'diffPos' : 'diffNeg'
                  return (
                    <tr key={row.opponentId}>
                      <td>
                        <Link to={playerPath(opponentName)} className="playerLink">
                          {opponentName}
                        </Link>
                      </td>
                      <td className="num">{row.games}</td>
                      <td className={['num', diffClass].filter(Boolean).join(' ')}>
                        {formatSigned(row.diff)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
