-- MYCHURCH Kongo : WezaPay refuse tout paiement inférieur à 1 USD. Les prix en FC passent à 3 000 FC (environ 1,07 USD).
update tarifs_paiement set montant = 3000, devise = 'CDF' where id in ('annonce', 'sponsor_fidele');
