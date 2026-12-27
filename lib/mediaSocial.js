// Interactions sur les contenus des médias (réactions, commentaires, enregistrement) et classement audio / vidéo
import { supabase } from '@/lib/supabase';
import { typeLien } from '@/lib/media';

export const estAudio = (a) => !!a && !!a.media_url && (typeLien(a.media_url) === 'audio' || a.categorie === 'webradio');
export const estVideo = (a) => !!a && !!a.media_url && !estAudio(a);

async function appel(nom, args) {
  const r = await supabase.rpc(nom, args);
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

// { [article_id]: { reactions, nb_reactions, nb_commentaires, ma_reaction, enregistre } }
export async function statsArticles(ids) {
  if (!ids || !ids.length) return {};
  const data = await appel('articles_stats', { p_ids: ids.slice(0, 100) });
  const sortie = {};
  (data || []).forEach((x) => { sortie[x.article_id] = x; });
  return sortie;
}
export const reagirArticle = (id, type) => appel('reagir_article', { p_article: id, p_type: type });
export const basculerEnregistrementArticle = (id) => appel('basculer_enregistrement_article', { p_article: id });
export const commentairesArticle = (id) => appel('commentaires_article', { p_article: id });
export const commenterArticle = (id, texte) => appel('commenter_article', { p_article: id, p_texte: texte });
export const retirerCommentaireArticle = (id) => appel('retirer_commentaire_article', { p_id: id });
export const mesArticlesEnregistres = () => appel('mes_articles_enregistres', {});
