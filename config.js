// Configuração da ligação ao Supabase.
// Supabase → o seu projecto → Project Settings → API (ou "Connect").
// A "publishable key" (ou a antiga "anon public key") pode ficar pública: a segurança é feita pelas regras da base de dados.
window.MC_CONFIG = {
  supabaseUrl: "https://abjhmdoqqckzclmaptdv.supabase.co",
  supabaseAnonKey: "sb_publishable_Td-QRXDc7tS2f2GgPIW3ug_CCmPcFSU"   // publishable (pública). NUNCA a sb_secret_
};
