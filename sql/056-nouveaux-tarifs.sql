-- MYCHURCH Kongo : nouveaux tarifs (à exécuter après 054 et 055, même si vous les avez déjà exécutés)
update tarifs_paiement set montant = 1500, devise = 'CDF' where id = 'annonce';                       -- annonce d'église : 1 500 FC
update offres_mise_en_avant set montant = 1.5, devise = 'USD' where id = 'semaine';                   -- mise en avant : 1 semaine = 1,5 USD
update offres_mise_en_avant set montant = 5,   devise = 'USD' where id = 'mois';                      -- 1 mois = 5 USD
update offres_mise_en_avant set montant = 10,  devise = 'USD' where id = 'trimestre';                 -- 3 mois = 10 USD
