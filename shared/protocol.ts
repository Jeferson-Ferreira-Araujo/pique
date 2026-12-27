export type Outfit = { color: string; hair: number; style: number }
export type Player = { id: string; name: string; outfit: Outfit; ready: boolean; role: string; alive: boolean; bot: boolean; saved: boolean; neutral: 'walking'|'arrived'|null }
export type Position = { id: string; x: number; y: number; z: number; yaw: number; anim: string; hidden?: string; cover?: boolean }
export type Rules = { min: number; max: number; hide: number; hunt: number; tag: number }
export type Room = { code: string; phase: 'lobby'|'draw'|'hide'|'hunt'|'ending'|'results'|'intermission'; remaining: number; piqueOpen: boolean; players: Player[]; host: string; rules: Rules; private: boolean; training: boolean; round: number; winners: string[]; drawPool: string[]; drawRevealAt: number; deadline: number; serverNow: number }
export type Profile = { name: string; xp: number; wins: number; games: number; outfit?: Outfit; settings?: Settings }
export type Settings = { volume: number; quality: string; sensitivity: number }
export const defaults: Settings = {volume: .45, quality: 'high', sensitivity: 1}
