/* XAMİY — Supabase project config (public values, safe to commit).
   Project "xamiy" configured 2026-12-25 via the Supabase connector:
   schema applied as migration xamiy_schema_v1, Auth site URL set to
   https://xamiy.com. The key below is the legacy anon (publishable) key —
   designed for browsers and protected by Row Level Security policies.
   NEVER put the service_role / secret key here. */
window.XAM_SUPA = window.XAM_SUPA || {
  url: 'https://xpjrqwyqmgphjrgbtaro.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwanJxd3lxbWdwaGpyZ2J0YXJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxNTU4MjMsImV4cCI6MjExMzczMTgyM30.BSEsqhQ2WQUypc-JWfN5SFZLmAcpvx1jVnlzHoAHxvQ',
  /* Public Google OAuth client id (not a secret) — enables the in-page GIS
     sign-in so Google shows the XAMİY branding instead of the supabase.co host. */
  googleClientId: '1080184523898-kgi77slk0fgnv7rcjv44ff1j3kedrdj0.apps.googleusercontent.com',
  /* VAPID public key for Web Push (public — safe to commit). */
  vapidPublicKey: 'BDE4TXIi0bJdeZjtkk-AsqYzx4BXjY8sXv0G1tyex1aEx90rt9kHx_BLhL8kJXu7EL7ABxUAzDBCT58GFSy1f1k'
};
