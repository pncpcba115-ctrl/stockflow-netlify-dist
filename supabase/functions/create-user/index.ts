import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.57.4'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const normalizeUsername = (value: unknown) =>
  String(value).trim().toLowerCase().split('@')[0].replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405, headers: cors })
  try {
    const authorization = req.headers.get('Authorization')
    if (!authorization) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: cors })

    const url = Deno.env.get('SUPABASE_URL')!
    const publishableKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const callerClient = createClient(url, publishableKey, { global: { headers: { Authorization: authorization } } })
    const token = authorization.replace('Bearer ', '')
    const { data: { user }, error: authError } = await callerClient.auth.getUser(token)
    if (authError || !user) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: cors })

    const adminClient = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { autoRefreshToken: false, persistSession: false } })
    const { data: caller } = await adminClient.from('profiles').select('role, active').eq('id', user.id).single()
    if (!caller?.active || caller.role !== 'Admin') return Response.json({ error: 'Admin access required' }, { status: 403, headers: cors })

    const body = await req.json()
    const { action = 'create' } = body

    if (action === 'update') {
      const { userId, password, role, canDelete, active } = body
      if (!userId) return Response.json({ error: 'Missing user id' }, { status: 400, headers: cors })
      if (role && !['Admin', 'Supervisor', 'User'].includes(role)) return Response.json({ error: 'Invalid role' }, { status: 400, headers: cors })
      if (password && String(password).length < 8) return Response.json({ error: 'Password must be at least 8 characters' }, { status: 400, headers: cors })

      const profileUpdate: Record<string, unknown> = {}
      if (role) profileUpdate.role = role
      if (typeof canDelete === 'boolean') profileUpdate.can_delete = canDelete
      if (typeof active === 'boolean') profileUpdate.active = active
      if (Object.keys(profileUpdate).length) {
        const { error: profileError } = await adminClient.from('profiles').update(profileUpdate).eq('id', userId)
        if (profileError) throw profileError
      }
      const authUpdate: { password?: string; app_metadata?: Record<string, unknown> } = {}
      if (password) authUpdate.password = String(password)
      if (role) authUpdate.app_metadata = { stockflow_role: role }
      if (Object.keys(authUpdate).length) {
        const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(userId, authUpdate)
        if (authUpdateError) throw authUpdateError
      }
      const { data: profile, error: loadError } = await adminClient.from('profiles').select('*').eq('id', userId).single()
      if (loadError) throw loadError
      return Response.json({ profile }, { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } })
    }

    const { firstName, lastName, department = '', username, password, role = 'User', canDelete = false } = body
    if (!firstName || !lastName || !username || !password) return Response.json({ error: 'Missing required fields' }, { status: 400, headers: cors })
    if (!['Admin', 'Supervisor', 'User'].includes(role)) return Response.json({ error: 'Invalid role' }, { status: 400, headers: cors })
    const cleanUsername = normalizeUsername(username)
    if (!/^[a-z0-9._-]{3,50}$/.test(cleanUsername)) return Response.json({ error: 'Invalid username' }, { status: 400, headers: cors })

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email: `${cleanUsername}@stockflow.pnc.local`, password, email_confirm: true,
      app_metadata: { stockflow_role: role },
    })
    if (createError) throw createError
    const { error: profileError } = await adminClient.from('profiles').insert({ id: created.user.id, first_name: firstName, last_name: lastName, department, username: cleanUsername, role, can_delete: Boolean(canDelete) })
    if (profileError) { await adminClient.auth.admin.deleteUser(created.user.id); throw profileError }
    return Response.json({ id: created.user.id, username: cleanUsername }, { status: 201, headers: { ...cors, 'Content-Type': 'application/json' } })
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Unexpected error' }, { status: 400, headers: cors })
  }
})
