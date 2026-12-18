import { supabase } from '@/lib/supabase';

async function appel(nom, args) {
  const { data, error } = await supabase.rpc(nom, args);
  if (error) throw new Error(error.message);
  return data;
}
export const demanderAmi = (autre) => appel('demander_ami', { p_autre: autre });
export const repondreAmi = (demandeur, accepter) => appel('repondre_ami', { p_demandeur: demandeur, p_accepter: accepter });
export const retirerAmi = (autre) => appel('retirer_ami', { p_autre: autre });
export const mesAmis = async () => (await appel('mes_amis')) || [];
export const demandesRecues = async () => (await appel('demandes_amis_recues')) || [];
export const nbDemandesAmis = async () => (await appel('nb_demandes_amis')) || 0;
export const profilVu = async (id) => { const d = (await appel('profil_vu', { p_id: id })) || []; return d[0] || null; };
export const rechercherPersonnes = async (texte) => (await appel('rechercher_personnes', { p_texte: texte, p_limite: 20 })) || [];
