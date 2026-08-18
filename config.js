/* Public browser configuration. The Supabase anonymous key is safe to expose.
   Never place a service-role key or payment secret in this file. */
window.AQURYU_BREW_CONFIG = {
  mode: 'supabase',
  apiUrl: '/api/orders',
  supabaseUrl: '',
  supabaseAnonKey: '',
  functionName: 'brew-orders',
  payments: {
    gcashQrUrl: '',
    gotymeQrUrl: ''
  },
  socials: {
    facebook: '',
    instagram: '',
    tiktok: '',
    threads: '',
    facebookGroup: ''
  }
};
