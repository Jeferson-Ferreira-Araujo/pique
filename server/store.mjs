import pg from 'pg'
import { readFile } from 'node:fs/promises'

export async function createStore(url) {
  const pool = url ? new pg.Pool({connectionString:url}) : null
  if (pool) await pool.query(await readFile(new URL('../migrations/001.sql',import.meta.url),'utf8'))
  const profiles = new Map()
  const histories = []
  return {
    async get(id,name) {
      if (pool) return (await pool.query('INSERT INTO profiles(id,name) VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET name=excluded.name RETURNING name,xp,wins,games,outfit,settings',[id,name])).rows[0]
      const profile = profiles.get(id) ?? {xp:0,wins:0,games:0}
      profile.name = name
      profiles.set(id,profile)
      return profile
    },
    async save(id,outfit,settings) {
      if (pool) await pool.query('UPDATE profiles SET outfit=$2,settings=$3 WHERE id=$1',[id,outfit,settings])
      else Object.assign(profiles.get(id),{outfit,settings})
    },
    async results(match,participants) {
      if (!pool) {
        for (const p of participants) {
          const profile = profiles.get(p.id)
          profile.games++
          profile.wins += Number(p.won)
          profile.xp += p.xp
          histories.unshift({...match,...p})
        }
        return
      }
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query('INSERT INTO matches(id,code,round) VALUES ($1,$2,$3)',[match.id,match.code,match.round])
        for (const p of participants) {
          await client.query('INSERT INTO results(match_id,profile_id,role,won,xp) VALUES ($1,$2,$3,$4,$5)',[match.id,p.id,p.role,p.won,p.xp])
          await client.query('UPDATE profiles SET xp=xp+$2,wins=wins+$3,games=games+1 WHERE id=$1',[p.id,p.xp,Number(p.won)])
        }
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally { client.release() }
    },
    async ranking() {
      if (pool) return (await pool.query('SELECT name,xp,wins,games FROM profiles WHERE games>0 ORDER BY xp DESC,wins DESC LIMIT 30')).rows
      return [...profiles.values()].filter(p=>p.games).sort((a,b)=>b.xp-a.xp||b.wins-a.wins).slice(0,30).map(({name,xp,wins,games})=>({name,xp,wins,games}))
    },
    async history(id) {
      if (pool) return (await pool.query('SELECT code, round, created_at AS date, role, won, results.xp FROM results JOIN matches ON matches.id=match_id WHERE profile_id=$1 ORDER BY created_at DESC LIMIT 30',[id])).rows
      return histories.filter(row=>row.id===id).slice(0,30)
    },
    async close() { await pool?.end() }
  }
}
