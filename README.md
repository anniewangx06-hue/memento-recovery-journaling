# Memento Recovery Journal
1. Buat proyek di supabase.com. Di SQL Editor, jalankan `supabase/schema.sql`.
2. Authentication > Providers: aktifkan Google (perlu Client ID & Secret dari Google Cloud).
3. Authentication > URL Configuration: isi Site URL dengan alamat Vercel.
4. Salin `.env.example` ke `.env.local`, isi URL dan anon key (Project Settings > API).
5. Lokal: `npm install` lalu `npm run dev`.
6. Deploy: upload ke GitHub, import di Vercel, isi dua environment variable yang sama, Deploy.

Jangan pernah memakai service_role key di aplikasi ini.
