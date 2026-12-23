/* أَفْعَل | AF'AL — site configuration (the only file to edit when deploying).
   Fill these after creating the Supabase project and the domain. Leaving them empty keeps the site
   working fully on each device (accounts, sets and results stay on the device) — nothing breaks.
   The anon key is PUBLIC by design (Supabase protects data with the row-level security in
   backend/supabase_schema.sql). Never put the service_role key here. */
window.AFAL_CONFIG = {
  // Supabase: Project Settings > API
  supabaseUrl: 'https://impyoaosbmrebvmkagns.supabase.co',          // e.g. 'https://abcdefghijkl.supabase.co'
  supabaseAnonKey: 'sb_publishable_zKYUAg75cA9gATjFXCUgPw_joyZPnXH',      // the "anon public" key

  // sign-in buttons shown when the server is on: 'google', 'azure' (Microsoft). Add a name only after it is switched on in Supabase.
  authProviders: ['google'],

  // the public address of the site once it has a domain (used in share links and QR codes)
  siteUrl: 'https://ahmedmagdy67.github.io/afal',            // e.g. 'https://afal.example'

  // contact address shown on the privacy and terms pages
  contactEmail: '',

  // Ads: only outside games (teacher pages and the games list). Off until AdSense approves the site.
  ads: {
    enabled: false,
    client: '',             // 'ca-pub-XXXXXXXXXXXXXXXX'
    slots: { teacher: '', games: '' },   // AdSense ad-unit ids for the two places
    showPlaceholder: false  // true: show an empty "مساحة إعلانية" box where the ad will go
  }
};
