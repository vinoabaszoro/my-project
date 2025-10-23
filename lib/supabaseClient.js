import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://kvkfkjeoplnlmlqwrlil.supabase.co' // Ganti dengan URL kamu
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt2a2ZramVvcGxubG1scXdybGlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA0NTUyMDcsImV4cCI6MjA3NjAzMTIwN30.zYSNZGBNoC55MQN3-paJOaDIgArH0lBmhmfgITkdvzM' // Ganti dengan key kamu
export const supabase = createClient(supabaseUrl, supabaseKey)