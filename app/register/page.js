'use client'

import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useRouter } from 'next/navigation'

export default function RegisterPage() {
  const router = useRouter()
  const [nama, setNama] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) { setError(error.message); setLoading(false); return }

    const user = data.user
    if (!user) { setError('Gagal membuat akun.'); setLoading(false); return }

    const { error: insertError } = await supabase.from('profiles').insert([{ id: user.id, nama: nama, role: 'siswa' }])
    if (insertError) { setError(insertError.message); setLoading(false); return }

    setSuccess(true)
    setLoading(false)
    setTimeout(() => router.push('/login'), 2000)
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-r from-purple-800 to-pink-900">
      <div className="bg-gray-900 p-8 rounded-xl shadow-lg w-full max-w-md">
        <h1 className="text-2xl font-bold text-white mb-6 text-center">📝 Register Akun</h1>
        <form onSubmit={handleRegister} className="space-y-4">
          <input type="text" placeholder="Nama Lengkap" value={nama} onChange={(e)=>setNama(e.target.value)} required
            className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-pink-500"/>
          <input type="email" placeholder="Email" value={email} onChange={(e)=>setEmail(e.target.value)} required
            className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-pink-500"/>
          <input type="password" placeholder="Password" value={password} onChange={(e)=>setPassword(e.target.value)} required
            className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 text-white focus:outline-none focus:ring-2 focus:ring-pink-500"/>
          <button type="submit" disabled={loading} className="w-full py-3 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-lg shadow-md transition">
            {loading ? 'Mendaftarkan...' : 'Daftar'}
          </button>
        </form>
        {error && <p className="text-red-500 mt-3 text-center">{error}</p>}
        {success && <p className="text-green-400 mt-3 text-center">✅ Akun berhasil dibuat! Mengarahkan ke login...</p>}
        <p className="text-gray-400 mt-4 text-center">
          Sudah punya akun? <a href="/login" className="text-pink-400 hover:underline">Login di sini</a>
        </p>
      </div>
    </div>
  )
}
