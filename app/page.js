'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../lib/supabaseClient'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'

export default function Home() {
  const router = useRouter()
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [calon, setCalon] = useState([])
  const [sudahVote, setSudahVote] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [newCalon, setNewCalon] = useState({
    nama: '',
    umur: '',
    jenis_kelamin: '',
    kelas: '',
    visi: '',
    misi: '',
    image_url: '',
    total_suara: 0
  })

  // -------------------------
  // Tambahan state untuk batal vote
  // -------------------------
  const [voteTime, setVoteTime] = useState(null)
  const [canCancel, setCanCancel] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [votedCalonId, setVotedCalonId] = useState(null)

  // -------------------------
  // Auth & profile
  // -------------------------
  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return router.push('/login')
      setUser(user)

      const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (profileErr) console.error(profileErr)
      else setProfile(profileData)
    }

    getUser()

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) router.push('/login')
      else setUser(session.user)
    })

    return () => {
      try { listener?.subscription?.unsubscribe() } catch (e) {}
    }
  }, [router])

  // -------------------------
  // Fetch calon
  // -------------------------
  const fetchCalon = async () => {
    try {
      const { data, error } = await supabase
        .from('calon_osis')
        .select('*')
        .order('id', { ascending: true })
      if (error) throw error
      const normalized = (data || []).map(d => ({ ...d, total_suara: Number(d.total_suara || 0) }))
      setCalon(normalized)
    } catch (err) { console.error(err) }
  }

  useEffect(() => { fetchCalon() }, [])

  // -------------------------
  // Cek voting
  // -------------------------
  useEffect(() => {
    const cekVote = async () => {
      if (!user) return
      const { data, error } = await supabase
        .from('pemilihan')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (!error && data) {
        setSudahVote(true)
        setVotedCalonId(data.calon_id)
        const voteTimestamp = new Date(data.created_at).getTime()
        const now = new Date().getTime()
        if (now - voteTimestamp <= 10000) {
          setVoteTime(voteTimestamp)
          setCanCancel(true)
          setCountdown(Math.floor((10000 - (now - voteTimestamp)) / 1000))
          setTimeout(() => setCanCancel(false), 10000 - (now - voteTimestamp))
        }
      }
    }
    cekVote()
  }, [user])

  // -------------------------
  // Realtime listening
  // -------------------------
  useEffect(() => {
    const channelCalon = supabase
      .channel('realtime_calon')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calon_osis' }, fetchCalon)
      .subscribe()

    const channelVote = supabase
      .channel('realtime_vote')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pemilihan' }, (payload) => {
        fetchCalon()
        const rec = payload?.new || payload?.old
        if (rec && rec.user_id === user?.id) {
          setSudahVote(true)
          setVotedCalonId(rec.calon_id)
        }
      }).subscribe()

    return () => {
      try { supabase.removeChannel(channelCalon) } catch {}
      try { supabase.removeChannel(channelVote) } catch {}
    }
  }, [user])

  // -------------------------
  // Upload image
  // -------------------------
  const handleUploadImage = async (event) => {
    try {
      setUploading(true)
      const file = event.target.files[0]
      if (!file) return
      const fileName = `${Date.now()}_${file.name}`
      const { error: uploadError } = await supabase.storage.from('calon_images').upload(fileName, file)
      if (uploadError) throw uploadError
      const { data: publicUrlData } = supabase.storage.from('calon_images').getPublicUrl(fileName)
      setNewCalon(prev => ({ ...prev, image_url: publicUrlData.publicUrl }))
    } catch (err) {
      alert('Gagal upload: ' + (err.message || err))
    } finally { setUploading(false) }
  }

  // -------------------------
  // Vote dengan konfirmasi + hitung mundur
  // -------------------------
  const handleVote = async (idCalon) => {
    const calonDipilih = calon.find(c => c.id === idCalon)
    if (!calonDipilih) return alert('Calon tidak ditemukan!')

    const konfirmasi = confirm(
      `Apakah Anda yakin memilih Calon ${calonDipilih.nama}??\nSaya Akan Memberikan Waktu 10 detik untuk membatalkan.`
    )
    if (!konfirmasi) return

    setLoading(true)
    try {
      const { error: insertErr } = await supabase.from('pemilihan')
        .insert([{ user_id: user.id, calon_id: idCalon }])
      if (insertErr) throw insertErr

      setCalon(prev => prev.map(c => c.id === idCalon ? { ...c, total_suara: c.total_suara + 1 } : c))
      setSudahVote(true)
      setVotedCalonId(idCalon)

      const now = new Date().getTime()
      setVoteTime(now)
      setCanCancel(true)
      setCountdown(10)

      const interval = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            clearInterval(interval)
            setCanCancel(false)
            return 0
          }
          return prev - 1
        })
      }, 1000)

      const { error: rpcErr } = await supabase.rpc('tambah_suara', { id_calon: idCalon })
      if (rpcErr) await fetchCalon()
    } catch (err) {
      alert('Gagal voting'); console.error(err)
      setSudahVote(false)
      setCanCancel(false)
      setCountdown(0)
    } finally {
      setLoading(false)
    }
  }

  // -------------------------
  // Batal vote
  // -------------------------
  const handleCancelVote = async () => {
    if (!canCancel) return alert('Sudah lebih dari 10 detik, tidak bisa dibatalkan!')
    try {
      const { data: voteData, error } = await supabase
        .from('pemilihan')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (error || !voteData) throw error || new Error('Vote tidak ditemukan')

      await supabase.from('pemilihan').delete().eq('id', voteData.id)

      setCalon(prev => prev.map(c => c.id===voteData.calon_id ? {...c,total_suara:c.total_suara-1}:c))
      const { error: rpcErr } = await supabase.rpc('kurangi_suara', { id_calon: voteData.calon_id })
      if (rpcErr) await fetchCalon()

      setSudahVote(false)
      setCanCancel(false)
      setVoteTime(null)
      setCountdown(0)
      setVotedCalonId(null)
      alert('Vote berhasil dibatalkan!')
    } catch(err){ alert('Gagal batal vote'); console.error(err) }
  }

  // -------------------------
  // Tambah calon
  // -------------------------
  const handleTambahCalon = async () => {
    if (!newCalon.nama.trim()) return alert('Nama wajib diisi')
    try {
      const { error } = await supabase.from('calon_osis').insert([newCalon])
      if (error) throw error
      setNewCalon({ nama:'', umur:'', jenis_kelamin:'', kelas:'', visi:'', misi:'', image_url:'', total_suara:0 })
      fetchCalon()
      alert('Calon berhasil ditambahkan!')
    } catch(err){ alert('Gagal tambah calon'); console.error(err) }
  }

  const handleHapusCalon = async (id) => {
    if (!confirm('Hapus calon ini?')) return
    try { await supabase.from('calon_osis').delete().eq('id',id); fetchCalon() } 
    catch(err){ alert('Gagal hapus'); console.error(err) }
  }

  const handleLogout = async () => { await supabase.auth.signOut(); router.push('/login') }

  if (!user || !profile) return <p className="p-5 text-gray-200">Memuat...</p>

  return (
    <main className="min-h-screen p-4 bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900 font-sans">
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold text-white">🗳️ Pemilihan Calon OSIS</h1>
        <div className="flex items-center gap-3">
          <span className="text-gray-300">Halo, <b className="text-white">{profile.nama}</b></span>
          <button onClick={handleLogout} className="px-3 py-1 bg-red-600 hover:bg-red-700 rounded shadow text-white transition">Logout</button>
        </div>
      </div>

      {/* Admin View */}
      {profile.role==='admin'?(
        <div className="grid md:grid-cols-2 gap-4">
          {/* Calon List */}
          <section className="bg-gray-800 p-3 rounded shadow space-y-2">
            <h2 className="text-lg text-white font-semibold mb-2">📋 Daftar Calon</h2>
            {calon.map(c=>(
              <div key={c.id} className="flex gap-2 bg-gray-700 p-2 rounded shadow hover:bg-gray-600 transition">
                {c.image_url && <img src={c.image_url} alt={c.nama} className="w-22 h-20 object-cover rounded"/>}
                <div className="flex-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <b className="text-white">{c.nama}</b>
                      <p className="text-gray-300 text-xs">Suara: <b>{c.total_suara}</b></p>
                    </div>
                    <button onClick={()=>handleHapusCalon(c.id)} className="bg-red-600 hover:bg-red-700 px-2 py-1 rounded text-white text-xs">Hapus</button>
                  </div>
                  <div className="text-gray-300 text-xs mt-1 space-y-0.5">
                    <div>Umur: {c.umur}</div>
                    <div>Jenis Kelamin: {c.jenis_kelamin}</div>
                    <div>Kelas: {c.kelas}</div>
                    <div>Visi: {c.visi}</div>
                    <div>Misi: {c.misi}</div>
                  </div>
                </div>
              </div>
            ))}
          </section>

          {/* Grafik Admin + Form Tambah Calon */}
          <section className="bg-gray-800 p-3 rounded shadow space-y-3">
            <h2 className="text-lg text-white font-semibold mb-2">📊 Grafik Hasil Voting</h2>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={calon} margin={{ top:5, right:10, left:0, bottom:5 }}>
                  <defs>
                    <linearGradient id="gradAdmin" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#34d399" stopOpacity={0.9}/>
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.3}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="nama" tick={{ fill:'#fff', fontSize:12 }}/>
                  <YAxis tick={{ fill:'#fff', fontSize:12 }}/>
                  <Tooltip contentStyle={{ backgroundColor:'#1f2937', borderRadius:6, color:'#fff' }}/>
                  <Bar dataKey="total_suara" fill="url(#gradAdmin)" radius={[4,4,0,0]} barSize={25}/>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Form Tambah Calon */}
            <div className="space-y-2">
              <h2 className="text-white font-semibold text-sm">➕ Tambah Calon</h2>
              <input type="text" placeholder="Nama" value={newCalon.nama} onChange={e=>setNewCalon({...newCalon,nama:e.target.value})} className="w-full p-1 rounded bg-gray-700 text-gray-200 text-sm"/>
              <input type="number" placeholder="Umur" value={newCalon.umur} onChange={e=>setNewCalon({...newCalon,umur:e.target.value})} className="w-full p-1 rounded bg-gray-700 text-gray-200 text-sm"/>
              <select value={newCalon.jenis_kelamin} onChange={e=>setNewCalon({...newCalon,jenis_kelamin:e.target.value})} className="w-full p-1 rounded bg-gray-700 text-gray-200 text-sm">
                <option value="">Pilih Jenis Kelamin</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
              <input type="text" placeholder="Kelas" value={newCalon.kelas} onChange={e=>setNewCalon({...newCalon,kelas:e.target.value})} className="w-full p-1 rounded bg-gray-700 text-gray-200 text-sm"/>
              <input type="text" placeholder="Visi" value={newCalon.visi} onChange={e=>setNewCalon({...newCalon,visi:e.target.value})} className="w-full p-1 rounded bg-gray-700 text-gray-200 text-sm"/>
              <input type="text" placeholder="Misi" value={newCalon.misi} onChange={e=>setNewCalon({...newCalon,misi:e.target.value})} className="w-full p-1 rounded bg-gray-700 text-gray-200 text-sm"/>
              <input type="file" onChange={handleUploadImage} className="w-full text-gray-200 text-sm"/>
              <button onClick={handleTambahCalon} disabled={uploading} className="w-full bg-green-600 hover:bg-green-700 rounded py-1 text-white text-sm">{uploading ? 'Uploading...' : 'Tambah Calon'}</button>
            </div>
          </section>
        </div>
      ) : (
        // -------------------------
        // Siswa View
        // -------------------------
        <div className="space-y-4 text-sm">
          <section className="bg-gray-800 p-2 rounded shadow">
            <h2 className="text-lg text-white font-semibold mb-2">Pilih Calon OSIS</h2>
            {!sudahVote ? (
              <div className="space-y-2">
                {calon.map(c => (
                  <div key={c.id} className="bg-gray-700 p-2 rounded shadow hover:bg-gray-600 transition flex items-center gap-3">
                    {c.image_url && <img src={c.image_url} alt={c.nama} className="w-22 h-20 object-cover rounded"/>}
                    <div className="flex-1 text-white text-sm">
                      <b className="text-white text-base">{c.nama}</b>
                      <p className="text-gray-300">Umur: {c.umur}</p>
                      <p className="text-gray-300">Jenis Kelamin: {c.jenis_kelamin}</p>
                      <p className="text-gray-300">Kelas: {c.kelas}</p>
                      <p className="text-gray-300 mt-1">Visi: {c.visi}</p>
                      <p className="text-gray-300">Misi: {c.misi}</p>
                      <button onClick={() => handleVote(c.id)} disabled={loading} className="mt-1 px-4 py-1 bg-blue-600 hover:bg-blue-700 rounded text-white text-sm">
                        {loading ? 'Memproses...' : 'Vote'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {calon.filter(c => c.id===votedCalonId).map(c => (
                  <div key={c.id} className="bg-gray-700 p-2 rounded shadow flex items-center gap-3">
                    {c.image_url && <img src={c.image_url} alt={c.nama} className="w-22 h-20 object-cover rounded"/>}
                    <div className="flex-1 text-white text-sm">
                      <b className="text-white text-base">{c.nama}</b>
                      <p className="text-gray-300">Umur: {c.umur}</p>
                      <p className="text-gray-300">Jenis Kelamin: {c.jenis_kelamin}</p>
                      <p className="text-gray-300">Kelas: {c.kelas}</p>
                      <p className="text-gray-300 mt-1">Visi: {c.visi}</p>
                      <p className="text-gray-300">Misi: {c.misi}</p>
                      {canCancel && (
                        <button
                          onClick={handleCancelVote}
                          className="relative px-3 py-1 bg-red-600 hover:bg-red-700 rounded text-white text-sm overflow-hidden"
                        >
                          <span
                            className="absolute left-0 top-0 h-full bg-red-400 opacity-40"
                            style={{ width: `${(countdown / 10) * 100}%`, transition: 'width 1s linear' }}
                          ></span>
                          <span className="relative z-10">
                            Batal Vote ({countdown}s)
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-gray-800 p-3 rounded shadow">
            <h2 className="text-lg text-white font-semibold mb-2">📊 Hasil Sementara Voting</h2>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={calon} margin={{ top:5, right:10, left:0, bottom:5 }}>
                  <defs>
                    <linearGradient id="gradSiswa" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.9}/>
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.3}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                  <XAxis dataKey="nama" tick={{ fill:'#fff', fontSize:12 }}/>
                  <YAxis tick={{ fill:'#fff', fontSize:12 }}/>
                  <Tooltip contentStyle={{ backgroundColor:'#1f2937', borderRadius:6, color:'#fff' }}/>
                  <Bar dataKey="total_suara" fill="url(#gradSiswa)" radius={[4,4,0,0]} barSize={25}/>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
