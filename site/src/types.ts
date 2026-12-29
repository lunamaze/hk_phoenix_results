export type Phase = 'Regular' | 'Semi-Final' | 'Final'

export type PlayerMappingRow = {
  player_id: string
  nickname: string
  player_id_new?: string | null
}

export type PlayerRow = {
  player_id: string
  name: string
}

export type MatchRow = {
  year: number
  phase?: Phase
  round_name: string
  table_name: string
  match_no: number
  e_player_id: string
  e_score: number
  e_penalty: number
  e_rank?: number
  s_player_id: string
  s_score: number
  s_penalty: number
  s_rank?: number
  w_player_id: string
  w_score: number
  w_penalty: number
  w_rank?: number
  n_player_id: string
  n_score: number
  n_penalty: number
  n_rank?: number
}

export type DataFile = {
  generated_at?: string
  updated_at?: string
  years: number[]
  player_mapping: PlayerMappingRow[]
  matches: MatchRow[]
  players?: PlayerRow[]
}
